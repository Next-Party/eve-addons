"use client";

import { useEffect, useState } from "react";
import { ToggleRow } from "@/components/ui/ToggleRow";
import { useAddonOverlayPreference } from "@/lib/addon-session";
import { desktopAddonOverlay } from "@/lib/desktop-bridge";
import { useEveWatch } from "@/lib/eve-watch";
import { useT } from "@/lib/i18n";

/** "Mostrar sobre o jogo": o painel do EVE, um só para todos os addons dele. Só no app de Windows. */
export function EveOverlayToggle() {
  const t = useT();
  const { overlay, setOverlay } = useEveWatch();
  const enabled = useAddonOverlayPreference((state) => state.enabled);
  // Depois de montar, para o servidor e o navegador desenharem igual.
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(desktopAddonOverlay() !== null), []);
  return inApp && enabled ? (
    <ToggleRow label={t("addons.pinOverlay")} description={t("eve.overlayDescription")} checked={overlay} onChange={setOverlay} />
  ) : null;
}
