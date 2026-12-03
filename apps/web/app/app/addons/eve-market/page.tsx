"use client";

import dynamic from "next/dynamic";
import { EveAddonPage } from "@/components/eve/EveAddonPage";

const EveMarketView = dynamic(() => import("@/components/eve/EveMarketView").then((module) => module.EveMarketView), { ssr: false });

export default function EveMarketPage() {
  return (
    <EveAddonPage module="eve-market">
      <EveMarketView />
    </EveAddonPage>
  );
}
