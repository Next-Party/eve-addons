# Serviço do EVE (em breve)

Aqui vai morar o serviço dos addons do EVE (`eve-addons-api`), numa etapa seguinte da migração (ADR 0082 do NextParty, etapa 5):

- as rotas e os gate camps, a partir do fluxo de mortes do zKillboard;
- o mercado, o mapa de wormholes, as builds e as marcas do ThreatScan;
- as redes de intel e os avisos rápidos;
- o EVE-Scout e a ESI.

Até lá, esse código ainda roda dentro do NextParty, e os addons falam com ele pelo host (`shared/host/api.ts`).

O serviço terá banco próprio, não lerá o banco do NextParty e saberá quem é a pessoa só por um token curto assinado pelo NextParty, nunca por cookie.
