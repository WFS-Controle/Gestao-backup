# Passo 4 de 7: Front: comunicação com o servidor e login

**Objetivo:** Corrigir a causa do carregamento infinito e tratar o login.

## Regras para a IA (obrigatórias)

1. Faça **somente** as alterações deste arquivo, na ordem em que aparecem.
2. Em cada alteração, encontre o trecho de **Localize** e troque apenas ele pelo trecho de **Substitua por**.
3. **Não reescreva arquivos inteiros** (exceto quando a alteração pedir), não reformate, não renomeie nada e não mude o layout, as cores ou os textos.
4. Preserve as linhas longas como estão. Quando o trecho for parte de uma linha longa, mantenha o restante da linha intacto.
5. Se um trecho não for encontrado exatamente, **pare naquela alteração, não adivinhe**, e informe o número dela.
6. Se a alteração já estiver aplicada, não aplique de novo; apenas informe.

**Arquivos deste passo:** `public/index.html`

**Total de alterações:** 6

---

## Alteração 4.1

**Arquivo:** `public/index.html`

**Onde:** primeiro `<script>` próprio do arquivo, o bloco `(function () { ... })();` que contém `createRunner`

**Motivo:** **Correção principal.** Antes, qualquer erro ia só para o console e a tela ficava carregando. Troque o bloco inteiro.

**Localize:**

```js
    (function () {
      function createRunner(successHandler, failureHandler) {
        return new Proxy({}, {
          get(_target, prop) {
            if (prop === 'withSuccessHandler') {
              return function (fn) { return createRunner(fn, failureHandler); };
            }
            if (prop === 'withFailureHandler') {
              return function (fn) { return createRunner(successHandler, fn); };
            }
            if (prop === 'withUserObject') {
              return function () { return createRunner(successHandler, failureHandler); };
            }
            return function (...args) {
              const headers = { 'Content-Type': 'application/json' };
              if (AUTH_TOKEN) {
                headers['Authorization'] = 'Bearer ' + AUTH_TOKEN;
              }
              fetch('/api/rpc/' + encodeURIComponent(String(prop)), {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({ args })
              })
                .then(async (res) => {
                  const data = await res.json();
                  if (res.status === 401 && AUTH_TOKEN) {
                    AUTH_TOKEN = null;
                    fazerLogout();
                    throw new Error(data.error || 'Sessão expirada.');
                  }
                  if (!res.ok) throw new Error(data.error || 'Erro no servidor');
                  if (typeof successHandler === 'function') successHandler(data.result);
                })
                .catch((err) => {
                  if (typeof failureHandler === 'function') failureHandler(err);
                  else console.error('RPC error:', prop, err);
                });
            };
          }
        });
      }
      window.google = window.google || {};
      window.google.script = window.google.script || {};
      Object.defineProperty(window.google.script, 'run', {
        get() { return createRunner(null, null); }
      });
    })();
```

**Substitua por:**

```js
    (function () {
      const TEMPO_LIMITE_MS = 45000;
      const TEMPO_LIMITE_UPLOAD_MS = 120000;

      function mensagemRespostaInvalida(status, corpo) {
        if (/error code:?\s*1102|exceeded (cpu|resource)/i.test(corpo)) return 'O servidor excedeu o limite de processamento do Cloudflare (erro 1102).';
        if (status === 404) return 'API não encontrada (HTTP 404). Verifique se o deploy no Cloudflare incluiu o back-end.';
        return 'Resposta inválida do servidor (HTTP ' + status + ').';
      }

      async function chamarServidor(fn, args, token) {
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = 'Bearer ' + token;
        const controle = new AbortController();
        const limite = fn === 'salvarArquivoNF' ? TEMPO_LIMITE_UPLOAD_MS : TEMPO_LIMITE_MS;
        const timer = setTimeout(() => controle.abort(), limite);
        let res, corpo;
        try {
          res = await fetch('/api/rpc/' + encodeURIComponent(fn), {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ args }),
            signal: controle.signal
          });
          corpo = await res.text();
        } catch (e) {
          throw new Error(e.name === 'AbortError'
            ? 'O servidor demorou demais para responder. Atualize a tela e confira se a ação foi concluída antes de repetir.'
            : 'Falha de conexão com o servidor. Verifique sua internet e tente novamente.');
        } finally {
          clearTimeout(timer);
        }
        let data;
        try { data = JSON.parse(corpo); } catch { throw new Error(mensagemRespostaInvalida(res.status, corpo)); }
        if (res.status === 401 && token) {
          const erro = new Error('Sua sessão expirou. Faça login novamente.');
          erro.sessaoExpirada = true;
          throw erro;
        }
        if (!res.ok) throw new Error(data.error || 'Erro no servidor (HTTP ' + res.status + ').');
        return data.result;
      }

      function createRunner(successHandler, failureHandler) {
        return new Proxy({}, {
          get(_target, prop) {
            if (prop === 'withSuccessHandler') {
              return function (fn) { return createRunner(fn, failureHandler); };
            }
            if (prop === 'withFailureHandler') {
              return function (fn) { return createRunner(successHandler, fn); };
            }
            if (prop === 'withUserObject') {
              return function () { return createRunner(successHandler, failureHandler); };
            }
            return function (...args) {
              const token = AUTH_TOKEN;
              // Respostas de uma sessão já encerrada são descartadas
              const sessaoMudou = () => token && token !== AUTH_TOKEN;
              chamarServidor(String(prop), args, token)
                .then((result) => {
                  if (sessaoMudou()) return;
                  if (typeof successHandler === 'function') successHandler(result);
                })
                .catch((err) => {
                  console.error('RPC error:', prop, err);
                  if (sessaoMudou()) return;
                  if (err.sessaoExpirada) return encerrarSessaoExpirada(err.message);
                  if (typeof failureHandler === 'function') failureHandler(err);
                  else mostrarErro(err);
                });
            };
          }
        });
      }
      window.google = window.google || {};
      window.google.script = window.google.script || {};
      Object.defineProperty(window.google.script, 'run', {
        get() { return createRunner(null, null); }
      });
    })();
```

