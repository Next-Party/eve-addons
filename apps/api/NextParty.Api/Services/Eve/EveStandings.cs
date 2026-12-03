using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using NextParty.Api.Configuration;
using NextParty.Domain.Enums;
using NextParty.Domain.Entities;
using NextParty.Domain.Identity;

namespace NextParty.Api.Services.Eve;

/// <summary>Um contato do personagem no jogo, com a nota de -10 a 10.</summary>
public sealed record EveStanding(string Name, double Standing);

/// <summary>
/// Os standings que a pessoa deu no jogo (ADR 0080), lidos uma vez, com a autorização dela, e entregues ao site, que os
/// guarda no PC. O token é usado e esquecido, e nada vai para o banco.
/// </summary>
public sealed class EveStandings(EveApi esi, IConnectionService connections, IOptions<ConnectionsOptions> options, IMemoryCache cache, TimeProvider clock)
{
    public const string Scope = "esi-characters.read_contacts.v1";

    /// <summary>shortcut: memória desta instância; com mais de uma API, guardar no Redis.</summary>
    private static readonly TimeSpan Kept = TimeSpan.FromMinutes(10);

    private static string Key(Guid userId) => $"eve-standings:{userId}";

    public Task<string> StartAsync(Guid userId, string browser, CancellationToken cancellationToken)
        => connections.BeginGrantAsync(OAuthProviderDescriptor.Eve, new OAuthGrantRequest(userId, OAuthPurpose.EveStandings, Scope), browser, cancellationToken);

    /// <summary>A volta do EVE. Falso quando a autorização não vale ou o EVE não respondeu.</summary>
    public async Task<bool> CompleteAsync(string state, string code, string? browser, CancellationToken cancellationToken)
    {
        var (grant, _) = await connections.RedeemGrantAsync(OAuthProviderDescriptor.Eve, OAuthPurpose.EveStandings, state, code, browser, cancellationToken);
        if (grant is null
            || options.Value.For(ConnectionProvider.Eve) is not { } provider
            || EveSsoToken.Read(grant.AccessToken, provider.ClientId, clock.GetUtcNow()) is not { } identity
            || await esi.ContactsAsync(identity.CharacterId, grant.AccessToken, cancellationToken) is not { } contacts)
        {
            return false;
        }

        var marked = contacts.Where(c => c.Standing != 0).ToList();
        var names = new Dictionary<long, string>();
        foreach (var batch in marked.Select(c => c.ContactId).Distinct().Chunk(EveApi.NamesBatch))
        {
            if (await esi.NamesAsync(batch, cancellationToken) is not { } found)
            {
                return false;
            }

            foreach (var (id, name) in found)
            {
                names[id] = name;
            }
        }

        cache.Set(Key(grant.UserId), marked.Where(c => names.ContainsKey(c.ContactId)).Select(c => new EveStanding(names[c.ContactId], c.Standing)).ToList(), Kept);
        return true;
    }

    public IReadOnlyList<EveStanding> Read(Guid userId) => cache.Get<List<EveStanding>>(Key(userId)) ?? [];
}
