using System.Collections.Concurrent;
using System.Text.Json;

namespace NextParty.Api.Services.Eve;

/// <summary>Um sistema solar do EVE.</summary>
public sealed record EveSystem(int Id, string Name, double Security)
{
    /// <summary>O jogo arredonda: 0,45 já aparece como 0,5, alta segurança.</summary>
    public bool HighSec => Security >= 0.45;
}

/// <summary>Um stargate: está em <c>SystemId</c>, nesta posição, e leva a <c>ToSystemId</c>.</summary>
public sealed record EveGate(int SystemId, int ToSystemId, double X, double Y, double Z);

/// <summary>Uma nave destruída por jogadores, e o stargate (pelo destino) em que foi, se foi num.</summary>
public sealed record EveKill(DateTimeOffset Time, int SystemId, int? GateTo);

/// <summary>Movimento num stargate na última hora. <c>Camped</c>: alguém parece estar esperando nele agora.</summary>
public sealed record EveGateActivity(EveSystem System, EveSystem To, int Kills, DateTimeOffset LastKillAt, bool Camped);

/// <summary>
/// O mapa de stargates e as naves destruídas na última hora: diz quais portões estão sendo vigiados (gate camp) e
/// traça rotas. Só memória, sem rede: quem alimenta é o <see cref="EveKillFeedWorker"/>.
/// </summary>
public sealed class EveGateWatch
{
    public static readonly TimeSpan Window = TimeSpan.FromHours(1);

    /// <summary>Duas naves no mesmo portão dentro deste tempo: é camp, não briga de passagem.</summary>
    public static readonly TimeSpan CampWindow = TimeSpan.FromMinutes(30);

    public const int CampKills = 2;

    /// <summary>100 km, em metros.</summary>
    private const double GateRange = 100_000;

    /// <summary>Cápsula e cápsula genolution: a mesma morte da nave, contada de novo.</summary>
    private static readonly int[] Pods = [670, 33328];

    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };

    private readonly Dictionary<int, EveSystem> _systems;
    private readonly Dictionary<string, EveSystem> _byName;
    private readonly ILookup<int, EveGate> _gates;
    private readonly ConcurrentDictionary<long, EveKill> _kills = new();

    public EveGateWatch(IEnumerable<EveSystem> systems, IEnumerable<EveGate> gates)
    {
        _systems = systems.ToDictionary(s => s.Id);
        _byName = _systems.Values.DistinctBy(s => s.Name, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(s => s.Name, StringComparer.OrdinalIgnoreCase);
        _gates = gates.Where(g => _systems.ContainsKey(g.SystemId) && _systems.ContainsKey(g.ToSystemId)).ToLookup(g => g.SystemId);
    }

    public EveSystem? Find(string? name) => _byName.GetValueOrDefault((name ?? string.Empty).Trim());

    public EveSystem? Find(int id) => _systems.GetValueOrDefault(id);

    /// <summary>Guarda o killmail como o zKillboard entrega. Morte para NPC, cápsula e posição fora do mapa não contam.</summary>
    public void Add(string killmail)
    {
        if (JsonSerializer.Deserialize<KillmailRow>(killmail, Json) is not { Esi: { Victim: { } victim } esi } row
            || row.Zkb?.Npc == true
            || Pods.Contains(victim.ShipTypeId)
            || !_systems.ContainsKey(esi.SolarSystemId))
        {
            return;
        }

        var gate = victim.Position is { } at
            ? _gates[esi.SolarSystemId].FirstOrDefault(g => Math.Pow(g.X - at.X, 2) + Math.Pow(g.Y - at.Y, 2) + Math.Pow(g.Z - at.Z, 2) <= GateRange * GateRange)
            : null;
        _kills[row.KillmailId] = new EveKill(esi.KillmailTime, esi.SolarSystemId, gate?.ToSystemId);
    }

    public void Prune(DateTimeOffset now)
    {
        foreach (var (id, kill) in _kills)
        {
            if (kill.Time < now - Window)
            {
                _kills.TryRemove(id, out _);
            }
        }
    }

    /// <summary>Os portões com mortes na última hora, os com camp primeiro.</summary>
    public IReadOnlyList<EveGateActivity> Gates(DateTimeOffset now) => _kills.Values
        .Where(k => k.GateTo != null && k.Time >= now - Window)
        .GroupBy(k => (k.SystemId, To: k.GateTo!.Value))
        .Select(g => new EveGateActivity(
            _systems[g.Key.SystemId],
            _systems[g.Key.To],
            g.Count(),
            g.Max(k => k.Time),
            g.Count(k => k.Time >= now - CampWindow) >= CampKills))
        .OrderByDescending(g => g.Camped)
        .ThenByDescending(g => g.Kills)
        .ThenByDescending(g => g.LastKillAt)
        .ToList();

    public int Kills(int systemId, DateTimeOffset now) => _kills.Values.Count(k => k.SystemId == systemId && k.Time >= now - Window);

    /// <summary>Os sistemas a até <paramref name="jumps"/> saltos, com a distância; o próprio é 0.</summary>
    public IReadOnlyDictionary<EveSystem, int> Nearby(EveSystem from, int jumps)
    {
        var distances = new Dictionary<EveSystem, int> { [from] = 0 };
        var queue = new Queue<EveSystem>([from]);
        while (queue.TryDequeue(out var current))
        {
            var next = distances[current] + 1;
            foreach (var system in next > jumps ? [] : _gates[current.Id].Select(g => _systems[g.ToSystemId]))
            {
                if (distances.TryAdd(system, next))
                {
                    queue.Enqueue(system);
                }
            }
        }

        return distances;
    }

    /// <summary>
    /// O caminho com menos saltos, com origem e destino; nulo sem caminho. A mais segura desvia do LowSec e do NullSec
    /// enquanto houver volta, por mais longa que seja.
    /// </summary>
    public IReadOnlyList<EveSystem>? Route(EveSystem from, EveSystem to, bool safest)
    {
        // Mais que qualquer volta só por HighSec.
        const int dangerCost = 10_000;
        var cameFrom = new Dictionary<int, int> { [from.Id] = from.Id };
        var costs = new Dictionary<int, int> { [from.Id] = 0 };
        var queue = new PriorityQueue<int, int>([(from.Id, 0)]);
        while (queue.TryDequeue(out var current, out var cost) && current != to.Id)
        {
            foreach (var gate in _gates[current])
            {
                var next = cost + (safest && !_systems[gate.ToSystemId].HighSec ? dangerCost : 1);
                if (next < costs.GetValueOrDefault(gate.ToSystemId, int.MaxValue))
                {
                    costs[gate.ToSystemId] = next;
                    cameFrom[gate.ToSystemId] = current;
                    queue.Enqueue(gate.ToSystemId, next);
                }
            }
        }

        if (!cameFrom.ContainsKey(to.Id))
        {
            return null;
        }

        var route = new List<EveSystem> { to };
        while (route[^1].Id != from.Id)
        {
            route.Add(_systems[cameFrom[route[^1].Id]]);
        }

        route.Reverse();
        return route;
    }

    private sealed record KillmailRow(long KillmailId, EsiRow? Esi, ZkbRow? Zkb);

    private sealed record EsiRow(DateTimeOffset KillmailTime, int SolarSystemId, VictimRow? Victim);

    private sealed record VictimRow(int ShipTypeId, PositionRow? Position);

    private sealed record PositionRow(double X, double Y, double Z);

    private sealed record ZkbRow(bool Npc);
}
