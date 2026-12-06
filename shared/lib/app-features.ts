import { desktopAppVersion } from "../host/desktop";
import { compareVersions } from "./versions";

/** O app tem o recurso desde `since`. Fora do app, não tem. */
function appSince(since: string): boolean {
  return compareVersions(desktopAppVersion() ?? "", since) >= 0;
}

/** O app 1.0.11 deixa trocar os atalhos dos addons. */
export const hasShortcutEditor = () => appSince("1.0.11");

/** O app 1.0.12 tem o atalho que avisa a sala. */
export const hasReportShortcut = () => appSince("1.0.12");

/** O app 1.0.13 tem os atalhos dos avisos à frota e lê o log de combate e mineração. */
export const hasFleetAlerts = () => appSince("1.0.13");
