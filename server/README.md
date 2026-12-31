# eve-addons-api

O serviço dos addons do EVE: rotas, gate camps, mercado, pilotos do Local, builds, marcas, mapa de wormholes e redes de intel. Roda num contêiner só dele, separado do NextParty: se cair, travar ou encher a memória, só os addons do EVE param, e eles dizem que o servidor está fora do ar.

TypeScript direto no Node 24, sem dependências e sem build. No volume ficam o que as pessoas guardam, num arquivo SQLite (`eve-addons.db`), a cópia diária dele e a pausa que o zKillboard pedir. A última hora de naves destruídas fica na memória.

## Rotas

Todas com `Authorization: Bearer <token>`. Cookie nunca é lido. O erro vem como `{ code, message }`, no idioma do `Accept-Language`.

| Rota | Quem pode pedir | O que devolve |
| --- | --- | --- |
| `/api/v1/gate-camps` | `eve-gates` | Os portões com naves destruídas na última hora |
| `/api/v1/route?from&via&to&highSec&avoidCamps&wormholes&avoid` | `eve-gates`, `eve-intel` | A rota, com o que há em cada sistema |
| `/api/v1/nearby?system` | `eve-intel` | Os sistemas a até 10 saltos |
| `/api/v1/scout` | `eve-wormholes` | Os wormholes de Thera e Turnur |
| `/api/v1/market/{item}` e `/places` | `eve-market` | Os preços nos centros de comércio, o histórico e onde comprar |
| `POST /api/v1/local` | `eve-local` | Quem são os pilotos destes nomes |
| `/api/v1/fits` e `/fits/{comunidade}` | `eve-fits` | As builds pessoais e as da comunidade (`GET`, `POST`; `PATCH` e `DELETE` em `/fits/{build}`) |
| `/api/v1/marks` | `eve-local` | As marcas das comunidades (`POST /marks/{comunidade}`, `DELETE /marks/{marca}`) |
| `/api/v1/map/{sala}` | `eve-wormholes` | O mapa de wormholes da sala (`GET`, `POST`; `PATCH` e `DELETE` em `/map/{sala}/{wormhole}`) |
| `/api/v1/networks` e abaixo | `eve-intel`, `eve-local` | As redes de intel: criar, procurar, entrar, aceitar, promover e sair |
| `POST /api/v1/alert` | `eve-intel`, `eve-local` | Avisa as redes de intel e as comunidades com o Roster EVE |
| `/api/v1/events?after` | `eve-intel`, `eve-local` | Espera até 25 s por um aviso para a pessoa; `next` é o `after` do pedido seguinte |
| `/api/v1/owners`, `POST /api/v1/forget`, `/api/v1/people/{id}` | o próprio NextParty | De quem há dados, apagar os de quem saiu e entregar os de uma pessoa (exclusão e exportação da conta) |
| `/api/v1/kills?after` | o próprio NextParty (`addon: "nextparty"`) | As mortes depois de uma sequência, para o killfeed das comunidades |
| `/healthz` | sem token | O processo responde; `map` e `live` dizem se o mapa carregou e se o fluxo está em dia |

## Quem é a pessoa

O NextParty assina um token JWT ES256 de 5 minutos e o entrega à página do addon. O serviço confere com a chave pública, e só:

| Campo | Valor |
| --- | --- |
| `iss` | `nextparty` |
| `aud` | a origem das páginas (`AUDIENCE`) |
| `sub` | o id da pessoa |
| `addon` | o addon que pediu |
| `name` | o nome que os outros veem numa build, numa marca ou num aviso |
| `communities` | as comunidades da pessoa: o id e um número (1 escreve, 2 modera, 4 tem o Roster EVE) |
| `channel` | a sala do mapa de wormholes: `id` e `write`. Só vem se a pessoa vê a sala |
| `iat`, `exp` | quando foi assinado e quando vence |

O serviço acredita só nisto: não pergunta ao NextParty nem lê o banco dele. Quem sai de uma comunidade perde o acesso quando o token vence, em até 5 minutos. O serviço não guarda quem pediu o quê.

## Configuração

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `NEXTPARTY_PUBLIC_KEY` | obrigatória | A chave pública (SPKI DER em base64). Duas, separadas por vírgula, durante uma troca |
| `AUDIENCE` | `https://eve.nextpartyapp.com` | A audiência aceita |
| `ZKILLBOARD_FEED` | `off` | `on` liga a leitura do zKillboard |
| `DATA_DIR` | `/data` | Onde ficam o banco e a cópia diária (`backup/eve-addons.db`) |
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

## Os dados

Até receber os dados de quem hospedava os addons, as rotas de builds, marcas, mapa e redes respondem 503 (`data_loading`): uma lista vazia pareceria perda. A importação grava tudo ou nada, confere relendo linha por linha e só roda uma vez. Num serviço novo, sem nada de antes, importe `{}`:

```sh
echo '{}' | docker exec -i -u node nextparty-eve-addons-api node src/import.ts
```

Para levar os dados embora, pare o serviço antes, para nada ser escrito depois da cópia:

```sh
docker compose stop api && docker compose run --rm -T -u node api node src/export.ts > dados.json
```

## Sem Docker

`NEXTPARTY_PUBLIC_KEY=… node src/main.ts`. Os testes rodam com os do repositório: `npx vitest run server`.
