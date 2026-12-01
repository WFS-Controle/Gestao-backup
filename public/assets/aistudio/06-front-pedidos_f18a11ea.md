# Passo 6 de 7: Front: detalhes, aprovação, edição e envio de pedidos

**Objetivo:** Tratar erros e impedir que itens de um pedido sejam gravados em outro.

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

## Alteração 6.1

**Arquivo:** `public/index.html`

**Onde:** começo de `abrirDetalhes`

**Motivo:** Limpa os itens do pedido anterior. Evita gravar itens trocados.

**Localize:**

```js
    function abrirDetalhes(idPedido) {
       let p = MEUS_PEDIDOS_CACHE.find(x => x.id === idPedido); if(!p) return;
```

**Substitua por:**

```js
    function abrirDetalhes(idPedido) {
       let p = MEUS_PEDIDOS_CACHE.find(x => x.id === idPedido); if(!p) return;
       PEDIDO_ABERTO_ID = p.id; ITENS_CARREGADOS_ID = null; ITENS_DETALHE_CACHE = [];
```

---

## Alteração 6.2

**Arquivo:** `public/index.html`

**Onde:** `abrirDetalhes`, chamada `obterDetalhesPedido`

**Motivo:** Mostra o erro na tabela e ignora resposta atrasada de outro pedido.

**Localize:**

```js
       google.script.run.withSuccessHandler(res => { if (res.sucesso) { ITENS_DETALHE_CACHE = res.dados; renderizarTabelaDetalhes(isEditable); } }).obterDetalhesPedido(p.id);
```

**Substitua por:**

```js
       servidor(
          res => { if (PEDIDO_ABERTO_ID !== p.id) return; ITENS_DETALHE_CACHE = res.dados; ITENS_CARREGADOS_ID = p.id; renderizarTabelaDetalhes(isEditable); },
          e => { if (PEDIDO_ABERTO_ID === p.id) tb.innerHTML = `<tr><td colspan="4">${htmlErroCarga(e)}</td></tr>`; }
       ).obterDetalhesPedido(p.id);
```

---

## Alteração 6.3

**Arquivo:** `public/index.html`

**Onde:** `abrirDetalhes`, chamada `buscarTimelineTOTVS`

