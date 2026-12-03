# EVE: intel alerts

Warns you when an intel channel mentions a system near you. Needs the Windows app.

### What this add-on accesses

- Reads the chat logs EVE saves on this PC. No conversation leaves the PC.
- Only the system you are in goes to the NextParty server.

### The code

- Website
  - [addons/eve-intel/page.tsx](../apps/web/app/app/addons/eve-intel/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveIntelView.tsx](../apps/web/components/eve/EveIntelView.tsx)
  - [EveIntelWatch.tsx](../apps/web/components/eve/EveIntelWatch.tsx)
  - [EveOverlayControls.tsx](../apps/web/components/eve/EveOverlayControls.tsx)
  - [EveOverlayEditor.tsx](../apps/web/components/eve/EveOverlayEditor.tsx)
  - [EveOverlayToggle.tsx](../apps/web/components/eve/EveOverlayToggle.tsx)
  - [EveSystemInput.tsx](../apps/web/components/eve/EveSystemInput.tsx)
  - [OverlayShortcutRows.tsx](../apps/web/components/eve/OverlayShortcutRows.tsx)
  - [eve-intel.ts](../apps/web/lib/eve-intel.ts)
  - [eve-market.ts](../apps/web/lib/eve-market.ts)
  - [eve-overlay-layout.ts](../apps/web/lib/eve-overlay-layout.ts)
  - [eve-watch.ts](../apps/web/lib/eve-watch.ts)
  - [queries-eve-tools.ts](../apps/web/lib/queries-eve-tools.ts)
  - [queries-eve.ts](../apps/web/lib/queries-eve.ts)
- Windows app
  - [chat-logs.ts](../apps/desktop/src/main/eve/chat-logs.ts)
  - [client-switcher.ts](../apps/desktop/src/main/eve/client-switcher.ts)
  - [client-windows.ts](../apps/desktop/src/main/eve/client-windows.ts)
  - [copied.ts](../apps/desktop/src/main/eve/copied.ts)
  - [ipc.ts](../apps/desktop/src/main/eve/ipc.ts)
- Server
  - [EveRouteEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveRouteEndpoints.cs)
  - [EveGateWatch.cs](../apps/api/NextParty.Api/Services/Eve/EveGateWatch.cs)
  - [EveKillFeedWorker.cs](../apps/api/NextParty.Api/Services/Eve/EveKillFeedWorker.cs)

---

## EVE: alertas de intel

Avisa quando um canal de intel cita um sistema perto de você. Precisa do app de Windows.

### O que este addon acessa

- Lê os logs de chat que o EVE grava neste PC. Nenhuma conversa sai do PC.
- Só o sistema em que você está vai para o servidor do NextParty.

### O código

- Site
  - [addons/eve-intel/page.tsx](../apps/web/app/app/addons/eve-intel/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveIntelView.tsx](../apps/web/components/eve/EveIntelView.tsx)
  - [EveIntelWatch.tsx](../apps/web/components/eve/EveIntelWatch.tsx)
  - [EveOverlayControls.tsx](../apps/web/components/eve/EveOverlayControls.tsx)
  - [EveOverlayEditor.tsx](../apps/web/components/eve/EveOverlayEditor.tsx)
  - [EveOverlayToggle.tsx](../apps/web/components/eve/EveOverlayToggle.tsx)
  - [EveSystemInput.tsx](../apps/web/components/eve/EveSystemInput.tsx)
  - [OverlayShortcutRows.tsx](../apps/web/components/eve/OverlayShortcutRows.tsx)
  - [eve-intel.ts](../apps/web/lib/eve-intel.ts)
  - [eve-market.ts](../apps/web/lib/eve-market.ts)
  - [eve-overlay-layout.ts](../apps/web/lib/eve-overlay-layout.ts)
  - [eve-watch.ts](../apps/web/lib/eve-watch.ts)
  - [queries-eve-tools.ts](../apps/web/lib/queries-eve-tools.ts)
  - [queries-eve.ts](../apps/web/lib/queries-eve.ts)
- App de Windows
  - [chat-logs.ts](../apps/desktop/src/main/eve/chat-logs.ts)
  - [client-switcher.ts](../apps/desktop/src/main/eve/client-switcher.ts)
  - [client-windows.ts](../apps/desktop/src/main/eve/client-windows.ts)
  - [copied.ts](../apps/desktop/src/main/eve/copied.ts)
  - [ipc.ts](../apps/desktop/src/main/eve/ipc.ts)
- Servidor
  - [EveRouteEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveRouteEndpoints.cs)
  - [EveGateWatch.cs](../apps/api/NextParty.Api/Services/Eve/EveGateWatch.cs)
  - [EveKillFeedWorker.cs](../apps/api/NextParty.Api/Services/Eve/EveKillFeedWorker.cs)
