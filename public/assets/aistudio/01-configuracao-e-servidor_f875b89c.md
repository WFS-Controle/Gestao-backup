# Passo 1 de 7: Configuração e servidor

**Objetivo:** Estabilizar a sessão, manter as variáveis no deploy e registrar erros nos logs.

## Regras para a IA (obrigatórias)

1. Faça **somente** as alterações deste arquivo, na ordem em que aparecem.
2. Em cada alteração, encontre o trecho de **Localize** e troque apenas ele pelo trecho de **Substitua por**.
3. **Não reescreva arquivos inteiros** (exceto quando a alteração pedir), não reformate, não renomeie nada e não mude o layout, as cores ou os textos.
4. Preserve as linhas longas como estão. Quando o trecho for parte de uma linha longa, mantenha o restante da linha intacto.
5. Se um trecho não for encontrado exatamente, **pare naquela alteração, não adivinhe**, e informe o número dela.
6. Se a alteração já estiver aplicada, não aplique de novo; apenas informe.

**Arquivos deste passo:** `wrangler.toml`, `.env.example`, `README.md`, `src/worker.js`, `functions/api/rpc/[fn].js`, `src/backend/auth.js`, `src/backend/dateUtils.js`

**Total de alterações:** 8

---

## Alteração 1.1

**Arquivo:** `wrangler.toml`

**Onde:** arquivo inteiro

**Motivo:** `keep_vars` mantém as variáveis do painel a cada deploy; `observability` liga os logs.

**Substitua o conteúdo inteiro do arquivo por:**

```toml
name = "gestao-compras"
main = "src/worker.js"
compatibility_date = "2025-05-01"
# Mantém as variáveis cadastradas no painel do Cloudflare a cada deploy vindo do GitHub
keep_vars = true

[assets]
directory = "./public"
binding = "ASSETS"

# Registra os erros do servidor em Workers > Logs
[observability]
enabled = true
```

---

## Alteração 1.2

**Arquivo:** `.env.example`

**Onde:** lista de variáveis

**Motivo:** Documenta a variável `SESSION_SECRET`.

**Localize:**

```bash
ADMIN_PASSWORD=
```

**Substitua por:**

```bash
ADMIN_PASSWORD=
SESSION_SECRET=
```

---

## Alteração 1.3

**Arquivo:** `README.md`

**Onde:** seção de variáveis de ambiente

**Motivo:** Documenta a exigência de Drive Compartilhado para notas fiscais.

**Localize:**

```markdown
> Lembre-se de compartilhar as planilhas e a pasta do Google Drive com o e-mail da `GOOGLE_SERVICE_ACCOUNT_EMAIL` (permissão de Editor).
```

**Substitua por:**

```markdown
> Lembre-se de compartilhar as planilhas e a pasta do Google Drive com o e-mail da `GOOGLE_SERVICE_ACCOUNT_EMAIL` (permissão de Editor).

> Para anexar Notas Fiscais, a pasta de `DRIVE_NF_FOLDER_ID` precisa estar em um **Drive Compartilhado**: Service Accounts não têm cota de armazenamento no "Meu Drive".
```

---

## Alteração 1.4

**Arquivo:** `src/worker.js`

**Onde:** `catch` das chamadas RPC

**Motivo:** Registra o erro nos logs do Cloudflare.

**Localize:**

```js
      } catch (err) {
        return Response.json({ error: err.message || 'Erro interno.' }, { status: 500 });
```

**Substitua por:**

```js
      } catch (err) {
        console.error('RPC', pathname, err.stack || err.message);
        return Response.json({ error: err.message || 'Erro interno.' }, { status: 500 });
```

---

## Alteração 1.5

**Arquivo:** `functions/api/rpc/[fn].js`

**Onde:** `catch` de `onRequestPost`

**Motivo:** Registra o erro nos logs do Cloudflare.

**Localize:**

```js
  } catch (err) {
    return Response.json({ error: err.message || 'Erro interno.' }, { status: 500 });
```

**Substitua por:**

```js
  } catch (err) {
    console.error('RPC', context.params.fn, err.stack || err.message);
    return Response.json({ error: err.message || 'Erro interno.' }, { status: 500 });
```

---

## Alteração 1.6

**Arquivo:** `src/backend/auth.js`

**Onde:** `getSessionSecret`

**Motivo:** Sem `SESSION_SECRET`, cada instância do Worker criava um segredo diferente e a sessão caía no meio do uso.

**Localize:**

```js
    return String(env.SESSION_SECRET);
  }
```

**Substitua por:**

```js
    return String(env.SESSION_SECRET);
  }
  // Sem SESSION_SECRET, um segredo aleatório mudaria a cada instância do Worker e derrubaria
  // as sessões. A chave da Service Account é secreta e igual em todas as instâncias.
  if (env && env.GOOGLE_PRIVATE_KEY) {
    return `wfs-session-v1|${String(env.GOOGLE_PRIVATE_KEY).trim()}`;
  }
```

---

## Alteração 1.7

**Arquivo:** `src/backend/dateUtils.js`

**Onde:** topo do arquivo, logo após `const TZ`

**Motivo:** Cria o formatador de data uma única vez, para gastar menos CPU no Cloudflare.

**Localize:**

```js
const TZ = 'America/Sao_Paulo';
```

**Substitua por:**

```js
const TZ = 'America/Sao_Paulo';

// Criar o formatador é caro; ele é reutilizado em todas as linhas das planilhas.
const FORMATADOR = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
});
```

---

## Alteração 1.8

**Arquivo:** `src/backend/dateUtils.js`

**Onde:** função `getSaoPauloParts`

**Motivo:** Usa o formatador criado acima.

**Localize:**

```js
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const map = {};
  for (const part of fmt.formatToParts(d)) {
```

**Substitua por:**

```js
  const map = {};
  for (const part of FORMATADOR.formatToParts(d)) {
```

---

## Conferência final deste passo

- [ ] `npm run build` termina sem erros.
- [ ] `wrangler.toml` contém `keep_vars = true` antes de `[assets]`.

Ao terminar, responda com uma lista das alterações 1.1 a 1.8, marcando cada uma como **aplicada**, **já existia** ou **não encontrada**. Não faça nada além disso e aguarde o próximo passo.
