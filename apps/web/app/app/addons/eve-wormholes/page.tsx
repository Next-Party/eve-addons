"use client";

import dynamic from "next/dynamic";
import { EveAddonPage } from "@/components/eve/EveAddonPage";

const EveWormholesView = dynamic(() => import("@/components/eve/EveWormholesView").then((module) => module.EveWormholesView), { ssr: false });

export default function EveWormholesPage() {
  return (
    <EveAddonPage module="eve-wormholes">
      <EveWormholesView />
    </EveAddonPage>
  );
}
