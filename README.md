# Addons do EVE

Os addons de EVE Online que o [NextParty](https://nextpartyapp.com) instala. Este repositório é a fonte: o que roda é o que a CI daqui gera, a partir do commit publicado. Qualquer pessoa pode ler o código, conferir o que cada addon pede ao app e rodar tudo na própria máquina.

Cada addon entrega:

- **a interface**: a página dele, com a configuração, os relatórios e o histórico. Quem hospeda abre como quiser; no NextParty, em "Abrir addon", numa janela à parte;
- **os painéis do overlay** (se tiver): o que ele mostra sobre o jogo, dentro da janela transparente do motor do overlay ([Next-Party/overlay](https://github.com/Next-Party/overlay)). A moldura, o arrastar, o tamanho e a opacidade são do motor; o addon só desenha o conteúdo;
- **a página de fundo** (se tiver): sem tela, aberta e escondida enquanto o addon está instalado. É onde ficam os vigias, como ler os logs de chat a cada 2 segundos ou acompanhar uma rota.

Nenhuma página fala direto com o app: tudo o que é dele passa pelo host (`shared/host`), pelo protocolo do kit do [Next-Party/overlay](https://github.com/Next-Party/overlay), e cada permissão precisa estar no `manifest.json` do addon.

Um addon também pode usar o que outro addon do EVE sabe, só pelo host e só com as chaves declaradas nos dois manifestos (`shares` em quem publica, `listens` em quem ouve):

| Chave | Quem publica | Quem ouve | Para quê |
| --- | --- | --- | --- |
| `eve.intel-systems` | `eve-intel` | `eve-gates` | Os sistemas que os canais de intel citaram há pouco: a rota vigiada marca os que estão nela. |
| `eve.around` | `eve-intel` | `eve-local` | Os vizinhos e a rota adiante: o ThreatScan usa no alcance dos avisos que chegam de outras pessoas. |

## Os addons e o que cada um pode ler

| Addon | Páginas | Permissões | O que lê e para onde vai |
| --- | --- | --- | --- |
| [`eve-gates`](addons/eve-gates/manifest.json): camps e rotas | interface, fundo, painel "Rota" | `overlay` | A rota que você confere e a lista de sistemas a evitar vão ao [serviço dos addons](server/README.md), que cruza com as naves destruídas do zKillboard e, se você ligar, com os wormholes do EVE-Scout. Nada é lido do PC. |
| [`eve-intel`](addons/eve-intel/manifest.json): alertas de intel | interface, fundo, painel "Alertas de intel" | `game.chatLogs`, `game.gameLogs`, `shortcuts`, `overlay` | Lê os logs de chat que o EVE grava no PC, só dos canais que você escolhe, e o log do jogo (ataque à nave, asteroide esgotado) se você ligar. Nenhuma conversa sai do PC: só o sistema em que você está vai ao [serviço dos addons](server/README.md), para achar os vizinhos. Os avisos rápidos (atalhos) vão às redes de intel que você marcar. |
| [`eve-local`](addons/eve-local/manifest.json): ThreatScan | interface, fundo, painel "ThreatScan" | `clipboard.onShortcut`, `shortcuts`, `overlay` | Lê a área de transferência só quando você aperta o atalho. Os nomes vão ao servidor, que acha os pilotos no EVE; o histórico de PvP vem direto do zKillboard pelo seu PC. As marcas e o histórico ficam neste PC. |
| [`eve-clients`](addons/eve-clients/manifest.json): outras contas | interface, fundo | `game.windows`, `shortcuts` | Pede ao app as miniaturas das janelas do EVE abertas e traz para a frente a que você escolher. Nada sai do PC. |
| [`eve-wormholes`](addons/eve-wormholes/manifest.json): wormholes e mapa | interface | nenhuma | O mapa fica no servidor; quem vê a sala de voz vê o mapa dela. Os buracos públicos vêm do EVE-Scout, pelo [serviço dos addons](server/README.md). |
| [`eve-market`](addons/eve-market/manifest.json): mercado | interface, fundo, painel "Mercado" | `shortcuts`, `overlay` | O item que você escolhe vai ao servidor, que consulta os preços públicos. O atalho só abre e fecha o painel. |
| [`eve-fits`](addons/eve-fits/manifest.json): builds | interface | nenhuma | As builds ficam no servidor; as de um servidor aparecem para os membros dele. |

As imagens de personagens e itens vêm direto do servidor de imagens do EVE Online.

O que cada permissão quer dizer (a lista é fechada, e o app nega o que não está no manifesto):

| Permissão | O que faz |
| --- | --- |
| `game.chatLogs` | Lê os logs de chat que o próprio jogo grava no PC, só dos canais escolhidos. |
| `game.gameLogs` | Lê o log que o próprio jogo grava no PC (ataque à nave, asteroide esgotado). |
| `clipboard.onShortcut` | Lê a área de transferência só quando você aperta o atalho do addon. |
| `game.windows` | Lista as janelas do jogo, mostra miniaturas e traz para a frente a que você escolher. |
| `shortcuts` | Recebe os atalhos do addon: o app lê a tecla e avisa o addon. Nunca manda tecla. |
| `overlay` | Põe os painéis do addon na janela transparente sobre o jogo. |

## O que nenhum addon faz

- não lê a memória do jogo;
- não injeta código no jogo;
- não manda tecla nem clique ao jogo;
- não recorta nem amplia a tela do cliente;
- não automatiza nenhuma ação dentro do jogo.

O que se lê são os arquivos que o próprio jogo grava para o jogador, o que você copia ao apertar o atalho e as APIs públicas (ESI, zKillboard, EVE-Scout). A CCP não autoriza programas de terceiros; ela tolera os que não dão vantagem injusta. Leia as regras dela sobre ferramentas de terceiros antes de usar. O uso é por sua conta e risco.

## Rodar na sua máquina

Precisa do Node 24.

```sh
npm install
npm run dev      # abre a lista de addons em http://localhost:5180
npm run check    # lint, tipos, testes, manifestos, permissões, cores e build
```

O `npm run dev` liga um host de exemplo (`shared/dev-host.ts`), com dados inventados, para cada página abrir sozinha. Abra a página de fundo de um addon numa aba e o painel ou a interface em outra: elas se falam como fariam pelo host. Num painel, `?preview=1` mostra o exemplo da prévia. Nada do host de exemplo entra no build.

As imagens que aparecem antes de instalar um addon saem daqui: abra a interface do addon no `npm run dev` numa janela de 900 × 560, com `?lang=pt-BR`, `?lang=en` ou `?lang=es`, e salve a captura em WebP como `{addon}.{idioma}.webp` (por exemplo `eve-gates.pt-BR.webp`). Quem hospeda guarda as imagens; no NextParty, em `apps/web/public/eve/preview`.

No build (`npm run build`, em `dist/`), cada addon vira uma pasta com as páginas e o `manifest.json`, e os dados do jogo ficam em `dist/data`. Aberta por um host (num iframe, numa janela aberta por ele ou numa janela de app com a `overlayBridge`), a página fala o protocolo do kit (`shared/host/remote.ts`); aberta sozinha fora do `npm run dev`, avisa que precisa ser aberta pelo programa que abriu o addon. `VITE_HOST_ORIGINS` (origens separadas por vírgula) no build fixa quem pode hospedar as páginas.

O kit e o tema do EVE vêm do Next-Party/overlay, copiados em `vendor/overlay-kit` e presos a um commit (veja o README de lá). Para trocar de commit: `node scripts/update-overlay-kit.ts <clone-local-do-overlay> <commit>`, o mesmo commit que o programa que hospeda usa.

## Como o repositório está organizado

- `addons/<id>/`: um addon por pasta, com `manifest.json`, as páginas (`interface.html`, um `.html` por painel e `background.html`) e o código em `src/`;
- `shared/`: o que mais de um addon usa: o host (`shared/host`), os textos em três idiomas (`shared/i18n`), os componentes (`shared/ui`), as bibliotecas do EVE (`shared/lib`), e os nomes dos tons da interface (`shared/theme`), tirados do tema do overlay;
- `server/`: o serviço dos addons (rotas, gate camps, sistemas próximos e EVE-Scout), num contêiner à parte do NextParty. O resto do que é do EVE no servidor ainda vai sair de lá;
- `scripts/`: as conferências da CI, o `eve-types.ts`, que gera os dados do jogo em `public/data` a partir do SDE público da CCP (`npm run data`), e o `update-overlay-kit.ts`;
- `vendor/overlay-kit/`: o kit dos addons (manifesto, protocolo, o SDK das páginas) e o tema do EVE do Next-Party/overlay.

Cor escrita só no tema do overlay (`vendor/overlay-kit/temas/eve`); `shared/theme/eve.css` só dá nome aos tons a partir dele, e o resto usa as variáveis.

## Addon novo entra por PR

1. Crie `addons/<id>/` com o `manifest.json`, as páginas e o código. Use só `shared/` e o próprio addon: um addon não importa outro.
2. Declare no manifesto só as permissões que o código usa.
3. A CI confere: lint, tipos, testes, o manifesto, que cada função do host usada tem a permissão declarada (`scripts/check-permissions.ts`; permissão declarada sem uso dá aviso), que não há cor fora do tema e que o build passa.
4. A equipe revisa. Depois do merge, o addon aparece sozinho na lista do NextParty.

Achou um problema? Escreva para social@nextpartyapp.com.

## Licença

O nosso código está sob a [licença MIT](LICENSE). Ela não cobre nomes, imagens e dados do EVE Online, que são da CCP hf. EVE Online e o logotipo do EVE são marcas da CCP hf.
