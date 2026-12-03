"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { HomeSidebar } from "@/components/home/HomeSidebar";
import { useT } from "@/lib/i18n";
import { type GameModule, useGamingPreferences } from "@/lib/queries-gaming";

/** A página de um addon do EVE: o conteúdo só monta (e só baixa) para quem instalou (ADR 0080). */
export function EveAddonPage({ module, children }: { module: GameModule; children: ReactNode }) {
  const t = useT();
  const preferences = useGamingPreferences();
  return (
    <>
      <HomeSidebar className="max-md:hidden" />
      {preferences.data?.modules?.includes(module) ? (
        children
      ) : preferences.isSuccess ? (
        <main className="flex min-w-0 flex-1 flex-col items-start gap-3 p-6">
          <p className="text-sm text-ink-400">{t("eve.gatesOff")}</p>
          <Link href="/app/eve" className="text-sm font-semibold text-brand-300 hover:underline">
            {t("eve.seeAddons")}
          </Link>
        </main>
      ) : null}
    </>
  );
}
