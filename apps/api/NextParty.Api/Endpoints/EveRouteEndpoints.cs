using Microsoft.EntityFrameworkCore;
using NextParty.Api.Auth;
using NextParty.Api.Contracts;
using NextParty.Api.Data;
using NextParty.Api.Services.Eve;
using NextParty.Domain.Enums;

namespace NextParty.Api.Endpoints;

/// <summary>Os addons pessoais do EVE (ADR 0080): cada rota só responde a quem instalou o addon dela.</summary>
public static class EveRouteEndpoints
{
    private const int MaxGates = 20;

    /// <summary>Paradas de uma rota, com origem e destino.</summary>
    private const int MaxStops = 10;

    /// <summary>Até onde um aviso de intel interessa.</summary>
    private const int MaxJumps = 10;

    public static void MapEveRouteEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/v1/me/eve")
            .WithTags("EVE")
            .RequireAuthorization()
            .RequireRateLimiting(RateLimitPolicies.Api);
        group.MapGet("/gate-camps", GateCamps).AddEndpointFilter(Require(GameModules.EveGates));
        group.MapGet("/route", Route).AddEndpointFilter(Require(GameModules.EveGates));
        group.MapGet("/nearby", Nearby).AddEndpointFilter(Require(GameModules.EveIntel));
        group.MapPost("/local", LocalAsync).AddEndpointFilter(Require(GameModules.EveLocal)).RequireRateLimiting(RateLimitPolicies.Search);
        group.MapGet("/local/stats", LocalStatsAsync).AddEndpointFilter(Require(GameModules.EveLocal));
    }

    /// <summary>Filtro: sem o addon instalado na conta, 404.</summary>
    internal static Func<EndpointFilterInvocationContext, EndpointFilterDelegate, ValueTask<object?>> Require(GameModules addon) => async (invocation, next) =>
    {
        var http = invocation.HttpContext;
        var userId = http.RequestServices.GetRequiredService<ICurrentUser>().RequireUserId();
        return await http.RequestServices.GetRequiredService<NextPartyDbContext>().Users
            .AnyAsync(u => u.Id == userId && (u.GameModules & addon) != 0, http.RequestAborted)
                ? await next(invocation)
                : ApiResults.NotFound("Recurso não encontrado.", ApiErrorCodes.GenericNotFound);
    };

    private static EveGateActivityDto ToDto(EveGateActivity g)
        => new(g.System.Name, g.System.Security, g.To.Name, g.Kills, g.LastKillAt, g.Camped);

    private static IResult GateCamps(EveKillFeedWorker feed, TimeProvider clock)
    {
        var gates = feed.Watch?.Gates(clock.GetUtcNow()) ?? [];
        return TypedResults.Ok(new EveGateCampsDto(feed.Live, gates.Take(MaxGates).Select(ToDto).ToList()));
    }

    private static IResult Nearby(string? system, EveKillFeedWorker feed)
    {
        if (feed.Watch is not { } watch)
        {
            return ApiResults.Unavailable("O mapa do EVE ainda está carregando. Tente de novo em instantes.");
        }

        return watch.Find(system) is { } origin
            ? TypedResults.Ok(watch.Nearby(origin, MaxJumps).Select(n => new EveNearbySystemDto(n.Key.Name, n.Value)).ToList())
            : ApiResults.Invalid("Sistema não encontrado no EVE. Confira os nomes.");
    }

    private static async Task<IResult> LocalAsync(EveLocalRequest request, EveLocalScan scan, CancellationToken ct)
    {
        var names = (request.Names ?? []).Select(n => n?.Trim() ?? "").Where(n => n.Length is >= 3 and <= 37).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (names.Count is 0 or > EveLocalScan.MaxPilots)
        {
            return ApiResults.Invalid($"Cole de 1 a {EveLocalScan.MaxPilots} nomes de pilotos.");
        }

        return await scan.PilotsAsync(names, ct) is { } pilots
            ? TypedResults.Ok(pilots)
            : ApiResults.Unavailable("O EVE não respondeu. Tente de novo em instantes.");
    }

    private static async Task<IResult> LocalStatsAsync(long[] ids, EveLocalScan scan, CancellationToken ct)
        => TypedResults.Ok(await scan.StatsAsync(ids.Distinct().Take(EveLocalScan.StatsBatch), ct));

    /// <summary>De <paramref name="from"/> a <paramref name="to"/>, passando por <paramref name="via"/> na ordem. <paramref name="highSec"/>: a mais segura.</summary>
    private static IResult Route(string? from, string? to, string[]? via, bool? highSec, EveKillFeedWorker feed, TimeProvider clock)
    {
        if (feed.Watch is not { } watch)
        {
            return ApiResults.Unavailable("O mapa do EVE ainda está carregando. Tente de novo em instantes.");
        }

        string?[] names = [from, .. via ?? [], to];
        if (names.Length > MaxStops)
        {
            return ApiResults.Invalid($"Uma rota tem no máximo {MaxStops} sistemas escolhidos.");
        }

        var stops = names.Select(watch.Find).OfType<EveSystem>().ToList();
        if (stops.Count < names.Length)
        {
            return ApiResults.Invalid("Sistema não encontrado no EVE. Confira os nomes.");
        }

        List<EveSystem> route = [stops[0]];
        foreach (var stop in stops.Skip(1))
        {
            if (watch.Route(route[^1], stop, highSec == true) is not { } leg)
            {
                return ApiResults.Invalid("Não há caminho por stargates entre esses sistemas.");
            }

            route.AddRange(leg.Skip(1));
        }

        var now = clock.GetUtcNow();
        var active = watch.Gates(now).ToLookup(g => g.System.Id);
        // Só os portões que a rota usa: o de chegada e o de saída de cada sistema.
        var hops = route.Select((system, i) => new EveRouteHopDto(
            system.Name,
            system.Security,
            watch.Kills(system.Id, now),
            active[system.Id]
                .Where(g => (i > 0 && g.To.Id == route[i - 1].Id) || (i < route.Count - 1 && g.To.Id == route[i + 1].Id))
                .Select(ToDto)
                .ToList()));
        return TypedResults.Ok(new EveRouteDto(feed.Live, hops.ToList()));
    }
}
