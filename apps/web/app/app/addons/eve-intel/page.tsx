"use client";

import dynamic from "next/dynamic";
import { EveAddonPage } from "@/components/eve/EveAddonPage";

const EveIntelView = dynamic(() => import("@/components/eve/EveIntelView").then((module) => module.EveIntelView), { ssr: false });

export default function EveIntelPage() {
  return (
    <EveAddonPage module="eve-intel">
      <EveIntelView />
    </EveAddonPage>
  );
}
