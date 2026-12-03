"use client";

import dynamic from "next/dynamic";
import { EveAddonPage } from "@/components/eve/EveAddonPage";

const EveLocalView = dynamic(() => import("@/components/eve/EveLocalView").then((module) => module.EveLocalView), { ssr: false });

export default function EveLocalPage() {
  return (
    <EveAddonPage module="eve-local">
      <EveLocalView />
    </EveAddonPage>
  );
}
