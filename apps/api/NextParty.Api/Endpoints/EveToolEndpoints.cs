using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using NextParty.Api.Auth;
using NextParty.Api.Configuration;
using NextParty.Api.Contracts;
using NextParty.Api.Data;
using NextParty.Api.Services;
using NextParty.Api.Services.Eve;
using NextParty.Domain;
using NextParty.Domain.Entities;
using NextParty.Domain.Enums;
using NextParty.Domain.Permissions;

namespace NextParty.Api.Endpoints;

/// <summary>Os addons do EVE com dados em comum (ADR 0080): o mapa de wormholes da sala, as builds (pessoais e da comunidade) e o mercado.</summary>
public static partial class EveToolEndpoints
{
    private const int MaxLinks = 200;
    private const int MaxFits = 500;
    private const int MaxEft = 8000;

    /// <summary>Perto de fechar, o wormhole dura no máximo mais isto.</summary>
    private static readonly TimeSpan EndOfLife = TimeSpan.FromHours(4);

    public static void MapEveToolEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/v1/me/eve").WithTags("EVE").RequireAuthorization().RequireRateLimiting(RateLimitPolicies.Api);

        var map = group.MapGroup("/map/{channelId:guid}").AddEndpointFilter(EveRouteEndpoints.Require(GameModules.EveWormholes));
        map.MapGet("/", ListLinksAsync);
        map.MapPost("/", AddLinkAsync).RequireRateLimiting(RateLimitPolicies.Write);
        map.MapPatch("/{linkId:guid}", UpdateLinkAsync).RequireRateLimiting(RateLimitPolicies.Write);
        map.MapDelete("/{linkId:guid}", DeleteLinkAsync).RequireRateLimiting(RateLimitPolicies.Write);

        var fits = group.MapGroup("/fits").AddEndpointFilter(EveRouteEndpoints.Require(GameModules.EveFits));
        fits.MapGet("/{communityId:guid?}", ListFitsAsync);
        fits.MapPost("/{communityId:guid?}", AddFitAsync).RequireRateLimiting(RateLimitPolicies.Write);
        fits.MapDelete("/{fitId:guid}", DeleteFitAsync).RequireRateLimiting(RateLimitPolicies.Write);

        var market = group.MapGroup("/market/{typeId:int}").AddEndpointFilter(EveRouteEndpoints.Require(GameModules.EveMarket)).RequireRateLimiting(RateLimitPolicies.Search);
        market.MapGet("/", MarketAsync);
        market.MapGet("/places", MarketPlacesAsync);

