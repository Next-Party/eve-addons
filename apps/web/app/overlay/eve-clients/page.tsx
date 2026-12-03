"use client";

import { useEffect, useState } from "react";

const POSITION_KEY = "nextparty.eve-clients.v1";

/**
 * `/overlay/eve-clients`: só os nomes das contas do EVE, por onde se arrasta a janela (ADR 0080). As miniaturas ao vivo
 * quem desenha é o Windows, no espaço de baixo de cada nome. As medidas são as de `TILE` no app
 * (apps/desktop/src/main/eve/client-switcher.ts).
 */
export default function EveClientsPage() {
  const [names, setNames] = useState<string[]>([]);

  useEffect(() => {
    const read = () => {
      try {
        const value: unknown = JSON.parse(decodeURIComponent(window.location.hash.slice(1)));
        setNames(Array.isArray(value) ? value.filter((name): name is string => typeof name === "string") : []);
      } catch {
        setNames([]);
      }
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  // A janela volta para onde a pessoa a deixou.
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(POSITION_KEY) ?? "null") as { x: number; y: number } | null;
      if (saved) window.moveTo(saved.x, saved.y);
    } catch {
      // Nada salvo.
    }
    let last = `${window.screenX},${window.screenY}`;
    const timer = window.setInterval(() => {
      const now = `${window.screenX},${window.screenY}`;
      if (now === last) return;
      last = now;
      window.localStorage.setItem(POSITION_KEY, JSON.stringify({ x: window.screenX, y: window.screenY }));
    }, 1_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-base-950">
      {names.map((name, index) => (
        <div
          key={`${index}:${name}`}
          style={{ height: 20, marginBottom: 135, ["WebkitAppRegion" as string]: "drag" }}
          className="truncate px-2 text-xs leading-5 font-bold text-ink-100"
        >
          {name || "EVE"}
        </div>
      ))}
    </main>
  );
}
