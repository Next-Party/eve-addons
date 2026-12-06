import { useEveIntel } from "@shared/lib/eve-intel";
import { useFromBackground } from "@shared/lib/page-messages";
import { useEffect, useState } from "react";
import { EveIntelView } from "./EveIntelView";
import { EveNetworksSection } from "./EveNetworksSection";
import { INTEL_MESSAGE, type IntelLive } from "./intel-live";
import { readInviteCode } from "./queries-eve-networks";

/** O convite de uma rede de intel chega como `?rede=` no endereço da interface. */
function inviteFromAddress(): string | null {
  const raw = new URLSearchParams(window.location.search).get("rede");
  return raw ? readInviteCode(raw) : null;
}

/** A interface do eve-intel: os canais, a distância, os avisos e as redes de intel. Quem lê os logs é a página de fundo. */
export function IntelInterface() {
  const live = useFromBackground<IntelLive | null>(INTEL_MESSAGE, null);
  useEffect(() => {
    if (live) useEveIntel.setState(live);
  }, [live]);
  const [invite, setInvite] = useState(inviteFromAddress);

  return (
    <div className="h-full overflow-y-auto">
      <EveIntelView />
      <div className="mx-auto w-full max-w-3xl px-6 pb-8">
        <EveNetworksSection
          invite={invite}
          onInviteDone={() => {
            const url = new URL(window.location.href);
            url.searchParams.delete("rede");
            window.history.replaceState(null, "", url);
            setInvite(null);
          }}
        />
      </div>
    </div>
  );
}
