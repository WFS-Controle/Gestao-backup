# Passo 2 de 7: Conexão com Google Sheets e Drive

**Objetivo:** Fazer os erros do Google aparecerem com clareza, sem esperas sem fim.

## Regras para a IA (obrigatórias)

1. Faça **somente** as alterações deste arquivo, na ordem em que aparecem.
2. Em cada alteração, encontre o trecho de **Localize** e troque apenas ele pelo trecho de **Substitua por**.
3. **Não reescreva arquivos inteiros** (exceto quando a alteração pedir), não reformate, não renomeie nada e não mude o layout, as cores ou os textos.
4. Preserve as linhas longas como estão. Quando o trecho for parte de uma linha longa, mantenha o restante da linha intacto.
5. Se um trecho não for encontrado exatamente, **pare naquela alteração, não adivinhe**, e informe o número dela.
6. Se a alteração já estiver aplicada, não aplique de novo; apenas informe.

**Arquivos deste passo:** `src/backend/googleSheetsStore.js`

**Total de alterações:** 12

---

## Alteração 2.1

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** topo do arquivo, após `const sheetMetaCache`

**Motivo:** Novas funções: limpar valores colados com aspas, aceitar URL no lugar do ID e traduzir erros do Google.

**Localize:**

```js
const sheetMetaCache = new Map();
```

**Substitua por:**

```js
const sheetMetaCache = new Map();

const GOOGLE_TIMEOUT_MS = 20000;
const ESPERAS_REPETICAO_MS = [700, 2000];

// Remove espaços e aspas que costumam vir junto ao copiar valores para o Cloudflare
function limparValor(v) {
  return String(v || '').trim().replace(/^["']+|["',]+$/g, '').trim();
}

// Aceita tanto o ID quanto a URL completa da planilha/pasta
function extrairId(v) {
  const s = limparValor(v);
  const m = s.match(/\/(?:d|folders)\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : s;
}

function descreverErroGoogle(status, corpo) {
  let detalhe = String(corpo || '');
  try {
    detalhe = JSON.parse(detalhe).error.message || detalhe;
  } catch {
    // Mantém o texto original
  }
  detalhe = detalhe.slice(0, 300);
  if (status === 429) return 'Limite de consultas do Google atingido. Aguarde 1 minuto e tente novamente.';
  if (/storage ?quota/i.test(detalhe)) {
    return 'O Google Drive recusou o arquivo: a Service Account não tem cota de armazenamento. Use uma pasta em um Drive Compartilhado e informe o ID em DRIVE_NF_FOLDER_ID.';
  }
  if (status === 403 && /has not been used|is disabled/i.test(detalhe)) {
    return 'A API do Google Sheets ou do Google Drive não está ativada no projeto do Google Cloud.';
  }
  if (status === 403) return 'Sem permissão no Google (403). Compartilhe as planilhas e a pasta com o e-mail da Service Account como Editor.';
  if (status === 404) return 'Planilha ou pasta não encontrada no Google (404). Confira os IDs configurados no Cloudflare.';
  return `Erro do Google (${status}): ${detalhe}`;
}
```

---

## Alteração 2.2

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `pemToArrayBuffer`

**Motivo:** Tolera chave privada colada com aspas ou com quebras de linha escritas como texto.

**Localize:**

```js
  const clean = String(pem)
    .replace(/\\n/g, '\n')
```

**Substitua por:**

```js
  const clean = limparValor(pem)
    .replace(/\\r|\\n/g, '\n')
```

---

## Alteração 2.3

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `pemToArrayBuffer`

**Motivo:** Mostra mensagem clara quando a chave é inválida.

**Localize:**

```js
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
```

**Substitua por:**

```js
  let binary;
  try {
    binary = atob(clean);
  } catch {
    throw new Error('GOOGLE_PRIVATE_KEY inválida. Cole o campo private_key completo do arquivo JSON da Service Account.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
```

---

## Alteração 2.4

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** início de `createGoogleSheetsStore`

**Motivo:** Aceita ID ou URL completa nas variáveis.

**Localize:**

```js
  const mainSheetId = String(env.ID_PLANILHA_PRINCIPAL).trim();
  const catalogSheetId = String(env.ID_CATALOGO || env.ID_PLANILHA_PRINCIPAL).trim();
  const totvsSheetId = String(env.ID_CADIM_TOTVS || '').trim();
  const serviceEmail = String(env.GOOGLE_SERVICE_ACCOUNT_EMAIL).trim();
```

**Substitua por:**

```js
  const mainSheetId = extrairId(env.ID_PLANILHA_PRINCIPAL);
  const catalogSheetId = extrairId(env.ID_CATALOGO || env.ID_PLANILHA_PRINCIPAL);
  const totvsSheetId = extrairId(env.ID_CADIM_TOTVS);
  const serviceEmail = limparValor(env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
```

---

## Alteração 2.5

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `getAccessToken`

**Motivo:** Adiciona tempo limite e mensagem clara quando as credenciais são recusadas.

**Localize:**

