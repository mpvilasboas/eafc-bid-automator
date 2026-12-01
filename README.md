# FC 27 Auto Bidder

Extensão para Google Chrome (**Manifest V3**) desenvolvida para automatizar lances em massa (*mass bidding*) no Web App do **EA Sports FC 27 Ultimate Team**, com delays humanizados, controle de lance máximo e pausa automática por `MutationObserver` ao detectar modais de erro, limite de requisições ou Captcha.

## Estrutura do Projeto

```text
├── extension/              # Código-fonte da extensão Chrome (Manifest V3)
│   ├── icons/              # Ícones PNG (16x16, 48x48, 128x128)
│   ├── manifest.json       # Configuração Manifest V3 e permissões
│   ├── popup.html          # Interface do popup
│   ├── popup.css           # Tema escuro do popup
│   ├── popup.js            # Lógica de configuração e status em tempo real
│   └── content.js          # Motor de automação no DOM + MutationObserver
├── scripts/
│   ├── build.js            # Empacota extension/ em fc27-autobidder.zip
│   └── generate-icons.js   # Gera os ícones placeholder em PNG
├── web/                    # Landing page estática de download e instruções
│   ├── index.html
│   ├── styles.css
│   └── fc27-autobidder.zip # Cópia pronta para download na landing page
├── fc27-autobidder.zip     # Pacote pronto para Chrome Web Store / distribuição
├── package.json
└── README.md
```

---

## 1. Como testar localmente em `chrome://extensions`

1. Clone ou baixe este repositório.
2. Abra o Google Chrome e acesse `chrome://extensions`.
3. Ative a chave **Modo do desenvolvedor** (*Developer mode*) no canto superior direito.
4. Clique em **Carregar sem compactação** (*Load unpacked*).
5. Selecione a pasta `extension/` deste projeto.
6. Acesse o Web App do EA FC 27 (`https://www.ea.com/.../ea-sports-fc/ultimate-team/web-app/`), abra o Mercado de Transferências, faça sua busca de cartas e clique no ícone do **FC 27 Auto Bidder** na barra do Chrome para configurar e iniciar.

> Sempre que alterar qualquer arquivo dentro de `extension/`, clique no ícone de **Recarregar** (seta circular) no card da extensão em `chrome://extensions` e recarregue a aba do Web App.

---

## 2. Como atualizar os seletores CSS usando o DevTools (F12)

Caso a EA Sports atualize o layout ou renomeie classes CSS no Web App, todos os seletores ficam centralizados no objeto `SELECTORS` no topo do arquivo `extension/content.js`:

1. Abra o Web App do EA FC 27 no Chrome e pressione **F12** (ou clique com o botão direito > **Inspecionar**).
2. Clique no ícone de **Selecionar elemento** (`Ctrl + Shift + C`) no canto superior esquerdo do DevTools.
3. Clique no elemento desejado na tela (por exemplo: uma carta da lista, o campo de valor do lance, o botão **Dar Lance** ou o botão **Próxima Página**).
4. Observe a classe CSS ou estrutura no painel **Elements** (ex.: `.listFUTItem`, `.bidButton`, `.ut-number-input-control`).
5. Atualize o campo correspondente dentro de `SELECTORS` em `extension/content.js`:
   - `cardItem`: seletor de cada carta na lista de resultados.
   - `highestBidIndicator`: classe aplicada quando você já possui o maior lance.
   - `bidInput`: input numérico onde o valor do lance aparece antes da confirmação.
   - `bidButton`: botão de confirmar o lance.
   - `nextPageButton`: botão de avançar página na paginação.
   - `errorModal` / `captchaModal`: seletores de modais de erro, rate limit ou Captcha.
6. Teste no console do DevTools com `document.querySelectorAll("SEU_SELETOR")` para confirmar que o seletor encontra os elementos corretos.

---

## 3. Como gerar o `.zip`, subir no GitHub e publicar a página `/web` online

### Gerar o pacote de distribuição (`.zip`)

Execute na raiz do projeto:

```bash
npm run build
```

Isso gera `fc27-autobidder.zip` na raiz (pronto para upload na Chrome Web Store) e atualiza `web/fc27-autobidder.zip` para a landing page.

### Subir o projeto no GitHub

1. Crie um repositório novo no GitHub (ex.: `fc27-autobidder`).
2. Na raiz do projeto, execute:

```bash
git init
git add .
git commit -m "feat: initial FC 27 Auto Bidder extension and landing page"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/fc27-autobidder.git
git push -u origin main
```

### Publicar a landing page (`/web`) online

#### Opção A: Vercel (Recomendado)
1. Acesse [vercel.com](https://vercel.com) e importe o repositório do GitHub.
2. Em **Root Directory**, selecione `web`.
3. Deixe **Build Command** vazio e **Output Directory** como `.` (ou padrão).
4. Clique em **Deploy**.

#### Opção B: Netlify
1. Acesse [app.netlify.com](https://app.netlify.com) e conecte o repositório.
2. Em **Base directory**, informe `web`.
3. Em **Publish directory**, informe `web`.
4. Clique em **Deploy site**.

#### Opção C: GitHub Pages
1. No repositório do GitHub, vá em **Settings > Pages**.
2. Em **Build and deployment**, escolha **GitHub Actions** (ou publique a pasta `/web` via workflow estático).
