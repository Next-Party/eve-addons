using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using NextParty.Domain.Entities;

namespace NextParty.Api.Services.Eve;

/// <summary>Corporação, aliança e facção de um personagem, como a ESI devolve.</summary>
public sealed record EveAffiliation(long CharacterId, long CorporationId, long? AllianceId);

/// <summary>Uma corporação ou aliança com nome e ticker.</summary>
public sealed record EveOrganizationInfo(long Id, EveOrganizationKind Kind, string Name, string Ticker);

/// <summary>Uma ordem do mercado, como a ESI devolve.</summary>
public sealed record EveMarketOrder(bool IsBuyOrder, double Price, long VolumeRemain, long LocationId);

/// <summary>Um contato de um personagem: piloto, corporação, aliança ou facção.</summary>
public sealed record EveContact(long ContactId, double Standing);

public sealed record EveMarketHistoryDay(DateOnly Date, double Average, long Volume);

/// <summary>
/// A ESI pública do EVE (ADR 0077), sem token de ninguém: a afiliação dos personagens, o nome e ticker de
/// corporações e alianças e a busca pelo nome exato. Falha (rede, 4xx, 5xx, 429) devolve nulo e fica no log
/// só com o caminho e o status: quem chama tenta na próxima passada.
/// </summary>
public sealed class EveApi(IHttpClientFactory httpClientFactory, ILogger<EveApi> logger)
{
    public const string HttpClientName = "eve";

    public const string BaseUrl = "https://esi.evetech.net/";

    /// <summary>A data da API que o código entende; subir de propósito, lendo o schema-changelog.yaml.</summary>
    public const string CompatibilityDate = "2026-11-19";

    /// <summary>A ESI pede contato no User-Agent; sem ele, a CCP pode bloquear o app.</summary>
    public const string UserAgent = "NextParty/1.0 (+https://nextpartyapp.com; social@nextpartyapp.com)";

    /// <summary>Teto de ids por pedido da afiliação.</summary>
    public const int AffiliationBatch = 1000;

