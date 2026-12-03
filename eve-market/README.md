# EVE: market

Compare an item's price across the five trade hubs.

### What this add-on accesses

- The item you pick goes to the NextParty server, which looks up prices on EVE.
- Images come straight from the EVE Online site.

### The code

- Website
  - [addons/eve-market/page.tsx](../apps/web/app/app/addons/eve-market/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveMarketView.tsx](../apps/web/components/eve/EveMarketView.tsx)
  - [queries-eve-tools.ts](../apps/web/lib/queries-eve-tools.ts)
- Server
  - [EveToolEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveToolEndpoints.cs)
  - [EveApi.cs](../apps/api/NextParty.Api/Services/Eve/EveApi.cs)
  - [EveMarket.cs](../apps/api/NextParty.Api/Services/Eve/EveMarket.cs)

---

## EVE: mercado

Compare o preço de um item nos cinco centros de comércio.

### O que este addon acessa

- O item que você escolhe vai para o servidor do NextParty, que consulta os preços no EVE.
- As imagens vêm direto do site do EVE Online.

### O código

- Site
  - [addons/eve-market/page.tsx](../apps/web/app/app/addons/eve-market/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveMarketView.tsx](../apps/web/components/eve/EveMarketView.tsx)
  - [queries-eve-tools.ts](../apps/web/lib/queries-eve-tools.ts)
- Servidor
  - [EveToolEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveToolEndpoints.cs)
  - [EveApi.cs](../apps/api/NextParty.Api/Services/Eve/EveApi.cs)
  - [EveMarket.cs](../apps/api/NextParty.Api/Services/Eve/EveMarket.cs)
