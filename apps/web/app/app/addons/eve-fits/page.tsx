"use client";

import dynamic from "next/dynamic";
import { EveAddonPage } from "@/components/eve/EveAddonPage";

const EveFitsView = dynamic(() => import("@/components/eve/EveFitsView").then((module) => module.EveFitsView), { ssr: false });

export default function EveFitsPage() {
  return (
    <EveAddonPage module="eve-fits">
      <EveFitsView />
    </EveAddonPage>
  );
}
