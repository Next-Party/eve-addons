using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using NextParty.Api.Data;
using NextParty.Api.Services.Workers;
using NextParty.Domain.Entities;
using NextParty.Domain.Enums;

namespace NextParty.Api.Services.Eve;

/// <summary>
/// Segue o fluxo público de killmails do zKillboard (R2Z2) e alimenta o <see cref="EveGateWatch"/>. Roda em toda
/// instância, porque o resultado fica na memória dela, e só com alguém usando o addon de gate camps ou o de intel, ou
/// uma comunidade com killfeed (ADR 0080), que só a líder posta.
/// O mapa vem dos dados estáticos oficiais, lido uma vez por processo.
/// </summary>
public sealed class EveKillFeedWorker(
    IServiceScopeFactory scopes,
    IHttpClientFactory httpClientFactory,
    TimeProvider clock,
    ILogger<EveKillFeedWorker> logger)
    : PeriodicWorker(clock, logger)
{
    private const string Feed = "https://r2z2.zkillboard.com/ephemeral/";
    private const string StaticData = "https://sde.evetech.net/tranquility/latest/";

    /// <summary>Quanto voltar ao ligar: cobre cerca de uma hora de mortes.</summary>
    private const long Backfill = 1000;

    /// <summary>O limite é 15 pedidos por segundo por IP, com bloqueio de 1 hora para quem passa.</summary>
    private static readonly TimeSpan Pace = TimeSpan.FromMilliseconds(100);

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly TimeProvider _clock = clock;
    private long _next;
    private DateTimeOffset _pausedUntil;
    private DateTimeOffset _caughtUpAt;

    public override TimeSpan Interval => TimeSpan.FromSeconds(10);

    public override WorkerScope Scope => WorkerScope.Instance;

    /// <summary>Nulo até o mapa carregar.</summary>
    public EveGateWatch? Watch { get; private set; }

    /// <summary>O fluxo está em dia. Fora disso, "nenhuma morte" não quer dizer que o caminho está livre.</summary>
    public bool Live => _clock.GetUtcNow() - _caughtUpAt < TimeSpan.FromMinutes(2);

    public override async Task RunOnceAsync(CancellationToken cancellationToken)
    {
        if (_clock.GetUtcNow() < _pausedUntil || !await NeededAsync(cancellationToken))
        {
            return;
        }

        using var client = httpClientFactory.CreateClient(EveApi.HttpClientName);
        Watch ??= await LoadMapAsync(client, cancellationToken);

        var latest = (await client.GetFromJsonAsync<SequenceRow>($"{Feed}sequence.json", Json, cancellationToken))!.Sequence;
        _next = Math.Max(_next, latest - Backfill);

        await using var scope = scopes.CreateAsyncScope();
        var poster = scope.ServiceProvider.GetRequiredService<EveKillFeedPoster>();
        IReadOnlyList<EveKillFeed> feeds = Leadership is { IsLeader: false } ? [] : await poster.FeedsAsync(cancellationToken);
        while (true)
        {
            using var response = await client.GetAsync($"{Feed}{_next}.json", cancellationToken);
            if (response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests)
            {
                _pausedUntil = _clock.GetUtcNow() + TimeSpan.FromHours(1);
                logger.LogWarning("O zKillboard recusou com {Status}; pausa de 1 hora.", (int)response.StatusCode);
                return;
            }

            if (response.StatusCode == HttpStatusCode.NotFound)
            {
                if (_next > latest)
                {
                    break;
                }
            }
            else
            {
                response.EnsureSuccessStatusCode();
                var killmail = await response.Content.ReadAsStringAsync(cancellationToken);
                try
                {
                    Watch.Add(killmail);
                    if (feeds.Count > 0)
                    {
                        await poster.OfferAsync(feeds, _next, killmail, Watch, cancellationToken);
                    }
                }
                catch (JsonException exception)
                {
                    logger.LogWarning(exception, "Killmail {Sequence} ilegível; pulado.", _next);
                }
            }

            _next++;
            await Task.Delay(Pace, cancellationToken);
        }

        _caughtUpAt = _clock.GetUtcNow();
        Watch.Prune(_caughtUpAt);
    }

    private async Task<bool> NeededAsync(CancellationToken cancellationToken)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<NextPartyDbContext>();
        return await db.Users.AnyAsync(u => (u.GameModules & (GameModules.EveGates | GameModules.EveIntel)) != 0, cancellationToken)
            || await db.EveKillFeeds.AnyAsync(f => (f.Community!.Modules & GameModules.Eve) != 0, cancellationToken);
    }

    private static async Task<EveGateWatch> LoadMapAsync(HttpClient client, CancellationToken cancellationToken)
    {
        var systems = await ReadTableAsync<SystemRow>(client, "mapSolarSystems", cancellationToken);
        var gates = await ReadTableAsync<GateRow>(client, "mapStargates", cancellationToken);
        return new EveGateWatch(
            systems.Select(s => new EveSystem(s.SolarSystemId, s.Name.En, s.SecurityStatus)),
            gates.Select(g => new EveGate(g.SolarSystemId, g.Destination.SolarSystemId, g.Position.X, g.Position.Y, g.Position.Z)));
    }

    private static async Task<List<T>> ReadTableAsync<T>(HttpClient client, string table, CancellationToken cancellationToken)
    {
        using var reader = new StreamReader(await client.GetStreamAsync($"{StaticData}{table}.jsonl", cancellationToken));
        var rows = new List<T>();
        while (await reader.ReadLineAsync(cancellationToken) is { } line)
        {
            rows.Add(JsonSerializer.Deserialize<T>(line, Json)!);
        }

        return rows;
    }

    private sealed record SequenceRow(long Sequence);

    private sealed record NameRow(string En);

    private sealed record SystemRow(int SolarSystemId, NameRow Name, double SecurityStatus);

    private sealed record DestinationRow(int SolarSystemId);

    private sealed record PositionRow(double X, double Y, double Z);

    private sealed record GateRow(int SolarSystemId, DestinationRow Destination, PositionRow Position);
}
