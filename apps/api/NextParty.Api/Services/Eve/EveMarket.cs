using Microsoft.Extensions.Caching.Memory;

namespace NextParty.Api.Services.Eve;

/// <summary>O preço de um item num centro de comércio: a venda mais barata e a compra mais cara, com as quantidades.</summary>
public sealed record EveMarketHub(string Hub, double? Sell, long SellVolume, double? Buy, long BuyVolume);

/// <summary>Um dia de negócios do item na região do primeiro centro.</summary>
public sealed record EveMarketDay(DateOnly Date, double Average, long Volume);

public sealed record EveMarketItem(IReadOnlyList<EveMarketHub> Hubs, IReadOnlyList<EveMarketDay> History);

/// <summary>Preços de um item nos cinco centros de comércio do EVE (ADR 0080), pela ESI pública, com 5 minutos de cache.</summary>
public sealed class EveMarket(EveApi esi, IMemoryCache cache)
{
    /// <summary>O PLEX tem um mercado só, do jogo inteiro.</summary>
    private const int Plex = 44992;

    private static readonly (string Name, long Region, long Station)[] Hubs =
    [
        ("Jita", 10000002, 60003760),
        ("Amarr", 10000043, 60008494),
        ("Dodixie", 10000032, 60011866),
        ("Rens", 10000030, 60004588),
        ("Hek", 10000042, 60005686),
    ];

    private const int HistoryDays = 30;

    /// <summary>Nulo quando a ESI não responde.</summary>
    public async Task<EveMarketItem?> GetAsync(int typeId, CancellationToken cancellationToken)
    {
        var key = $"eve-market:{typeId}";
        if (cache.TryGetValue(key, out EveMarketItem? cached))
        {
            return cached;
        }

        (string Name, long Region, long? Station)[] places = typeId == Plex
            ? [("PLEX", 19000001, null)]
            : Hubs.Select(h => (h.Name, h.Region, (long?)h.Station)).ToArray();
        var history = esi.MarketHistoryAsync(places[0].Region, typeId, cancellationToken);
        var orders = await Task.WhenAll(places.Select(p => esi.MarketOrdersAsync(p.Region, typeId, cancellationToken)));
        if (orders.Any(o => o is null) || await history is not { } days)
        {
            return null;
        }

        var hubs = places.Zip(orders, (place, all) =>
        {
            // Só as ordens da própria estação: é onde as pessoas comparam preço.
            var here = all!.Where(o => place.Station is null || o.LocationId == place.Station).ToLookup(o => o.IsBuyOrder);
            return new EveMarketHub(
                place.Name,
                here[false].Any() ? here[false].Min(o => o.Price) : null,
                here[false].Sum(o => o.VolumeRemain),
                here[true].Any() ? here[true].Max(o => o.Price) : null,
                here[true].Sum(o => o.VolumeRemain));
        }).ToList();
        return cache.Set(
            key,
            new EveMarketItem(hubs, days.TakeLast(HistoryDays).Select(d => new EveMarketDay(d.Date, d.Average, d.Volume)).ToList()),
            TimeSpan.FromMinutes(5));
    }
}
