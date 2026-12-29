# eve-addons-api

O serviço dos addons do EVE: rotas, gate camps, sistemas próximos e os wormholes do EVE-Scout. Roda num contêiner só dele, separado do NextParty: se cair, travar ou encher a memória, só os addons do EVE param, e eles dizem que o servidor está fora do ar.

TypeScript direto no Node 24, sem dependências e sem build. Não tem banco: guarda na memória a última hora de naves destruídas e, no volume, só a pausa que o zKillboard pedir.

## Rotas

Todas em `GET`, com `Authorization: Bearer <token>`. Cookie nunca é lido. O erro vem como `{ code, message }`, no idioma do `Accept-Language`.

| Rota | Quem pode pedir | O que devolve |
| --- | --- | --- |
| `/api/v1/gate-camps` | `eve-gates` | Os portões com naves destruídas na última hora |
| `/api/v1/route?from&via&to&highSec&avoidCamps&wormholes&avoid` | `eve-gates`, `eve-intel` | A rota, com o que há em cada sistema |
| `/api/v1/nearby?system` | `eve-intel` | Os sistemas a até 10 saltos |
| `/api/v1/scout` | `eve-wormholes` | Os wormholes de Thera e Turnur |
| `/api/v1/kills?after` | o próprio NextParty (`addon: "nextparty"`) | As mortes depois de uma sequência, para o killfeed das comunidades |
| `/healthz` | sem token | O processo responde; `map` e `live` dizem se o mapa carregou e se o fluxo está em dia |

## Quem é a pessoa

O NextParty assina um token JWT ES256 de 5 minutos e o entrega à página do addon. O serviço confere com a chave pública, e só:

| Campo | Valor |
| --- | --- |
| `iss` | `nextparty` |
| `aud` | a origem das páginas (`AUDIENCE`) |
| `sub` | o id da pessoa, usado só no limite de pedidos |
| `addon` | o addon que pediu |
| `iat`, `exp` | quando foi assinado e quando vence |

O serviço não guarda quem pediu o quê.

## Configuração

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `NEXTPARTY_PUBLIC_KEY` | obrigatória | A chave pública (SPKI DER em base64). Duas, separadas por vírgula, durante uma troca |
| `AUDIENCE` | `https://eve.nextpartyapp.com` | A audiência aceita |
| `ZKILLBOARD_FEED` | `off` | `on` liga a leitura do zKillboard |
| `PORT` | `8080` | A porta dentro do contêiner |

O zKillboard limita por IP e bloqueia por uma hora quem passa do limite. **Só pode haver um leitor por IP**: ligue o `ZKILLBOARD_FEED` depois de desligar qualquer outro no mesmo servidor. Desligado, tudo funciona, mas as respostas saem com `live: false`, e o addon avisa que os dados estão atrasados.

O par de chaves (a privada fica só com o NextParty):

```sh
openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt -outform DER -out privada.der
openssl pkey -inform DER -in privada.der -pubout -outform DER | base64 -w0   # NEXTPARTY_PUBLIC_KEY
base64 -w0 privada.der                                                       # a chave de assinatura do NextParty
```

## Rodar

```sh
docker compose up -d --build   # 256 MB, meia CPU, rede própria, sem porta publicada
```

Ao partir, ele bloqueia os endereços de redes internas (10/8, 172.16/12, 192.168/16 e afins) e só depois vira um usuário sem privilégio: não alcança banco nem outro serviço de quem hospeda, nem pelo IP.

O contêiner só é alcançado pela rede `nextparty-eve-addons-api`. Quem serve as páginas dos addons entra nela e repassa `/api/` da mesma origem para `nextparty-eve-addons-api:8080`; por isso não há CORS.

Sem Docker: `NEXTPARTY_PUBLIC_KEY=… node src/main.ts`. Os testes rodam com os do repositório: `npx vitest run server`.
