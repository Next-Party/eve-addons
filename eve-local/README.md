# EVE: who's in Local

Paste the Local list and see each pilot's corporation, alliance and PvP record.

### What this add-on accesses

- The names you paste go to the NextParty server, which looks them up on EVE and zKillboard.
- Images come straight from the EVE Online site.

### The code

- Website
  - [addons/eve-local/page.tsx](../apps/web/app/app/addons/eve-local/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveLocalView.tsx](../apps/web/components/eve/EveLocalView.tsx)
  - [eve-intel.ts](../apps/web/lib/eve-intel.ts)
  - [queries-eve.ts](../apps/web/lib/queries-eve.ts)
- Server
  - [EveRouteEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveRouteEndpoints.cs)
  - [EveApi.cs](../apps/api/NextParty.Api/Services/Eve/EveApi.cs)
  - [EveLocalScan.cs](../apps/api/NextParty.Api/Services/Eve/EveLocalScan.cs)

---

## EVE: quem está no Local

Cole a lista do Local e veja a corporação, a aliança e o PvP de cada piloto.

### O que este addon acessa

- Os nomes que você cola vão para o servidor do NextParty, que consulta o EVE e o zKillboard.
- As imagens vêm direto do site do EVE Online.

### O código

- Site
  - [addons/eve-local/page.tsx](../apps/web/app/app/addons/eve-local/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveLocalView.tsx](../apps/web/components/eve/EveLocalView.tsx)
  - [eve-intel.ts](../apps/web/lib/eve-intel.ts)
  - [queries-eve.ts](../apps/web/lib/queries-eve.ts)
- Servidor
  - [EveRouteEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveRouteEndpoints.cs)
  - [EveApi.cs](../apps/api/NextParty.Api/Services/Eve/EveApi.cs)
  - [EveLocalScan.cs](../apps/api/NextParty.Api/Services/Eve/EveLocalScan.cs)
