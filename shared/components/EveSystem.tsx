import clsx from "clsx";
import { eveSecurity, eveSecurityStep } from "@shared/lib/eve-watch";

/**
 * Um sistema do EVE como todos os addons mostram: a segurança na cor do jogo, antes do nome. Assim rota, portões e
 * mercado leem igual (antes cada um tinha o seu jeito, um em cinza, outro colorido).
 */
export function EveSystem({ name, security, bold = false, className }: { name: string; security: number; bold?: boolean; className?: string }) {
  return (
    <span className={clsx("whitespace-nowrap", className)}>
      <span className="tabular-nums" style={{ color: `var(--eve-security-${eveSecurityStep(security)})` }}>
        {eveSecurity(security)}
      </span>{" "}
      <span className={clsx("text-ink-100", bold ? "font-bold" : "font-medium")}>{name}</span>
    </span>
  );
}
