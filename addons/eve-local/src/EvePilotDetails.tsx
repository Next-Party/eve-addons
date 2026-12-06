import { useT } from "@shared/i18n";
import { ACTIVE_HOURS } from "@shared/lib/eve-zkillboard";
import { useEvePilotDetails } from "@shared/lib/queries-eve";
import { useEveShips } from "@shared/lib/queries-eve-tools";
import { Notice } from "@shared/ui/Notice";
import { Spinner } from "@shared/ui/Spinner";

const hour = (value: number) => `${String(value % 24).padStart(2, "0")}:00`;

/** As naves, os sistemas e o horário de um piloto, pelo zKillboard de agora. */
export function EvePilotDetails({ id }: { id: number }) {
  const t = useT();
  const { data, isPending } = useEvePilotDetails(id);
  const classes = useEveShips(true).data;
  if (isPending) return <Spinner />;
  if (!data) return <Notice tone="error">{t("eve.pilotFailed")}</Notice>;
  const names = Object.assign({}, ...Object.values(classes ?? {})) as Record<string, string>;
  const ships = data.ships.flatMap(({ typeId, kills, losses }) => (names[typeId] ? [`${names[typeId]} (${kills} / ${losses})`] : []));
  const rows = [
    [t("eve.pilotShips"), ships.join(", ")],
    [t("eve.pilotSystems"), data.systems.join(", ")],
    [t("eve.pilotActive"), data.activeFrom === null ? "" : `${hour(data.activeFrom)} – ${hour(data.activeFrom + ACTIVE_HOURS)}`],
  ];
  return (
    <div className="flex flex-col gap-2 text-sm">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-ink-500">{label}</dt>
            <dd className="text-ink-200">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      <a href={`https://zkillboard.com/character/${id}/`} target="_blank" rel="noreferrer" className="self-start font-semibold text-brand-300 hover:underline">
        {t("eve.pilotZkill")}
      </a>
    </div>
  );
}
