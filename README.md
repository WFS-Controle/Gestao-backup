# WFS Compras

Plataforma web para orquestrar requisições de materiais, fluxo de aprovações, rastreamento de entregas TOTVS, central de Notas Fiscais, chat interno e indicadores BI.

## Arquitetura (GitHub + Cloudflare Workers + Google Sheets)

- **Front-end (`public/index.html`)**: Interface preservada integralmente (mesma paleta, tipografia, modais, gráficos Chart.js e fluxos de usuário), servida via Cloudflare Workers Static Assets (`public/`) ou Express local.
- **Back-end unificado (`src/worker.js` + `src/backend/`)**: Compatível com **Cloudflare Workers** (`npx wrangler deploy`) e **Node.js/Express** (`server.js`) sem dependências externas pesadas.
- **Banco de Dados (`Google Sheets API v4` + `Google Drive API v3`)**: Conecta-se diretamente às abas `DB_PEDIDOS`, `DB_ITENS`, `DB_NOTIFICACOES`, `DB_CONFIG`, `CATALOGO` e `TODO PROCESSO` via Service Account. Quando as credenciais do Google ainda não estão configuradas, opera automaticamente com armazenamento em memória para testes.

## Variáveis de Ambiente / Cloudflare Secrets

Configure no painel do Cloudflare (**Settings > Variables and Secrets**) ou no ambiente local:

- `GOOGLE_SERVICE_ACCOUNT_EMAIL`: E-mail da Service Account do Google Cloud.
- `GOOGLE_PRIVATE_KEY`: Chave privada PEM da Service Account (`-----BEGIN PRIVATE KEY-----...`).
- `ID_PLANILHA_PRINCIPAL`: ID da planilha com `DB_PEDIDOS`, `DB_ITENS`, `DB_NOTIFICACOES` e `DB_CONFIG`.
- `ID_CATALOGO`: ID da planilha que contém a aba `CATALOGO` (se diferente da principal).
- `ID_CADIM_TOTVS`: ID da planilha externa que contém a aba `TODO PROCESSO`.
- `DRIVE_NF_FOLDER_ID`: *(Opcional)* ID da pasta no Google Drive para Notas Fiscais.
- `ADMIN_PASSWORD`: Senha do perfil `ADMINISTRADOR` (se omitida, o primeiro acesso exibe o formulário para definir a senha inicial).
- `SESSION_SECRET`: Chave secreta para assinatura dos tokens de sessão.
- `SETORES_JSON`: Array JSON com os nomes dos setores (ex.: `["ALMOXARIFADO","MANUTENCAO"]`).

> Lembre-se de compartilhar as planilhas e a pasta do Google Drive com o e-mail da `GOOGLE_SERVICE_ACCOUNT_EMAIL` (permissão de Editor).

> Para anexar Notas Fiscais, a pasta de `DRIVE_NF_FOLDER_ID` precisa estar em um **Drive Compartilhado**: Service Accounts não têm cota de armazenamento no "Meu Drive".

## Deploy no Cloudflare via GitHub

1. Envie este repositório para o GitHub.
2. No painel do Cloudflare (**Workers & Pages > Create > Import a repository**), conecte o repositório.
3. O deploy padrão (`npx wrangler deploy`) usará automaticamente o `wrangler.toml` (`main = "src/worker.js"` e `assets.directory = "./public"`).
4. Adicione as variáveis/secrets acima nas configurações do Worker.

## Execução Local (Node.js)

```bash
npm install
npm run dev
```

O servidor inicia na porta `3000`.
