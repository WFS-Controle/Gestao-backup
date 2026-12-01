# Passo 7 de 7: Front: exportação TOTVS e notas fiscais

**Objetivo:** Exportar com uma única chamada e tratar erros das notas fiscais. Exige o Passo 3 aplicado.

## Regras para a IA (obrigatórias)

1. Faça **somente** as alterações deste arquivo, na ordem em que aparecem.
2. Em cada alteração, encontre o trecho de **Localize** e troque apenas ele pelo trecho de **Substitua por**.
3. **Não reescreva arquivos inteiros** (exceto quando a alteração pedir), não reformate, não renomeie nada e não mude o layout, as cores ou os textos.
4. Preserve as linhas longas como estão. Quando o trecho for parte de uma linha longa, mantenha o restante da linha intacto.
5. Se um trecho não for encontrado exatamente, **pare naquela alteração, não adivinhe**, e informe o número dela.
6. Se a alteração já estiver aplicada, não aplique de novo; apenas informe.

**Arquivos deste passo:** `public/index.html`

**Total de alterações:** 7

---

## Alteração 7.1

**Arquivo:** `public/index.html`

**Onde:** `gerarImpressaoTOTVS`, início das chamadas

**Motivo:** Troca uma chamada por pedido por uma única chamada.

> É um **pedaço de uma linha longa**: troque só este pedaço.

**Localize:**

```js
        let promessasItens = pedidosAlvo.map(ped => new Promise((resolve) => { google.script.run.withSuccessHandler(res => { resolve({ pedido: ped, itens: res.dados || [] }); }).obterDetalhesPedido(ped.id); }) );

        Promise.all(promessasItens).then(resultados => {
            let htmlTables = '';
```

**Substitua por:**

```js
        servidor(resposta => {
            const resultados = pedidosAlvo.map(ped => ({ pedido: ped, itens: resposta.dados[ped.id] || [] }));
            let htmlTables = '';
```

---

## Alteração 7.2

**Arquivo:** `public/index.html`

**Onde:** `gerarImpressaoTOTVS`, fim da função

**Motivo:** Fecha a nova chamada.

**Localize:**

```js
            document.getElementById('modal-print-totvs').style.display = 'flex';
        });
    }
```

**Substitua por:**

```js
            document.getElementById('modal-print-totvs').style.display = 'flex';
        }).obterDetalhesPedidos(pedidosAlvo.map(ped => ped.id));
    }
```

---

## Alteração 7.3

**Arquivo:** `public/index.html`

**Onde:** `carregarCentralNF`, início

**Motivo:** Usa o auxiliar `servidor`.

**Localize:**

```js
        google.script.run.withSuccessHandler(res => {
            if (res.sucesso) {
                NFS_CACHE = res.dados || [];
```

**Substitua por:**

```js
        servidor(res => {
            if (res.sucesso) {
                NFS_CACHE = res.dados || [];
```

---

## Alteração 7.4

**Arquivo:** `public/index.html`

**Onde:** `carregarCentralNF`, fim

**Motivo:** Mostra o erro na tabela.

**Localize:**

```js
        }).listarTodasNotasFiscais();
```

**Substitua por:**

```js
        }, e => { tb.innerHTML = `<tr><td colspan="5">${htmlErroCarga(e)}</td></tr>`; }).listarTodasNotasFiscais();
```

---

## Alteração 7.5

**Arquivo:** `public/index.html`

**Onde:** `forcarRecebimento`

**Motivo:** Mostra erros.

**Localize:**

```js
                google.script.run.withSuccessHandler(res => {
                    if (res.sucesso) {
                        Swal.fire('Confirmado!', 'Envio de NF habilitado.', 'success');
                        abrirDetalhes(idPedido);
                    } else {
                        Swal.fire('Erro', res.erro || 'Falha ao atualizar.', 'error');
                    }
                }).forcarRecebimentoManual(idPedido, chavePacote);
```

**Substitua por:**

```js
                servidor(res => {
                    Swal.fire('Confirmado!', 'Envio de NF habilitado.', 'success');
                    abrirDetalhes(idPedido);
                }).forcarRecebimentoManual(idPedido, chavePacote);
```

---

## Alteração 7.6

**Arquivo:** `public/index.html`

**Onde:** `enviarNotaFiscal`, chamada `salvarArquivoNF`

**Motivo:** Mostra erros.

**Localize:**

```js
            google.script.run.withSuccessHandler(res => {
                if (res.sucesso) {
                    Swal.fire('Sucesso!', 'Nota Fiscal anexada com sucesso.', 'success');
                    abrirDetalhes(idPedido);
                    verificarNovasNFs();
                } else {
                    Swal.fire('Erro', res.erro || 'Falha no envio.', 'error');
                }
            }).salvarArquivoNF(idPedido, chavePacote, base64Data, file.name, file.type || 'application/pdf');
```

**Substitua por:**

```js
            servidor(res => {
                Swal.fire('Sucesso!', 'Nota Fiscal anexada com sucesso.', 'success');
                abrirDetalhes(idPedido);
                verificarNovasNFs();
            }).salvarArquivoNF(idPedido, chavePacote, base64Data, file.name, file.type || 'application/pdf');
```

---

## Alteração 7.7

**Arquivo:** `public/index.html`

**Onde:** `enviarNotaFiscal`, leitura do arquivo

**Motivo:** Avisa se o arquivo não puder ser lido.

**Localize:**

```js
        reader.readAsDataURL(file);
```

**Substitua por:**

```js
        reader.onerror = () => mostrarErro({ message: 'Não foi possível ler o arquivo selecionado.' });
        reader.readAsDataURL(file);
```

---

## Conferência final deste passo

- [ ] Não há erro de sintaxe no JavaScript.
- [ ] O texto `promessasItens` não existe mais.
- [ ] A exportação TOTVS e a Central de Notas Fiscais abrem normalmente.

Ao terminar, responda com uma lista das alterações 7.1 a 7.7, marcando cada uma como **aplicada**, **já existia** ou **não encontrada**. Não faça nada além disso e aguarde o próximo passo.
