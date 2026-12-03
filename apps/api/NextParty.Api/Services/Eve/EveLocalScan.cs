using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

namespace NextParty.Api.Services.Eve;

/// <summary>Um piloto do Local, com corporação e aliança pelo nome.</summary>
public sealed record EvePilot(long Id, string Name, string? Corporation, string? Alliance);

/// <summary>O histórico de PvP no zKillboard. <c>Danger</c>: 0 a 100; nulo para quem nunca apareceu lá.</summary>
public sealed record EvePilotStats(long Id, int Kills, int Losses, int? Danger);

/// <summary>Quem está no Local (ADR 0080): os nomes colados viram corporação e aliança, pela ESI, e o PvP de cada um, pelo zKillboard.</summary>
public sealed class EveLocalScan(
    EveApi esi, IHttpClientFactory httpClientFactory, IMemoryCache cache, TimeProvider clock, ILogger<EveLocalScan> logger)
{
    /// <summary>Teto da ESI por pedido de nomes.</summary>
    public const int MaxPilots = 500;

    /// <summary>Pilotos por pedido de PvP: o site pede o próximo lote quando este chega.</summary>
    public const int StatsBatch = 10;

    private static readonly TimeSpan StatsAge = TimeSpan.FromHours(1);

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>O zKillboard pede para não mandar rajadas: dois pedidos por vez na instância inteira.</summary>
    private readonly SemaphoreSlim _pace = new(2);

    private DateTimeOffset _pausedUntil;

    /// <summary>Nulo quando a ESI não responde. Nome que não é de personagem some.</summary>
    public async Task<IReadOnlyList<EvePilot>?> PilotsAsync(IReadOnlyCollection<string> names, CancellationToken cancellationToken)
    {
        if (await esi.CharactersAsync(names, cancellationToken) is not { } characters)
        {
            return null;
        }

        if (characters.Count == 0)
        {
            return [];
        }

        if (await esi.AffiliationAsync(characters.Keys.ToList(), cancellationToken) is not { } affiliations)
        {
            return null;
        }

        var organizations = affiliations.SelectMany(a => new[] { a.CorporationId, a.AllianceId ?? 0 }).Where(id => id > 0).Distinct().ToList();
        if (await esi.NamesAsync(organizations, cancellationToken) is not { } organizationNames)
        {
            return null;
        }

        var byId = affiliations.ToDictionary(a => a.CharacterId);
        return characters.Select(c =>
        {
            var affiliation = byId.GetValueOrDefault(c.Key);
            return new EvePilot(
                c.Key,
                c.Value,
                affiliation is null ? null : organizationNames.GetValueOrDefault(affiliation.CorporationId),
                affiliation?.AllianceId is { } alliance ? organizationNames.GetValueOrDefault(alliance) : null);
        }).ToList();
    }

    /// <summary>O PvP de cada piloto. Quem o zKillboard não respondeu fica de fora.</summary>
    public async Task<IReadOnlyList<EvePilotStats>> StatsAsync(IEnumerable<long> ids, CancellationToken cancellationToken)
        => (await Task.WhenAll(ids.Select(id => StatsAsync(id, cancellationToken)))).OfType<EvePilotStats>().ToList();

    private async Task<EvePilotStats?> StatsAsync(long id, CancellationToken cancellationToken)
    {
        var key = $"eve-stats:{id}";
        if (cache.TryGetValue(key, out EvePilotStats? cached))
        {
            return cached;
        }

        await _pace.WaitAsync(cancellationToken);
        try
        {
            if (clock.GetUtcNow() < _pausedUntil)
            {
                return null;
            }

            using var client = httpClientFactory.CreateClient(EveApi.HttpClientName);
            using var response = await client.GetAsync($"https://zkillboard.com/api/stats/characterID/{id}/kills/", cancellationToken);
            if (response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests)
            {
                _pausedUntil = clock.GetUtcNow() + (response.Headers.RetryAfter?.Delta ?? TimeSpan.FromMinutes(10));
                return null;
            }

            if (!response.IsSuccessStatusCode)
            {
                return null;
            }

            var row = await response.Content.ReadFromJsonAsync<StatsRow>(Json, cancellationToken);
            return cache.Set(key, new EvePilotStats(id, row?.ShipsDestroyed ?? 0, row?.ShipsLost ?? 0, row?.DangerRatio), StatsAge);
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException or TaskCanceledException && !cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning(exception, "Falha ao ler o PvP no zKillboard.");
            return null;
        }
        finally
        {
            _pace.Release();
        }
    }

    private sealed record StatsRow(int? ShipsDestroyed, int? ShipsLost, int? DangerRatio);
}