---

## Alteração 4.2

**Arquivo:** `public/index.html`

**Onde:** segundo `<script>`, antes do comentário do relógio

**Motivo:** Funções auxiliares de erro e duas variáveis que controlam o pedido aberto.

**Localize:**

```js
    // FUNÇÃO DO RELÓGIO ATUALIZADA (ESTILO ELEGANTE)
```

**Substitua por:**

```js
    let PEDIDO_ABERTO_ID = null; let ITENS_CARREGADOS_ID = null;

    // TRATAMENTO DE FALHAS: nenhuma chamada pode deixar a tela carregando para sempre
    function textoErro(e) { return String((e && (e.message || e.erro || e.msg)) || 'Não foi possível concluir a operação.'); }
    function mostrarErro(e) { Swal.fire({ title: 'Erro', text: textoErro(e), icon: 'error' }); }
    function ignorarFalha(e) { console.warn('Falha em segundo plano:', textoErro(e)); }
    function htmlErroCarga(e) { return `<div class="erro-carga" style="color: var(--danger); text-align: center; padding: 15px; font-weight: 600;">${escHtml(textoErro(e))}</div>`; }
    // Trata erro de rede/servidor e também a resposta { sucesso: false }
    function servidor(aoSucesso, aoFalhar = mostrarErro) {
      return google.script.run
        .withFailureHandler(aoFalhar)
        .withSuccessHandler(res => { if (res && res.sucesso === false) aoFalhar(res); else aoSucesso(res); });
    }
    function encerrarSessaoExpirada(mensagem) {
      Swal.close();
      document.querySelectorAll('.modal-overlay').forEach(m => m.style.display = 'none');
      document.getElementById('overlay-notificacoes').style.display = 'none';
      document.getElementById('drawer-notificacoes').classList.remove('open');
      let btn = document.getElementById('btn-save-pedido'); btn.innerHTML = `<span class="material-icons" style="font-size: 18px;">send</span> FINALIZAR E ENVIAR`; btn.disabled = false;
      fazerLogout();
      document.getElementById('msg-login').innerText = mensagem;
    }

    // FUNÇÃO DO RELÓGIO ATUALIZADA (ESTILO ELEGANTE)
```

---

## Alteração 4.3

**Arquivo:** `public/index.html`

**Onde:** `window.onload`, chamada `getAuthStatus`

**Motivo:** Mostra falha de conexão e avisa quando está em modo demonstração.

**Localize:**

```js
      atualizarMesReferencia();
      google.script.run.withSuccessHandler(st => {
        if (st && typeof st.adminConfigured === 'boolean') {
```

**Substitua por:**

```js
      atualizarMesReferencia();
      const falhaInicial = e => { document.getElementById('msg-login').innerText = 'Falha ao conectar: ' + textoErro(e); };
      google.script.run.withFailureHandler(falhaInicial).withSuccessHandler(st => {
        if (st && st.storageMode === 'in-memory') document.getElementById('msg-login').innerText = 'Atenção: Google Sheets não configurado. Modo demonstração, nada será salvo.';
        if (st && typeof st.adminConfigured === 'boolean') {
```

---

## Alteração 4.4

**Arquivo:** `public/index.html`

**Onde:** `window.onload`, chamada `getListaSetores`

**Motivo:** Trata falha na carga dos setores.

**Localize:**

```js
      google.script.run.withSuccessHandler(lista => {
        ALL_SETORES = lista;
```

**Substitua por:**

```js
      google.script.run.withFailureHandler(falhaInicial).withSuccessHandler(lista => {
        ALL_SETORES = lista;
```

---

## Alteração 4.5

**Arquivo:** `public/index.html`

**Onde:** `fazerLogin`, chamada `configurarAdminInicial`

**Motivo:** Libera o botão se der erro.

**Localize:**

```js
        google.script.run.withSuccessHandler(res => {
          btn.disabled = false;
          if (res.sucesso) {
```

**Substitua por:**

```js
        const falhaSetup = e => { btn.disabled = false; btn.innerText = "DEFINIR SENHA E ENTRAR"; msg.innerText = textoErro(e); };
        google.script.run.withFailureHandler(falhaSetup).withSuccessHandler(res => {
          btn.disabled = false;
          if (res.sucesso) {
```

---

## Alteração 4.6

**Arquivo:** `public/index.html`

**Onde:** `fazerLogin`, chamada `tentarLogin`

**Motivo:** Libera o botão se der erro.

**Localize:**

```js
      google.script.run.withSuccessHandler(res => {
        btn.innerText = "ENTRAR NO SISTEMA"; btn.disabled = false;
```

**Substitua por:**

```js
      const falhaLogin = e => { btn.innerText = "ENTRAR NO SISTEMA"; btn.disabled = false; msg.innerText = textoErro(e); };
      google.script.run.withFailureHandler(falhaLogin).withSuccessHandler(res => {
        btn.innerText = "ENTRAR NO SISTEMA"; btn.disabled = false;
```

---

## Conferência final deste passo

- [ ] Não há erro de sintaxe no JavaScript.
- [ ] Existe uma única definição de `function servidor(`.
- [ ] O texto `const data = await res.json();` não existe mais.
- [ ] O login de setor e o de administrador funcionam.

Ao terminar, responda com uma lista das alterações 4.1 a 4.6, marcando cada uma como **aplicada**, **já existia** ou **não encontrada**. Não faça nada além disso e aguarde o próximo passo.
