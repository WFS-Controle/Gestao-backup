# Passo 3 de 7: Regras do back-end

**Objetivo:** Proteger os itens dos pedidos e criar a busca em lote.

## Regras para a IA (obrigatórias)

1. Faça **somente** as alterações deste arquivo, na ordem em que aparecem.
2. Em cada alteração, encontre o trecho de **Localize** e troque apenas ele pelo trecho de **Substitua por**.
3. **Não reescreva arquivos inteiros** (exceto quando a alteração pedir), não reformate, não renomeie nada e não mude o layout, as cores ou os textos.
4. Preserve as linhas longas como estão. Quando o trecho for parte de uma linha longa, mantenha o restante da linha intacto.
5. Se um trecho não for encontrado exatamente, **pare naquela alteração, não adivinhe**, e informe o número dela.
6. Se a alteração já estiver aplicada, não aplique de novo; apenas informe.

**Arquivos deste passo:** `src/backend/core.js`

**Total de alterações:** 6

---

## Alteração 3.1

**Arquivo:** `src/backend/core.js`

**Onde:** antes de `computePrazoSistema`

**Motivo:** Função auxiliar para montar um item de pedido.

**Localize:**

```js
async function computePrazoSistema(store) {
```

**Substitua por:**

```js
function formatarItem(it, mapaCatalogo) {
  const nomeSalvo = String(it.id_produto).replace(/'/g, '').trim();
  return {
    id_produto: nomeSalvo,
    descricao: mapaCatalogo[nomeSalvo] || nomeSalvo,
    qtde: it.qtde,
    link: it.link || ''
  };
}

async function computePrazoSistema(store) {
```

---

## Alteração 3.2

**Arquivo:** `src/backend/core.js`

**Onde:** bloco `obterDetalhesPedido`

**Motivo:** Usa a função auxiliar.

**Localize:**

```js
      const itensEncontrados = itens
        .filter((it) => String(it.idPedido) === String(idPedido))
        .map((it) => {
          const nomeSalvo = String(it.id_produto).replace(/'/g, '').trim();
          return {
            id_produto: nomeSalvo,
            descricao: mapaCatalogo[nomeSalvo] || nomeSalvo,
            qtde: it.qtde,
            link: it.link || ''
          };
        });
```

**Substitua por:**

```js
      const itensEncontrados = itens
        .filter((it) => String(it.idPedido) === String(idPedido))
        .map((it) => formatarItem(it, mapaCatalogo));
```

---

## Alteração 3.3

**Arquivo:** `src/backend/core.js`

**Onde:** antes do bloco `obterUltimoPedidoSetor`

**Motivo:** Nova função `obterDetalhesPedidos`: busca vários pedidos com uma leitura só (usada no Passo 7).

**Localize:**

```js
  if (fnName === 'obterUltimoPedidoSetor') {
```

**Substitua por:**

```js
  // Itens de vários pedidos com uma única leitura de cada aba (exportação TOTVS)
  if (fnName === 'obterDetalhesPedidos') {
    try {
      const ids = new Set((Array.isArray(args[0]) ? args[0] : []).map(String));
      const [pedidos, catalogoRows, itens] = await Promise.all([
        store.getPedidos(),
        store.getCatalogo(),
        store.getItens()
      ]);
      const mapaCatalogo = buildCatalogMap(catalogoRows);
      const dados = Object.create(null);
      for (const p of pedidos) {
        if (ids.has(String(p.id)) && (isAdmin || p.setor === session.setor)) dados[p.id] = [];
      }
      for (const it of itens) {
        if (dados[it.idPedido]) dados[it.idPedido].push(formatarItem(it, mapaCatalogo));
      }
      return { status: 200, result: { sucesso: true, dados } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'obterUltimoPedidoSetor') {
```

---

## Alteração 3.4

**Arquivo:** `src/backend/core.js`

**Onde:** bloco `atualizarPedidoFocal`

**Motivo:** Impede salvar um pedido sem itens, o que apagaria a lista.

**Localize:**

```js
      const itensRaw = Array.isArray(dadosPedido?.itens) ? dadosPedido.itens : [];
      for (const it of itensRaw) {
```

**Substitua por:**

```js
      const itensRaw = Array.isArray(dadosPedido?.itens) ? dadosPedido.itens : [];
      if (itensRaw.length === 0) {
        return { status: 200, result: { sucesso: false, erro: 'Adicione ao menos um item.' } };
      }
      for (const it of itensRaw) {
```

---

## Alteração 3.5

**Arquivo:** `src/backend/core.js`

**Onde:** bloco `processarDecisaoAdmin`

**Motivo:** Impede aprovar com lista vazia, o que apagaria os itens.

**Localize:**

```js
        : null;

      const ok = await store.updatePedidoAndReplaceItens(
```

**Substitua por:**

```js
        : null;

      // Aprovar com lista vazia apagaria todos os itens do pedido
      if (statusFinal === 'APROVADO' && (!newItens || newItens.length === 0)) {
        return { status: 200, result: { sucesso: false, erro: 'Lista de itens vazia. Reabra o pedido antes de aprovar.' } };
      }

      const ok = await store.updatePedidoAndReplaceItens(
```

---

## Alteração 3.6

**Arquivo:** `src/backend/core.js`

**Onde:** bloco `buscarTimelineTOTVS`

**Motivo:** Mostra o motivo real do erro na planilha TOTVS.

**Localize:**

```js
      } catch {
        return { status: 200, result: { sucesso: false, msg: 'Erro CADIM.' } };
      }
```

**Substitua por:**

```js
      } catch (e) {
        return { status: 200, result: { sucesso: false, msg: `Erro CADIM: ${e.message}` } };
      }
```

---

## Conferência final deste passo

- [ ] `npm run build` termina sem erros.
- [ ] Existe exatamente um bloco `if (fnName === 'obterDetalhesPedidos')`.

Ao terminar, responda com uma lista das alterações 3.1 a 3.6, marcando cada uma como **aplicada**, **já existia** ou **não encontrada**. Não faça nada além disso e aguarde o próximo passo.
