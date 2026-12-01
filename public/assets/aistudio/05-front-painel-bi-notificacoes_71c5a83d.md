# Passo 5 de 7: Front: painel, BI, notificações e configuração

**Objetivo:** Nenhuma dessas telas pode ficar carregando quando houver erro.

## Regras para a IA (obrigatórias)

1. Faça **somente** as alterações deste arquivo, na ordem em que aparecem.
2. Em cada alteração, encontre o trecho de **Localize** e troque apenas ele pelo trecho de **Substitua por**.
3. **Não reescreva arquivos inteiros** (exceto quando a alteração pedir), não reformate, não renomeie nada e não mude o layout, as cores ou os textos.
4. Preserve as linhas longas como estão. Quando o trecho for parte de uma linha longa, mantenha o restante da linha intacto.
5. Se um trecho não for encontrado exatamente, **pare naquela alteração, não adivinhe**, e informe o número dela.
6. Se a alteração já estiver aplicada, não aplique de novo; apenas informe.

**Arquivos deste passo:** `public/index.html`

**Total de alterações:** 12

---

## Alteração 5.1

**Arquivo:** `public/index.html`

**Onde:** `carregarPainelBI`, início da chamada

**Motivo:** Trata falha nos gráficos.

**Localize:**

```js
      google.script.run.withSuccessHandler(res => {
        if (res.sucesso) {
          document.getElementById('container-status').innerHTML = '<canvas id="chartStatus"></canvas>'; document.getElementById('container-bar').innerHTML = '<canvas id="chartBar"></canvas>';
```

**Substitua por:**

```js
      const falhaBI = e => ['container-status', 'container-bar', 'container-top10', 'container-evolution'].forEach(id => document.getElementById(id).innerHTML = htmlErroCarga(e));
      servidor(res => {
        if (res.sucesso) {
          document.getElementById('container-status').innerHTML = '<canvas id="chartStatus"></canvas>'; document.getElementById('container-bar').innerHTML = '<canvas id="chartBar"></canvas>';
```

---

## Alteração 5.2

**Arquivo:** `public/index.html`

**Onde:** `carregarPainelBI`, fim da chamada

**Motivo:** Passa o tratamento de falha.

**Localize:**

```js
      }).obterDadosBI(setorFiltro, perfilFiltro);
```

**Substitua por:**

```js
      }, falhaBI).obterDadosBI(setorFiltro, perfilFiltro);
```

---

## Alteração 5.3

**Arquivo:** `public/index.html`

**Onde:** `verificarNovasNFs`

**Motivo:** Chamada em segundo plano: falha só vai para o console.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
google.script.run.withSuccessHandler(total => {
```

**Substitua por:**

```js
google.script.run.withFailureHandler(ignorarFalha).withSuccessHandler(total => {
```

---

## Alteração 5.4

**Arquivo:** `public/index.html`

**Onde:** `buscarNotificacoesSino`, início

**Motivo:** Usa o novo auxiliar `servidor`.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
function buscarNotificacoesSino() { google.script.run.withSuccessHandler(res => {
```

**Substitua por:**

```js
function buscarNotificacoesSino() { servidor(res => {
```

---

## Alteração 5.5

**Arquivo:** `public/index.html`

**Onde:** `buscarNotificacoesSino`, fim

**Motivo:** Falha em segundo plano.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
renderizarListaChats(); } }).obterNotificacoes(USER.setor, USER.perfil); }
```

**Substitua por:**

```js
renderizarListaChats(); } }, ignorarFalha).obterNotificacoes(USER.setor, USER.perfil); }
```

---

## Alteração 5.6

**Arquivo:** `public/index.html`

**Onde:** `abrirMuralNotificacoes` e `abrirChatCompleto`

**Motivo:** Falha em segundo plano.

> O trecho aparece **2 vezes**: altere todas. É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
google.script.run.marcarNotificacoesComoLidas(
```

**Substitua por:**

```js
google.script.run.withFailureHandler(ignorarFalha).marcarNotificacoesComoLidas(
```

---

## Alteração 5.7

**Arquivo:** `public/index.html`

