"use client";

import dynamic from "next/dynamic";
import { EveAddonPage } from "@/components/eve/EveAddonPage";

const EveGatesView = dynamic(() => import("@/components/eve/EveGatesView").then((module) => module.EveGatesView), { ssr: false });

export default function EveGatesPage() {
  return (
    <EveAddonPage module="eve-gates">
      <EveGatesView />
    </EveAddonPage>
  );
}
