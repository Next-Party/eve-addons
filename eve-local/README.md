# EVE: ThreatScan

Copy the Local list and see who's dangerous, with corporation, alliance and PvP record.

### What this add-on accesses

- The names you paste go to the NextParty server, which looks them up on EVE and zKillboard.
- In the Windows app, it reads the text you copy with EVE in front. Only a list of names leaves the PC.
- If you import your standings, it reads the character's contacts once. They stay on this PC.
- Images come straight from the EVE Online site.

### The code

- Website
  - [addons/eve-local/page.tsx](../apps/web/app/app/addons/eve-local/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveLocalSettings.tsx](../apps/web/components/eve/EveLocalSettings.tsx)
  - [EveLocalView.tsx](../apps/web/components/eve/EveLocalView.tsx)
  - [EveLocalWatch.tsx](../apps/web/components/eve/EveLocalWatch.tsx)
  - [EveMarks.tsx](../apps/web/components/eve/EveMarks.tsx)
  - [OverlayShortcutRows.tsx](../apps/web/components/eve/OverlayShortcutRows.tsx)
  - [eve-intel.ts](../apps/web/lib/eve-intel.ts)
  - [eve-overlay-layout.ts](../apps/web/lib/eve-overlay-layout.ts)
  - [eve-threat.ts](../apps/web/lib/eve-threat.ts)
  - [eve-watch.ts](../apps/web/lib/eve-watch.ts)
  - [queries-eve.ts](../apps/web/lib/queries-eve.ts)
- Windows app
  - [chat-logs.ts](../apps/desktop/src/main/eve/chat-logs.ts)
  - [client-switcher.ts](../apps/desktop/src/main/eve/client-switcher.ts)
  - [client-windows.ts](../apps/desktop/src/main/eve/client-windows.ts)
  - [copied.ts](../apps/desktop/src/main/eve/copied.ts)
  - [ipc.ts](../apps/desktop/src/main/eve/ipc.ts)
- Server
  - [EveRouteEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveRouteEndpoints.cs)
  - [EveApi.cs](../apps/api/NextParty.Api/Services/Eve/EveApi.cs)
  - [EveLocalScan.cs](../apps/api/NextParty.Api/Services/Eve/EveLocalScan.cs)
  - [EveStandings.cs](../apps/api/NextParty.Api/Services/Eve/EveStandings.cs)

---

## EVE: ThreatScan

Copie a lista do Local e veja quem é perigoso, com corporação, aliança e PvP.

### O que este addon acessa

- Os nomes que você cola vão para o servidor do NextParty, que consulta o EVE e o zKillboard.
- No app de Windows, lê o texto que você copia com o EVE na frente. Só uma lista de nomes sai do PC.
- Se você importar os standings, lê uma vez os contatos do personagem. Eles ficam neste PC.
- As imagens vêm direto do site do EVE Online.

### O código

- Site
  - [addons/eve-local/page.tsx](../apps/web/app/app/addons/eve-local/page.tsx)
  - [EveAddonPage.tsx](../apps/web/components/eve/EveAddonPage.tsx)
  - [EveLocalSettings.tsx](../apps/web/components/eve/EveLocalSettings.tsx)
  - [EveLocalView.tsx](../apps/web/components/eve/EveLocalView.tsx)
  - [EveLocalWatch.tsx](../apps/web/components/eve/EveLocalWatch.tsx)
  - [EveMarks.tsx](../apps/web/components/eve/EveMarks.tsx)
  - [OverlayShortcutRows.tsx](../apps/web/components/eve/OverlayShortcutRows.tsx)
  - [eve-intel.ts](../apps/web/lib/eve-intel.ts)
  - [eve-overlay-layout.ts](../apps/web/lib/eve-overlay-layout.ts)
  - [eve-threat.ts](../apps/web/lib/eve-threat.ts)
  - [eve-watch.ts](../apps/web/lib/eve-watch.ts)
  - [queries-eve.ts](../apps/web/lib/queries-eve.ts)
- App de Windows
  - [chat-logs.ts](../apps/desktop/src/main/eve/chat-logs.ts)
  - [client-switcher.ts](../apps/desktop/src/main/eve/client-switcher.ts)
  - [client-windows.ts](../apps/desktop/src/main/eve/client-windows.ts)
  - [copied.ts](../apps/desktop/src/main/eve/copied.ts)
  - [ipc.ts](../apps/desktop/src/main/eve/ipc.ts)
- Servidor
  - [EveRouteEndpoints.cs](../apps/api/NextParty.Api/Endpoints/EveRouteEndpoints.cs)
  - [EveApi.cs](../apps/api/NextParty.Api/Services/Eve/EveApi.cs)
  - [EveLocalScan.cs](../apps/api/NextParty.Api/Services/Eve/EveLocalScan.cs)
  - [EveStandings.cs](../apps/api/NextParty.Api/Services/Eve/EveStandings.cs)