```js
      })
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Google OAuth error (${res.status}): ${text}`);
    }
```

**Substitua por:**

```js
      }),
      signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS)
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(`Google OAuth error (${res.status}): ${text}`);
      throw new Error('O Google recusou as credenciais. Confira GOOGLE_SERVICE_ACCOUNT_EMAIL e GOOGLE_PRIVATE_KEY.');
    }
```

---

## Alteração 2.6

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `googleFetch`

**Motivo:** Adiciona tempo limite, repetição segura em caso de limite do Google (429) e mensagens claras.

**Localize:**

```js
  async function googleFetch(url, options = {}) {
    const token = await getAccessToken();
    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${token}`);
    const res = await fetch(url, { ...options, headers });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Google API error (${res.status}): ${errText}`);
    }
    return res.json();
  }
```

**Substitua por:**

```js
  async function googleFetch(url, options = {}) {
    const method = options.method || 'GET';
    for (let tentativa = 0; ; tentativa++) {
      const token = await getAccessToken();
      const headers = new Headers(options.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      let res;
      try {
        res = await fetch(url, { ...options, headers, signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS) });
      } catch (e) {
        if (e.name === 'TimeoutError') throw new Error('O Google não respondeu a tempo. Tente novamente.');
        throw e;
      }
      if (res.ok) return res.json();
      // 429: o Google recusou sem processar (seguro repetir). Erros 5xx só são repetidos em leituras,
      // para não duplicar linhas gravadas.
      const podeRepetir = res.status === 429 || (method === 'GET' && res.status >= 500);
      if (podeRepetir && tentativa < ESPERAS_REPETICAO_MS.length) {
        await new Promise((r) => setTimeout(r, ESPERAS_REPETICAO_MS[tentativa]));
        continue;
      }
      const errText = await res.text();
      console.error(`Google API ${method} ${res.status}: ${errText}`);
      throw new Error(descreverErroGoogle(res.status, errText));
    }
  }
```

---

## Alteração 2.7

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `ensureSheet`

**Motivo:** Evita erro quando duas requisições tentam criar a mesma aba.

**Localize:**

```js
    const created = await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [{ addSheet: { properties: { title } } }]
        })
      }
    );
    const newId = created.replies?.[0]?.addSheet?.properties?.sheetId;
```

**Substitua por:**

```js
    let created;
    try {
      created = await googleFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requests: [{ addSheet: { properties: { title } } }]
          })
        }
      );
    } catch (e) {
      // Outra requisição pode ter criado a aba ao mesmo tempo
      map = await getSheetMap(spreadsheetId, true);
      if (map[title] !== undefined) return map[title];
      throw e;
    }
    const newId = created.replies?.[0]?.addSheet?.properties?.sheetId;
```

---

## Alteração 2.8

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `getTotvsProcessRows`

**Motivo:** Nome de aba com espaço entre aspas simples.

**Localize:**

```js
    return readRange(totvsSheetId, 'TODO PROCESSO!A1:AA');
```

**Substitua por:**

```js
    return readRange(totvsSheetId, "'TODO PROCESSO'!A1:AA");
```

---

## Alteração 2.9

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `getOrCreateDriveFolderId`

**Motivo:** Aceita ID ou URL da pasta.

**Localize:**

```js
    if (env.DRIVE_NF_FOLDER_ID) return String(env.DRIVE_NF_FOLDER_ID).trim();
```

**Substitua por:**

```js
    if (env.DRIVE_NF_FOLDER_ID) return extrairId(env.DRIVE_NF_FOLDER_ID);
```

---

## Alteração 2.10

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `getOrCreateDriveFolderId`

**Motivo:** Permite localizar pastas em Drive Compartilhado.

**Localize:**

```js
    const search = await googleFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`);
```

**Substitua por:**

```js
    const search = await googleFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`);
```

---

## Alteração 2.11

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `uploadNfFile`, URL do upload

**Motivo:** Permite enviar arquivos para Drive Compartilhado.

**Localize:**

```js
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
```

**Substitua por:**

```js
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink&supportsAllDrives=true',
```

---

## Alteração 2.12

**Arquivo:** `src/backend/googleSheetsStore.js`

**Onde:** função `uploadNfFile`, tratamento da resposta

**Motivo:** Adiciona tempo limite e mensagem clara no erro de upload.

**Localize:**

```js
        body: bodyBytes
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Google Drive upload error (${res.status}): ${txt}`);
    }
```

**Substitua por:**

```js
        body: bodyBytes,
        signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS * 3)
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      console.error(`Google Drive upload ${res.status}: ${txt}`);
      throw new Error(descreverErroGoogle(res.status, txt));
    }
```

---

## Conferência final deste passo

- [ ] `npm run build` termina sem erros.
- [ ] O texto `Google API error (` não existe mais no arquivo.

Ao terminar, responda com uma lista das alterações 2.1 a 2.12, marcando cada uma como **aplicada**, **já existia** ou **não encontrada**. Não faça nada além disso e aguarde o próximo passo.
