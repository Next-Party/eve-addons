# EVE: market

Compare an item's price across the five trade hubs.

### What this add-on accesses

- The item you pick goes to the NextParty server, which looks up prices on EVE and EVE Tycoon.
- Images come straight from the EVE Online site.

### The code

- Website
  - [addons/eve-market/page.tsx](../apps/web/app/app/addons/eve-market/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveMarketChart.tsx](../apps/web/components/eve/EveMarketChart.tsx)
  - [EveMarketTree.tsx](../apps/web/components/eve/EveMarketTree.tsx)
  - [EveMarketView.tsx](../apps/web/components/eve/EveMarketView.tsx)
  - [EveMarketWatch.tsx](../apps/web/components/eve/EveMarketWatch.tsx)
  - [OverlayShortcutRows.tsx](../apps/web/components/eve/OverlayShortcutRows.tsx)
  - [eve-market.ts](../apps/web/lib/eve-market.ts)
  - [eve-overlay-layout.ts](../apps/web/lib/eve-overlay-layout.ts)
  - [eve-watch.ts](../apps/web/lib/eve-watch.ts)
  - [queries-eve-tools.ts](../apps/web/lib/queries-eve-tools.ts)
- Windows app
  - [chat-logs.ts](../apps/desktop/src/main/eve/chat-logs.ts)
  - [client-switcher.ts](../apps/desktop/src/main/eve/client-switcher.ts)
  - [client-windows.ts](../apps/desktop/src/main/eve/client-windows.ts)
  - [copied.ts](../apps/desktop/src/main/eve/copied.ts)
  - [ipc.ts](../apps/desktop/src/main/eve/ipc.ts)
- Server
  - [EveToolEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveToolEndpoints.cs)
  - [EveApi.cs](../apps/api/NextParty.Api/Services/Eve/EveApi.cs)
  - [EveMarket.cs](../apps/api/NextParty.Api/Services/Eve/EveMarket.cs)

---

## EVE: mercado

Compare o preço de um item nos cinco centros de comércio.

### O que este addon acessa

- O item que você escolhe vai para o servidor do NextParty, que consulta os preços no EVE e no EVE Tycoon.
- As imagens vêm direto do site do EVE Online.

### O código

- Site
  - [addons/eve-market/page.tsx](../apps/web/app/app/addons/eve-market/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveMarketChart.tsx](../apps/web/components/eve/EveMarketChart.tsx)
  - [EveMarketTree.tsx](../apps/web/components/eve/EveMarketTree.tsx)
  - [EveMarketView.tsx](../apps/web/components/eve/EveMarketView.tsx)
  - [EveMarketWatch.tsx](../apps/web/components/eve/EveMarketWatch.tsx)
  - [OverlayShortcutRows.tsx](../apps/web/components/eve/OverlayShortcutRows.tsx)
  - [eve-market.ts](../apps/web/lib/eve-market.ts)
  - [eve-overlay-layout.ts](../apps/web/lib/eve-overlay-layout.ts)
  - [eve-watch.ts](../apps/web/lib/eve-watch.ts)
  - [queries-eve-tools.ts](../apps/web/lib/queries-eve-tools.ts)
- App de Windows
  - [chat-logs.ts](../apps/desktop/src/main/eve/chat-logs.ts)
  - [client-switcher.ts](../apps/desktop/src/main/eve/client-switcher.ts)
  - [client-windows.ts](../apps/desktop/src/main/eve/client-windows.ts)
  - [copied.ts](../apps/desktop/src/main/eve/copied.ts)
  - [ipc.ts](../apps/desktop/src/main/eve/ipc.ts)
- Servidor
  - [EveToolEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveToolEndpoints.cs)
  - [EveApi.cs](../apps/api/NextParty.Api/Services/Eve/EveApi.cs)
  - [EveMarket.cs](../apps/api/NextParty.Api/Services/Eve/EveMarket.cs)