        var standings = group.MapGroup("/standings").AddEndpointFilter(EveRouteEndpoints.Require(GameModules.EveLocal));
        standings.MapGet("/", (EveStandings eve, ICurrentUser currentUser) => TypedResults.Ok(eve.Read(currentUser.RequireUserId())));
        standings.MapPost("/authorize", StartStandingsAsync).RequireRateLimiting(RateLimitPolicies.Write);
    }

    private static string Clean(string? value, int max)
    {
        var text = (value ?? string.Empty).Trim();
        return text.Length <= max ? text : text[..max];
    }

    private static EveMapLinkDto ToDto(EveMapLink l) => new(l.Id, l.From, l.To, l.Signature, l.Type, (int)l.Mass, l.ExpiresAt);

    /// <summary>Vê o mapa quem vê a sala; mexe nele quem pode escrever nela.</summary>
    private static async Task<IResult?> RefuseAsync(Guid channelId, bool write, IPermissionService permissions, ICurrentUser currentUser, CancellationToken ct)
        => await permissions.GetChannelAccessAsync(channelId, currentUser.RequireUserId(), ct) is not { } access
            ? ApiResults.NotFound("Canal não encontrado.")
            : write && !access.Has(Permission.SendMessages) ? ApiResults.Forbidden() : null;

    private static async Task<IResult> ListLinksAsync(
        Guid channelId, NextPartyDbContext db, IPermissionService permissions, ICurrentUser currentUser, TimeProvider clock, CancellationToken ct)
    {
        if (await RefuseAsync(channelId, false, permissions, currentUser, ct) is { } refusal)
        {
            return refusal;
        }

        var now = clock.GetUtcNow();
        var links = await db.EveMapLinks.AsNoTracking().Where(l => l.ChannelId == channelId && l.ExpiresAt > now).OrderBy(l => l.CreatedAt).ToListAsync(ct);
        return TypedResults.Ok(links.Select(ToDto).ToList());
    }

    private static async Task<IResult> AddLinkAsync(
        Guid channelId,
        [FromBody] AddEveMapLinkRequest request,
        NextPartyDbContext db,
        IPermissionService permissions,
        ICurrentUser currentUser,
        TimeProvider clock,
        CancellationToken ct)
    {
        if (await RefuseAsync(channelId, true, permissions, currentUser, ct) is { } refusal)
        {
            return refusal;
        }

        var from = Clean(request.From, 40);
        if (from.Length == 0)
        {
            return ApiResults.Invalid("Diga de qual sistema o wormhole sai.");
        }

        var now = clock.GetUtcNow();
        // Os fechados saem de vez aqui: o mapa não precisa de um trabalho de limpeza.
        await db.EveMapLinks.Where(l => l.ChannelId == channelId && l.ExpiresAt <= now).ExecuteDeleteAsync(ct);
        if (await db.EveMapLinks.CountAsync(l => l.ChannelId == channelId, ct) >= MaxLinks)
        {
            return ApiResults.Invalid($"O mapa de uma sala tem no máximo {MaxLinks} wormholes.");
        }

        var link = new EveMapLink
        {
            Id = NextPartyId.NewId(),
            ChannelId = channelId,
            From = from,
            To = Clean(request.To, 40),
            Signature = Clean(request.Signature, 7).ToUpperInvariant(),
            Type = Clean(request.Type, 4).ToUpperInvariant(),
            CreatedAt = now,
            ExpiresAt = now.AddHours(request.Hours is > 0 and <= 48 ? request.Hours.Value : 24),
        };
        db.EveMapLinks.Add(link);
        await db.SaveChangesAsync(ct);
        return TypedResults.Ok(ToDto(link));
    }

    private static async Task<IResult> UpdateLinkAsync(
        Guid channelId,
        Guid linkId,
        [FromBody] UpdateEveMapLinkRequest request,
        NextPartyDbContext db,
        IPermissionService permissions,
        ICurrentUser currentUser,
        TimeProvider clock,
        CancellationToken ct)
    {
        if (await RefuseAsync(channelId, true, permissions, currentUser, ct) is { } refusal)
        {
            return refusal;
        }

        if (await db.EveMapLinks.FirstOrDefaultAsync(l => l.Id == linkId && l.ChannelId == channelId, ct) is not { } link)
        {
            return ApiResults.NotFound("Este wormhole não está mais no mapa.");
        }

        if (request.To is { } to)
        {
            link.To = Clean(to, 40);
        }

        if (request.Mass is >= 0 and <= 2)
        {
            link.Mass = (EveMassState)request.Mass.Value;
        }

        var end = clock.GetUtcNow() + EndOfLife;
        if (request.EndOfLife == true && link.ExpiresAt > end)
        {
            link.ExpiresAt = end;
        }

        await db.SaveChangesAsync(ct);
        return TypedResults.Ok(ToDto(link));
    }

    private static async Task<IResult> DeleteLinkAsync(
        Guid channelId, Guid linkId, NextPartyDbContext db, IPermissionService permissions, ICurrentUser currentUser, CancellationToken ct)
    {
        if (await RefuseAsync(channelId, true, permissions, currentUser, ct) is { } refusal)
        {
            return refusal;
        }

        await db.EveMapLinks.Where(l => l.Id == linkId && l.ChannelId == channelId).ExecuteDeleteAsync(ct);
        return TypedResults.NoContent();
    }

    /// <summary>Sem comunidade, as builds pessoais de quem lê.</summary>
    private static async Task<IResult> ListFitsAsync(
        Guid? communityId, NextPartyDbContext db, IPermissionService permissions, ICurrentUser currentUser, CancellationToken ct)
    {
        var userId = currentUser.RequireUserId();
        var access = communityId is { } id ? await permissions.GetCommunityAccessAsync(id, userId, ct) : null;
        if (communityId is not null && access is null)
        {
            return ApiResults.NotFound("Comunidade não encontrada.");
        }

        var moderator = access?.Has(Permission.ManageMessages) == true;
        return TypedResults.Ok(await db.EveFits
            .AsNoTracking()
            .Where(f => f.CommunityId == communityId && (communityId != null || f.UserId == userId))
            .OrderByDescending(f => f.CreatedAt)
            .Select(f => new EveFitDto(f.Id, f.Ship, f.Name, f.Eft, f.User!.DisplayName, moderator || f.UserId == userId, f.CreatedAt))
            .ToListAsync(ct));
    }

    /// <summary>A primeira linha do formato EFT: "[Nave, Nome da build]".</summary>
    [GeneratedRegex(@"^\[(?<ship>[^,\]]{1,100}),\s*(?<name>[^\]]{1,100})\]")]
    private static partial Regex EftHeader();

    private static async Task<IResult> AddFitAsync(
        Guid? communityId,
        [FromBody] AddEveFitRequest request,
        NextPartyDbContext db,
        IPermissionService permissions,
        ICurrentUser currentUser,
        TimeProvider clock,
        CancellationToken ct)
    {
        var userId = currentUser.RequireUserId();
        if (communityId is { } id)
        {
            if (await permissions.GetCommunityAccessAsync(id, userId, ct) is not { } access)
            {
                return ApiResults.NotFound("Comunidade não encontrada.");
            }

            if (!access.Has(Permission.SendMessages))
            {
                return ApiResults.Forbidden();
            }
        }

        var eft = (request.Eft ?? string.Empty).Trim();
        var header = EftHeader().Match(eft);
        if (!header.Success || eft.Length > MaxEft)
        {
            return ApiResults.Invalid("Cole a build como o jogo copia: a primeira linha é [Nave, Nome].");
        }

        if (await db.EveFits.CountAsync(f => f.CommunityId == communityId && (communityId != null || f.UserId == userId), ct) >= MaxFits)
        {
            return ApiResults.Invalid($"Dá para guardar no máximo {MaxFits} builds aqui.");
        }

        var fit = new EveFit
        {
            Id = NextPartyId.NewId(),
            CommunityId = communityId,
            UserId = userId,
            Ship = header.Groups["ship"].Value.Trim(),
            Name = header.Groups["name"].Value.Trim(),
            Eft = eft,
            CreatedAt = clock.GetUtcNow(),
        };
        db.EveFits.Add(fit);
        await db.SaveChangesAsync(ct);
        var author = await db.Users.Where(u => u.Id == userId).Select(u => u.DisplayName).FirstAsync(ct);
        return TypedResults.Ok(new EveFitDto(fit.Id, fit.Ship, fit.Name, fit.Eft, author, true, fit.CreatedAt));
    }

    private static async Task<IResult> DeleteFitAsync(
        Guid fitId, NextPartyDbContext db, IPermissionService permissions, ICurrentUser currentUser, CancellationToken ct)
    {
        var userId = currentUser.RequireUserId();
        var fit = await db.EveFits.FirstOrDefaultAsync(f => f.Id == fitId, ct);
        // De outra pessoa, só quem modera a comunidade da build.
        if (fit is null || (fit.UserId != userId
            && (fit.CommunityId is not { } id || (await permissions.GetCommunityAccessAsync(id, userId, ct))?.Has(Permission.ManageMessages) != true)))
        {
            return ApiResults.NotFound("Build não encontrada.");
        }

        await db.EveFits.Where(f => f.Id == fitId).ExecuteDeleteAsync(ct);
        return TypedResults.NoContent();
    }

    /// <summary>A URL do EVE que pede a leitura dos contatos; a volta é a mesma das conexões, presa a este navegador (ADR 0041).</summary>
    private static async Task<IResult> StartStandingsAsync(
        EveStandings eve, IConnectionService connections, ICurrentUser currentUser, IOptions<ConnectionsOptions> options, HttpContext http, CancellationToken ct)
    {
        if (!connections.IsConfigured(ConnectionProvider.Eve))
        {
            return ApiResults.Unavailable("EVE Online não está configurado nesta instância do NextParty.");
        }

        var browser = OAuthBrowserBinding.Issue(http, options.Value, OAuthBrowserBinding.Lifetime(options.Value));
        return TypedResults.Ok(new StartConnectionResponse(await eve.StartAsync(currentUser.RequireUserId(), browser, ct)));
    }

    private static async Task<IResult> MarketPlacesAsync(int typeId, EveMarket market, CancellationToken ct)
        => await market.PlacesAsync(typeId, ct) is { } places
            ? TypedResults.Ok(places)
            : ApiResults.Unavailable("O EVE não respondeu. Tente de novo em instantes.");

    private static async Task<IResult> MarketAsync(int typeId, EveMarket market, CancellationToken ct)
        => await market.GetAsync(typeId, ct) is { } item
            ? TypedResults.Ok(item)
            : ApiResults.Unavailable("O EVE não respondeu. Tente de novo em instantes.");
}