    /// <summary>Teto de ids por pedido de nomes.</summary>
    public const int NamesBatch = 1000;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
    };

    public async Task<IReadOnlyList<EveAffiliation>?> AffiliationAsync(IReadOnlyCollection<long> characterIds, CancellationToken cancellationToken)
    {
        var rows = await SendAsync<List<AffiliationRow>>(
            new HttpRequestMessage(HttpMethod.Post, "characters/affiliation") { Content = JsonContent.Create(characterIds) },
            cancellationToken);
        return rows?.Where(r => r.CharacterId > 0 && r.CorporationId > 0)
            .Select(r => new EveAffiliation(r.CharacterId, r.CorporationId, r.AllianceId is > 0 ? r.AllianceId : null))
            .ToList();
    }

    public async Task<EveOrganizationInfo?> OrganizationAsync(EveOrganizationKind kind, long id, CancellationToken cancellationToken)
    {
        var path = kind == EveOrganizationKind.Alliance ? $"alliances/{id}" : $"corporations/{id}";
        var row = await SendAsync<OrganizationRow>(new HttpRequestMessage(HttpMethod.Get, path), cancellationToken);
        return row is { Name.Length: > 0, Ticker.Length: > 0 }
            ? new EveOrganizationInfo(id, kind, Trim(row.Name, 64), Trim(row.Ticker, 8))
            : null;
    }

    /// <summary>As corporações e alianças com este nome exato (a ESI não busca aproximado sem token).</summary>
    public async Task<IReadOnlyList<(long Id, EveOrganizationKind Kind)>?> ResolveAsync(string name, CancellationToken cancellationToken)
    {
        var ids = await SendAsync<IdsRow>(
            new HttpRequestMessage(HttpMethod.Post, "universe/ids") { Content = JsonContent.Create(new[] { name }) },
            cancellationToken);
        if (ids is null)
        {
            return null;
        }

        return (ids.Corporations ?? []).Select(c => (c.Id, EveOrganizationKind.Corporation))
            .Concat((ids.Alliances ?? []).Select(a => (a.Id, EveOrganizationKind.Alliance)))
            .ToList();
    }

    /// <summary>Os personagens com estes nomes exatos, por id. Nome desconhecido não volta.</summary>
    public async Task<IReadOnlyDictionary<long, string>?> CharactersAsync(IReadOnlyCollection<string> names, CancellationToken cancellationToken)
        => ToNames((await SendAsync<IdsRow>(
            new HttpRequestMessage(HttpMethod.Post, "universe/ids") { Content = JsonContent.Create(names) }, cancellationToken)) is { } ids
                ? ids.Characters ?? []
                : null);

    /// <summary>O nome de cada corporação ou aliança.</summary>
    public async Task<IReadOnlyDictionary<long, string>?> NamesAsync(IReadOnlyCollection<long> ids, CancellationToken cancellationToken)
        => ToNames(await SendAsync<List<IdRow>>(
            new HttpRequestMessage(HttpMethod.Post, "universe/names") { Content = JsonContent.Create(ids) }, cancellationToken));

    /// <summary>Os contatos do personagem, com o token dele (escopo <see cref="EveStandings.Scope"/>).</summary>
    public async Task<IReadOnlyList<EveContact>?> ContactsAsync(long characterId, string accessToken, CancellationToken cancellationToken)
    {
        const int pageSize = 1000;
        var contacts = new List<EveContact>();
        // O jogo não passa de uns milhares de contatos.
        for (var page = 1; page <= 5; page++)
        {
            var request = new HttpRequestMessage(HttpMethod.Get, $"characters/{characterId}/contacts?page={page}");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
            if (await SendAsync<List<EveContact>>(request, cancellationToken) is not { } rows)
            {
                return page == 1 ? null : contacts;
            }

            contacts.AddRange(rows);
            if (rows.Count < pageSize)
            {
                break;
            }
        }

        return contacts;
    }

    /// <summary>As ordens de um item numa região.</summary>
    public async Task<IReadOnlyList<EveMarketOrder>?> MarketOrdersAsync(long region, int typeId, CancellationToken cancellationToken)
        => await SendAsync<List<EveMarketOrder>>(new HttpRequestMessage(HttpMethod.Get, $"markets/{region}/orders?order_type=all&type_id={typeId}"), cancellationToken);

    /// <summary>Um dia por linha, do mais velho para o mais novo.</summary>
    public async Task<IReadOnlyList<EveMarketHistoryDay>?> MarketHistoryAsync(long region, int typeId, CancellationToken cancellationToken)
        => await SendAsync<List<EveMarketHistoryDay>>(new HttpRequestMessage(HttpMethod.Get, $"markets/{region}/history?type_id={typeId}"), cancellationToken);

    private static Dictionary<long, string>? ToNames(List<IdRow>? rows) => rows?.DistinctBy(r => r.Id).ToDictionary(r => r.Id, r => r.Name ?? string.Empty);

    private async Task<T?> SendAsync<T>(HttpRequestMessage request, CancellationToken cancellationToken)
        where T : class
    {
        using (request)
        {
            try
            {
                using var client = httpClientFactory.CreateClient(HttpClientName);
                using var response = await client.SendAsync(request, cancellationToken);
                if (!response.IsSuccessStatusCode)
                {
                    logger.LogWarning("ESI respondeu {Status} em {Path}.", (int)response.StatusCode, request.RequestUri?.ToString());
                    return null;
                }

                return await response.Content.ReadFromJsonAsync<T>(Json, cancellationToken);
            }
            catch (Exception exception) when (exception is HttpRequestException or JsonException or TaskCanceledException)
            {
                logger.LogWarning(exception, "Falha ao falar com a ESI em {Path}.", request.RequestUri?.ToString());
                return null;
            }
        }
    }

    private static string Trim(string value, int max) => value.Length <= max ? value : value[..max];

    private sealed record AffiliationRow(long CharacterId, long CorporationId, long? AllianceId);

    private sealed record OrganizationRow(string? Name, string? Ticker);

    private sealed record IdRow(long Id, string? Name);

    private sealed record IdsRow(List<IdRow>? Corporations, List<IdRow>? Alliances, List<IdRow>? Characters = null);
}