**Motivo:** Mostra o erro no rastreio e ignora resposta atrasada.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
          google.script.run.withSuccessHandler(res => {
             if (res.sucesso) {
                if (res.requisicao
```

**Substitua por:**

```js
          google.script.run.withFailureHandler(e => { if (PEDIDO_ABERTO_ID === p.id) boxProgress.innerHTML = htmlErroCarga(e); }).withSuccessHandler(res => {
             if (PEDIDO_ABERTO_ID !== p.id) return;
             if (res.sucesso) {
                if (res.requisicao
```

---

## Alteração 6.4

**Arquivo:** `public/index.html`

**Onde:** `decisaoAdmin`, início

**Motivo:** Bloqueia a aprovação se os itens não carregaram.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
function decisaoAdmin(acaoFinal) { let txt
```

**Substitua por:**

```js
function decisaoAdmin(acaoFinal) { const idPedido = PEDIDO_ABERTO_ID; if (acaoFinal === 'APROVADO' && ITENS_CARREGADOS_ID !== idPedido) return Swal.fire('Atenção', 'Os itens deste pedido não foram carregados. Feche e abra o pedido novamente.', 'warning'); let txt
```

---

## Alteração 6.5

**Arquivo:** `public/index.html`

**Onde:** `decisaoAdmin`, chamada `processarDecisaoAdmin`

**Motivo:** Usa o ID guardado, não o texto da tela, e mostra erros.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
google.script.run.withSuccessHandler(res => { if(res.sucesso){Swal.fire('Sucesso!', res.msg, 'success'); document.getElementById('modal-detalhes').style.display='none'; carregarPedidos();} }).processarDecisaoAdmin({idPedido: document.getElementById('detalhe-id').innerText,
```

**Substitua por:**

```js
servidor(res => { Swal.fire('Sucesso!', res.msg, 'success'); document.getElementById('modal-detalhes').style.display='none'; carregarPedidos(); }).processarDecisaoAdmin({idPedido: idPedido,
```

---

## Alteração 6.6

**Arquivo:** `public/index.html`

**Onde:** `excluirMeuPedido`

**Motivo:** Mostra erros.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
google.script.run.withSuccessHandler(res => { if (res.sucesso) { Swal.fire('Cancelado!', res.msg, 'success'); document.getElementById('modal-detalhes').style.display = 'none'; carregarPedidos(); } else { Swal.fire('Erro', res.erro, 'error'); } })
```

**Substitua por:**

```js
servidor(res => { Swal.fire('Cancelado!', res.msg, 'success'); document.getElementById('modal-detalhes').style.display = 'none'; carregarPedidos(); })
```

---

## Alteração 6.7

**Arquivo:** `public/index.html`

**Onde:** começo de `abrirEdicao`

**Motivo:** Bloqueia a edição se os itens não carregaram.

**Localize:**

```js
        let p = MEUS_PEDIDOS_CACHE.find(x => x.id === idPedido); if(!p) return;
        PEDIDO_EM_EDICAO = idPedido;
```

**Substitua por:**

```js
        let p = MEUS_PEDIDOS_CACHE.find(x => x.id === idPedido); if(!p) return;
        if (ITENS_CARREGADOS_ID !== idPedido) return Swal.fire('Atenção', 'Os itens deste pedido não foram carregados. Feche e abra o pedido novamente.', 'warning');
        PEDIDO_EM_EDICAO = idPedido;
```

---

## Alteração 6.8

**Arquivo:** `public/index.html`

**Onde:** `abrirEdicao`, carga do catálogo

**Motivo:** Usa a nova função `carregarCatalogo`.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
        if (CATALOGO_CACHE.length === 0) {
            document.getElementById('item-busca').placeholder = "Carregando catálogo...";
            google.script.run.withSuccessHandler(res => { if (res.sucesso) { CATALOGO_CACHE = res.dados; document.getElementById('item-busca').placeholder = "Digite o nome do item..."; } }).obterCatalogo();
        }
```

**Substitua por:**

```js
        carregarCatalogo();
```

---

## Alteração 6.9

**Arquivo:** `public/index.html`

**Onde:** `abrirModalPedido`, carga do catálogo

**Motivo:** Usa a nova função `carregarCatalogo`.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
        if (CATALOGO_CACHE.length === 0) { document.getElementById('item-busca').placeholder = "Carregando catálogo..."; google.script.run.withSuccessHandler(res => { if (res.sucesso) { CATALOGO_CACHE = res.dados; document.getElementById('item-busca').placeholder = "Digite o nome do item..."; } }).obterCatalogo(); }
```

**Substitua por:**

```js
        carregarCatalogo();
```

---

## Alteração 6.10

**Arquivo:** `public/index.html`

**Onde:** antes de `fecharModalPedido`

**Motivo:** Cria a função `carregarCatalogo`.

**Localize:**

```js
    function fecharModalPedido() { document.getElementById('modal-pedido').style.display = 'none'; document.getElementById('custom-autocomplete-list').style.display = 'none'; }
```

**Substitua por:**

```js
    function carregarCatalogo() {
        if (CATALOGO_CACHE.length > 0) return;
        const busca = document.getElementById('item-busca');
        busca.placeholder = "Carregando catálogo...";
        servidor(
            res => { CATALOGO_CACHE = res.dados; busca.placeholder = "Digite o nome do item..."; },
            e => { busca.placeholder = "Catálogo indisponível"; mostrarErro(e); }
        ).obterCatalogo();
    }

    function fecharModalPedido() { document.getElementById('modal-pedido').style.display = 'none'; document.getElementById('custom-autocomplete-list').style.display = 'none'; }
```

---

## Alteração 6.11

**Arquivo:** `public/index.html`

**Onde:** `enviarPedidoCompleto`, edição

**Motivo:** Restaura o botão "SALVANDO..." se der erro.

**Localize:**

```js
        if (PEDIDO_EM_EDICAO) {
            google.script.run.withSuccessHandler(res => {
                btn.innerHTML = `<span class="material-icons" style="font-size: 18px;">send</span> FINALIZAR E ENVIAR`; btn.disabled = false;
                if (res.sucesso) { Swal.fire('Sucesso!', res.msg, 'success'); fecharModalPedido(); carregarPedidos(); PEDIDO_EM_EDICAO = null;} else { Swal.fire('Erro', res.erro, 'error'); }
            }).atualizarPedidoFocal({ idPedido: PEDIDO_EM_EDICAO, gestor: USER.usuario, setor: USER.setor, motivo: motivoGeral, obsGestor: obsGestor, itens: CARRINHO_ATUAL, perfil: USER.perfil });
```

**Substitua por:**

```js
        const restaurarBotao = () => { btn.innerHTML = `<span class="material-icons" style="font-size: 18px;">send</span> FINALIZAR E ENVIAR`; btn.disabled = false; };
        const falhaEnvio = e => { restaurarBotao(); mostrarErro(e); };

        if (PEDIDO_EM_EDICAO) {
            servidor(res => {
                restaurarBotao(); Swal.fire('Sucesso!', res.msg, 'success'); fecharModalPedido(); carregarPedidos(); PEDIDO_EM_EDICAO = null;
            }, falhaEnvio).atualizarPedidoFocal({ idPedido: PEDIDO_EM_EDICAO, gestor: USER.usuario, setor: USER.setor, motivo: motivoGeral, obsGestor: obsGestor, itens: CARRINHO_ATUAL, perfil: USER.perfil });
```

---

## Alteração 6.12

**Arquivo:** `public/index.html`

**Onde:** `enviarPedidoCompleto`, pedido novo

**Motivo:** Restaura o botão "SALVANDO..." se der erro.

**Localize:**

```js
            google.script.run.withSuccessHandler(res => {
                btn.innerHTML = `<span class="material-icons" style="font-size: 18px;">send</span> FINALIZAR E ENVIAR`; btn.disabled = false;
                if (res.sucesso) { Swal.fire('Sucesso!', 'Pedido gerado.', 'success'); fecharModalPedido(); carregarPedidos(); } else { Swal.fire('Erro', res.erro, 'error'); }
            }).salvarNovoPedido({ gestor: USER.usuario, setor: USER.setor, motivo: motivoGeral, obsGestor: obsGestor, itens: CARRINHO_ATUAL, perfil: USER.perfil });
```

**Substitua por:**

```js
            servidor(res => {
                restaurarBotao(); Swal.fire('Sucesso!', 'Pedido gerado.', 'success'); fecharModalPedido(); carregarPedidos();
            }, falhaEnvio).salvarNovoPedido({ gestor: USER.usuario, setor: USER.setor, motivo: motivoGeral, obsGestor: obsGestor, itens: CARRINHO_ATUAL, perfil: USER.perfil });
```

---

## Conferência final deste passo

- [ ] Não há erro de sintaxe no JavaScript.
- [ ] O texto `idPedido: document.getElementById('detalhe-id').innerText` não existe mais.
- [ ] Existe uma única definição de `function carregarCatalogo()`.
- [ ] Criar, editar, cancelar, aprovar e reprovar pedidos funciona.

Ao terminar, responda com uma lista das alterações 6.1 a 6.12, marcando cada uma como **aplicada**, **já existia** ou **não encontrada**. Não faça nada além disso e aguarde o próximo passo.