**Onde:** `abrirChatCompleto`, envio da resposta

**Motivo:** Fecha o "Enviando..." mostrando o erro.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
google.script.run.withSuccessHandler(res => { if(res.sucesso) { Swal.fire('Enviado!', 'Sua resposta foi enviada.', 'success'); buscarNotificacoesSino(); } })
```

**Substitua por:**

```js
servidor(res => { Swal.fire('Enviado!', 'Sua resposta foi enviada.', 'success'); buscarNotificacoesSino(); })
```

---

## Alteração 5.8

**Arquivo:** `public/index.html`

**Onde:** `apagarChatTarget`

**Motivo:** Fecha o "Limpando..." mostrando o erro.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
google.script.run.withSuccessHandler(res => { if(res.sucesso) { Swal.fire('Pronto!', 'Caixa de entrada limpa.', 'success'); buscarNotificacoesSino(); } })
```

**Substitua por:**

```js
servidor(res => { Swal.fire('Pronto!', 'Caixa de entrada limpa.', 'success'); buscarNotificacoesSino(); })
```

---

## Alteração 5.9

**Arquivo:** `public/index.html`

**Onde:** `abrirEnvioMensagemAdmin`

**Motivo:** Fecha o "Disparando..." mostrando o erro.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
google.script.run.withSuccessHandler(res => { if(res.sucesso) { Swal.fire('Enviado!', 'Comunicado disparado.', 'success'); buscarNotificacoesSino(); } })
```

**Substitua por:**

```js
servidor(res => { Swal.fire('Enviado!', 'Comunicado disparado.', 'success'); buscarNotificacoesSino(); })
```

---

## Alteração 5.10

**Arquivo:** `public/index.html`

**Onde:** `carregarPedidos`, início da chamada

**Motivo:** Mostra o erro no painel, com botão "Tentar novamente".

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
Renderizando Painel...</div>`; google.script.run.withSuccessHandler(res => { if (res.sucesso) {
```

**Substitua por:**

```js
Renderizando Painel...</div>`; const falhaPainel = e => { grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center;">${htmlErroCarga(e)}<button class="btn-sec" onclick="carregarPedidos()">Tentar novamente</button></div>`; }; servidor(res => { if (res.sucesso) {
```

---

## Alteração 5.11

**Arquivo:** `public/index.html`

**Onde:** `carregarPedidos`, fim da função

**Motivo:** Passa o tratamento de falha.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
if (!SYSTEM_INFO_CACHE.isLocked) { google.script.run.withSuccessHandler(res => { if (res.sucesso) { ULTIMO_PEDIDO_ITENS = res.itens; MES_ULTIMO_PEDIDO = res.mes; } }).obterUltimoPedidoSetor(USER.setor); } } } }).obterMeusPedidos(USER.setor, USER.perfil); }
```

**Substitua por:**

```js
if (!SYSTEM_INFO_CACHE.isLocked) { servidor(res => { ULTIMO_PEDIDO_ITENS = res.itens; MES_ULTIMO_PEDIDO = res.mes; }, ignorarFalha).obterUltimoPedidoSetor(USER.setor); } } } }, falhaPainel).obterMeusPedidos(USER.setor, USER.perfil); }
```

---

## Alteração 5.12

**Arquivo:** `public/index.html`

**Onde:** `abrirModalConfig`

**Motivo:** Fecha a janela e mostra o erro.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
document.getElementById('modal-config').style.display = 'flex'; google.script.run.withSuccessHandler(res => {
```

**Substitua por:**

```js
document.getElementById('modal-config').style.display = 'flex'; google.script.run.withFailureHandler(e => { document.getElementById('modal-config').style.display = 'none'; mostrarErro(e); }).withSuccessHandler(res => {
```

---

## Conferência final deste passo

- [ ] Não há erro de sintaxe no JavaScript.
- [ ] Painel, BI, notificações e configuração de prazo abrem normalmente.

Ao terminar, responda com uma lista das alterações 5.1 a 5.12, marcando cada uma como **aplicada**, **já existia** ou **não encontrada**. Não faça nada além disso e aguarde o próximo passo.
