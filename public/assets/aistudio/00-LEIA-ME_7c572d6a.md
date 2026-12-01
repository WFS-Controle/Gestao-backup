# Correção do carregamento infinito: guia para o AI Studio

São 7 passos, com 63 alterações. Cada passo é um arquivo.

## Antes de começar

- Use estes passos somente se o projeto ainda é o **original migrado** (`Gestao-compras-main`). Se você já substituiu os arquivos pelos do zip corrigido, **não precisa** destes passos.
- Faça uma **cópia de segurança**: baixe o ZIP do repositório no GitHub ou crie um branch.
- Nunca cole a chave `GOOGLE_PRIVATE_KEY` ou senhas no chat do AI Studio nem no GitHub.

## Como usar

1. Envie ao AI Studio a **mensagem inicial** abaixo.
2. Envie **um passo por vez**, na ordem, anexando o arquivo ou colando o conteúdo.
3. Confira a resposta. Todas as alterações devem aparecer como **aplicada** ou **já existia**.
4. Se alguma aparecer como **não encontrada**, pare e não siga para o próximo passo. Guarde o número da alteração e a resposta da IA.
5. Depois do Passo 7, publique no GitHub e aguarde o deploy do Cloudflare.

## Mensagem inicial (copie e cole)

```text
Vou te enviar instruções de correção em 7 passos, um arquivo por vez.
Regras para todos os passos:
- Faça somente as alterações descritas, na ordem.
- Edite apenas os trechos indicados. Não reescreva arquivos inteiros (exceto quando a instrução pedir), não reformate, não refatore e não mude layout, cores ou textos.
- O arquivo public/index.html é grande e tem linhas muito longas: nunca o regenere nem resuma partes dele.
- Se um trecho de "Localize" não existir exatamente, não adivinhe: informe o número da alteração.
- Ao final de cada passo, liste cada alteração como aplicada, já existia ou não encontrada, e aguarde o próximo passo.
Responda apenas "Pronto" e aguarde o Passo 1.
```

## Os passos

| Passo | Arquivo | Alterações | O que resolve |
|---|---|---|---|
| 1 | `01-configuracao-e-servidor.md` | 8 | Sessão estável, variáveis mantidas no deploy, logs |
| 2 | `02-google-sheets.md` | 12 | Erros do Google claros, tempo limite, Drive Compartilhado |
| 3 | `03-regras-do-backend.md` | 6 | Proteção dos itens e busca em lote |
| 4 | `04-front-comunicacao-e-login.md` | 6 | **Causa principal do carregamento infinito** e login |
| 5 | `05-front-painel-bi-notificacoes.md` | 12 | Painel, BI, notificações e prazo |
| 6 | `06-front-pedidos.md` | 12 | Pedidos e correção da troca de itens |
| 7 | `07-front-exportacao-e-notas.md` | 7 | Exportação TOTVS e notas fiscais |

Aplique todos, na ordem. O Passo 7 depende do Passo 3, e os passos 5 e 6 dependem do Passo 4.

## Depois dos 7 passos: Cloudflare (faça manualmente)

Confira em **Settings > Variables and Secrets**:

| Variável | Observação |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | E-mail da conta de serviço |
| `GOOGLE_PRIVATE_KEY` | Cadastre como segredo (Secret) |
| `ID_PLANILHA_PRINCIPAL` | Planilha com as abas `DB_PEDIDOS` e `DB_ITENS` |
| `ID_CATALOGO` | Só se a aba `CATALOGO` estiver em outra planilha |
| `ID_CADIM_TOTVS` | Planilha com a aba `TODO PROCESSO`. No Apps Script o ID era fixo no `Code.gs` (linha 214) |
| `ADMIN_PASSWORD` | Senha do administrador (cadastre como segredo) |
| `SESSION_SECRET` | Texto longo e aleatório (cadastre como segredo) |
| `DRIVE_NF_FOLDER_ID` | Pasta em um Drive Compartilhado, para anexar notas fiscais |
| `SETORES_JSON` | Só se os setores forem diferentes da lista padrão do código |

Compartilhe as planilhas e a pasta com o e-mail da conta de serviço, como Editor.

## Testes finais no sistema

- [ ] Login de setor e de administrador
- [ ] Painel carrega os pedidos
- [ ] Criar, editar e cancelar um pedido de teste
- [ ] Abrir um pedido, aprovar e reprovar (use pedidos de teste)
- [ ] Rastreio TOTVS de um pedido aprovado
- [ ] Anexar e abrir uma nota fiscal
- [ ] Exportação TOTVS
- [ ] BI, notificações e configuração de prazo

Se aparecer uma mensagem de erro, anote o texto ou tire um print. Ela indica o que falta ajustar.

## Atenção aos pedidos já aprovados

Na versão antiga, se os itens não carregassem e o administrador aprovasse, o sistema podia gravar os itens do pedido aberto antes. Revise na aba `DB_ITENS` os pedidos aprovados em que a lista ficou travada em "Buscando itens...".
