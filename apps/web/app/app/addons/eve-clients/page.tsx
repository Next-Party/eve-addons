"use client";

import dynamic from "next/dynamic";
import { EveAddonPage } from "@/components/eve/EveAddonPage";

const EveClientsView = dynamic(() => import("@/components/eve/EveClientsView").then((module) => module.EveClientsView), { ssr: false });

export default function EveClientsPage() {
  return (
    <EveAddonPage module="eve-clients">
      <EveClientsView />
    </EveAddonPage>
  );
}
