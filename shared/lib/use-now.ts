import { useEffect, useState } from "react";
import { usePageHidden } from "../host/page";

/**
 * Hora atual que se atualiza sozinha a cada `intervalMs`, para relógios na tela. Desligado, não roda
 * timer nenhum e devolve a hora do último render. Com a página fora da vista (segundo quem hospeda)
 * também para, e volta com a hora certa na hora em que ela reaparece.
 */
export function useNow(intervalMs: number, enabled = true): number {
  const [now, setNow] = useState(() => Date.now());
  const hidden = usePageHidden();

  useEffect(() => {
    if (!enabled || hidden) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [enabled, hidden, intervalMs]);

  return now;
}
