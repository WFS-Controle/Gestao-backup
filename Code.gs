
// MÓDULO DE COMPRAS - BACKEND (Google Apps Script)

const LISTA_SETORES = [
  "SETOR", "SETOR", "SETOR", "SETOR", "SETOR", 
  "SETOR", "SETOR", "SETOR", "SETOR", "SETOR","SETOR","SETOR"
];

function AUTORIZAR_SISTEMA() {
  try {
    var temp = DriveApp.createFolder("ERP_Temp_Auth");
    temp.setTrashed(true);
    Logger.log("Permissões concedidas com sucesso!");
  } catch(e) {
    Logger.log("Erro: " + e.message);
  }
}

function doGet() { return HtmlService.createTemplateFromFile('Index').evaluate().setTitle('WFS Compras').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL).addMetaTag('viewport', 'width=device-width, initial-scale=1'); }
function getListaSetores() { return LISTA_SETORES.concat(["ADMINISTRADOR"]); }

function tentarLogin(setor, nome, senha) {
  if (setor === "ADMINISTRADOR") { if (senha === "Senha Admin") return { sucesso: true, perfil: 'ADMIN', setor: 'VISÃO GLOBAL', usuario: 'ADMINISTRADOR' }; return { erro: "Senha incorreta." }; }
  if (!nome || nome.trim().length < 3) return { erro: "Digite seu nome completo." }; return { sucesso: true, perfil: 'FOCAL', setor: setor, usuario: nome.toUpperCase() };
}

function ajustarParaDiaUtil(ano, mes, dia) { let d = new Date(ano, mes, dia); if (d.getDay() === 6) d.setDate(d.getDate() + 2); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return d; }
function getPrazoSistema() {
  const props = PropertiesService.getScriptProperties(); const isAuto = props.getProperty('AUTO_MODE') === 'true'; let dataInicio, dataFim;
  if (isAuto) { const hoje = new Date(); const ano = hoje.getFullYear(); const mes = hoje.getMonth(); dataInicio = Utilities.formatDate(ajustarParaDiaUtil(ano, mes, 1), Session.getScriptTimeZone(), "yyyy-MM-dd"); dataFim = Utilities.formatDate(ajustarParaDiaUtil(ano, mes, 10), Session.getScriptTimeZone(), "yyyy-MM-dd"); } 
  else { dataInicio = props.getProperty('MANUAL_START') || ""; dataFim = props.getProperty('MANUAL_END') || ""; }
  let isLocked = false; if (dataInicio && dataFim) { const dataHojeZero = new Date(); dataHojeZero.setHours(0,0,0,0); const i = new Date(dataInicio + "T00:00:00"); const f = new Date(dataFim + "T23:59:59"); isLocked = (dataHojeZero < i || dataHojeZero > f); } else if (!isAuto) { isLocked = false; }
  return { inicio: dataInicio, fim: dataFim, isLocked: isLocked, isAuto: isAuto };
}
function setPrazoSistema(ini, fim, isAuto) { const props = PropertiesService.getScriptProperties(); props.setProperty('AUTO_MODE', isAuto ? 'true' : 'false'); props.setProperty('MANUAL_START', ini || ""); props.setProperty('MANUAL_END', fim || ""); return "Configuração salva com sucesso!"; }

function obterCatalogo() {
  try {
    const ss = SpreadsheetApp.openByUrl("ID_PLANILHA" );
    const sheet = ss.getSheetByName("CATALOGO");
    const values = sheet.getRange("A2:C" + sheet.getLastRow()).getValues();
    return { sucesso: true, dados: values };
  } catch (e) {
    return { sucesso: false, erro: e.toString() };
  }
}

function salvarNovoPedido(dadosPedido) {
  try { const prazo = getPrazoSistema(); if (prazo.isLocked && dadosPedido.perfil !== 'ADMIN') return { sucesso: false, erro: "SISTEMA FECHADO!" }; const ss = SpreadsheetApp.getActiveSpreadsheet(); const wsPedidos = ss.getSheetByName("DB_PEDIDOS"); const wsItens = ss.getSheetByName("DB_ITENS"); const agora = new Date(); const idPedido = "PED-" + Utilities.formatDate(agora, Session.getScriptTimeZone(), "yyyyMMdd-HHmmss"); wsPedidos.appendRow([ idPedido, agora, dadosPedido.setor, dadosPedido.gestor, "PENDENTE", dadosPedido.motivo, "", (dadosPedido.obsGestor || ""), "{}", "{}", "" ]); dadosPedido.itens.forEach(item => { wsItens.appendRow([ idPedido, "'" + item.id_produto, item.qtde, item.link ]); }); return { sucesso: true, idGerado: idPedido }; } catch(e) { return { sucesso: false, erro: e.message }; }
}

function excluirPedidoFocal(idPedido, setorUser) {
  try {
    const prazo = getPrazoSistema();
    if (prazo.isLocked) return { sucesso: false, erro: "A Janela de Compras já está fechada." };
    
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const wsPedidos = ss.getSheetByName("DB_PEDIDOS");
    const wsItens = ss.getSheetByName("DB_ITENS");
    
    const dadosPedidos = wsPedidos.getDataRange().getValues();
    for (let i = dadosPedidos.length - 1; i >= 1; i--) {
      if (String(dadosPedidos[i][0]) === String(idPedido) && dadosPedidos[i][2] === setorUser && dadosPedidos[i][4] === 'PENDENTE') {
        wsPedidos.deleteRow(i + 1);
        break;
      }
    }
    
    const dadosItens = wsItens.getDataRange().getValues();
    for (let i = dadosItens.length - 1; i >= 1; i--) {
      if (String(dadosItens[i][0]) === String(idPedido)) wsItens.deleteRow(i + 1);
    }
    
    return { sucesso: true, msg: "Pedido cancelado com sucesso." };
  } catch(e) { return { sucesso: false, erro: e.message }; }
}

function atualizarPedidoFocal(dadosPedido) {
  try { 
    const prazo = getPrazoSistema(); 
    if (prazo.isLocked) return { sucesso: false, erro: "A Janela de Compras já está fechada!" }; 
    
    const ss = SpreadsheetApp.getActiveSpreadsheet(); 
    const wsPedidos = ss.getSheetByName("DB_PEDIDOS"); 
    const wsItens = ss.getSheetByName("DB_ITENS"); 
    
    const dadosPedidos = wsPedidos.getDataRange().getValues();
    let rowIndex = -1;
    for (let i = 1; i < dadosPedidos.length; i++) {
       if (String(dadosPedidos[i][0]) === String(dadosPedido.idPedido) && dadosPedidos[i][2] === dadosPedido.setor) {
           rowIndex = i + 1; break;
       }
    }
    if (rowIndex === -1) return { sucesso: false, erro: "Pedido não encontrado ou sem permissão." };
    
    wsPedidos.getRange(rowIndex, 6).setValue(dadosPedido.motivo); 
    wsPedidos.getRange(rowIndex, 8).setValue(dadosPedido.obsGestor || ""); 
    
    const dadosItens = wsItens.getDataRange().getValues(); 
    for (let i = dadosItens.length - 1; i >= 1; i--) { 
      if (String(dadosItens[i][0]) === String(dadosPedido.idPedido)) wsItens.deleteRow(i + 1); 
    } 
    
    dadosPedido.itens.forEach(item => { 
      wsItens.appendRow([ dadosPedido.idPedido, "'" + item.id_produto, item.qtde, item.link ]); 
    }); 
    
    return { sucesso: true, msg: "Pedido atualizado com sucesso!" }; 
  } catch(e) { return { sucesso: false, erro: e.message }; }
}

function obterMeusPedidos(setorUser, perfilUser) {
  try { 
      const ss = SpreadsheetApp.getActiveSpreadsheet(); const wsPedidos = ss.getSheetByName("DB_PEDIDOS"); const dados = wsPedidos.getDataRange().getValues(); let meusPedidos = []; 
      for (let i = 1; i < dados.length; i++) { 
          let row = dados[i]; let id = row[0]; let data = row[1]; let setor = row[2]; let gestor = String(row[3] || ""); let status = row[4]; let motivo = row[5]; let obsAdmin = row[6] || ""; let obsGestor = row[7] || ""; 
          let reqTotvs = String(row[10] || "").trim();
          if (perfilUser === 'ADMIN' || setor === setorUser) { 
              let dataFormatada = (data instanceof Date) ? Utilities.formatDate(data, Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm") : String(data); 
              meusPedidos.push({ id: id, reqTotvs: reqTotvs, data: dataFormatada, setor: setor, gestor: gestor, motivo: motivo, status: status, obsAdmin: obsAdmin, obsGestor: obsGestor }); 
          } 
      } 
      meusPedidos.reverse(); const systemInfo = getPrazoSistema(); return { sucesso: true, dados: meusPedidos, system: systemInfo }; 
  } catch(e) { return { sucesso: false, erro: e.message }; }
}

function obterDetalhesPedido(idPedido) {
  try { 
    const ss = SpreadsheetApp.getActiveSpreadsheet(); 
    const wsItens = ss.getSheetByName("DB_ITENS"); 
    const wsCatalogo = ss.getSheetByName("CATALOGO"); 
    
    const dadosCat = wsCatalogo.getDataRange().getValues(); 
    let mapaCatalogo = {}; 
    for (let i = 1; i < dadosCat.length; i++) { 
      let nomeProduto = String(dadosCat[i][0]).replace(/'/g, "").trim(); 
      let unidade = dadosCat[i][2] ? String(dadosCat[i][2]).trim() : ""; 
      mapaCatalogo[nomeProduto] = unidade ? `${nomeProduto} (${unidade})` : nomeProduto; 
    } 
    
    const dadosItens = wsItens.getDataRange().getValues(); 
    let itensEncontrados = []; 
    for (let i = 1; i < dadosItens.length; i++) { 
      if (String(dadosItens[i][0]) === String(idPedido)) { 
        let nomeSalvo = String(dadosItens[i][1]).replace(/'/g, "").trim(); 
        itensEncontrados.push({ 
          id_produto: nomeSalvo, 
          descricao: mapaCatalogo[nomeSalvo] || nomeSalvo, 
          qtde: dadosItens[i][2], 
          link: dadosItens[i][3] || "" 
        }); 
      } 
    } 
    return { sucesso: true, dados: itensEncontrados }; 
  } catch(e) { return { sucesso: false, erro: e.message }; }
}

function obterUltimoPedidoSetor(setor) {
  try { 
    const ss = SpreadsheetApp.getActiveSpreadsheet(); const wsPedidos = ss.getSheetByName("DB_PEDIDOS"); const wsItens = ss.getSheetByName("DB_ITENS"); const wsCatalogo = ss.getSheetByName("CATALOGO"); 
    const dadosPedidos = wsPedidos.getDataRange().getValues(); let idUltimo = null; let dataUltimo = null; 
    
    for (let i = dadosPedidos.length - 1; i >= 1; i--) { if (dadosPedidos[i][2] === setor) { idUltimo = dadosPedidos[i][0]; dataUltimo = dadosPedidos[i][1]; break; } } 
    if (!idUltimo) return { sucesso: false }; 
    
    const meses = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"]; 
    let mesNome = (dataUltimo instanceof Date) ? meses[dataUltimo.getMonth()] : "Mês Anterior"; 
    
    const dadosCat = wsCatalogo.getDataRange().getValues(); let mapaCatalogo = {}; 
    for (let i = 1; i < dadosCat.length; i++) { let nomeProduto = String(dadosCat[i][0]).replace(/'/g, "").trim(); let unidade = dadosCat[i][2] ? String(dadosCat[i][2]).trim() : ""; mapaCatalogo[nomeProduto] = unidade ? `${nomeProduto} (${unidade})` : nomeProduto; } 
    
    const dadosItens = wsItens.getDataRange().getValues(); let itens = []; 
    for (let i = 1; i < dadosItens.length; i++) { 
      if (String(dadosItens[i][0]) === String(idUltimo)) { 
        let nomeSalvo = String(dadosItens[i][1]).replace(/'/g, "").trim(); 
        itens.push({ id_produto: nomeSalvo, descricao: mapaCatalogo[nomeSalvo] || nomeSalvo, qtde: dadosItens[i][2], link: dadosItens[i][3] || "" }); 
      } 
    } 
    return { sucesso: true, mes: mesNome, itens: itens }; 
  } catch(e) { return { sucesso: false, erro: e.message }; }
}

function processarDecisaoAdmin(payload) {
  try { 
    const ss = SpreadsheetApp.getActiveSpreadsheet(); const wsPedidos = ss.getSheetByName("DB_PEDIDOS"); const wsItens = ss.getSheetByName("DB_ITENS"); 
    const dadosPedidos = wsPedidos.getDataRange().getValues(); 
    
    for (let i = 1; i < dadosPedidos.length; i++) { 
        if (String(dadosPedidos[i][0]) === String(payload.idPedido)) { 
            wsPedidos.getRange(i + 1, 5).setValue(payload.acao); 
            wsPedidos.getRange(i + 1, 7).setValue(payload.justificativa || ""); 
            break; 
        } 
    } 
    if (payload.acao === 'APROVADO') { 
        const dadosItens = wsItens.getDataRange().getValues(); 
        for (let i = dadosItens.length - 1; i >= 1; i--) { 
            if (String(dadosItens[i][0]) === String(payload.idPedido)) wsItens.deleteRow(i + 1); 
        } 
        payload.itensAtualizados.forEach(item => { 
            wsItens.appendRow([ payload.idPedido, "'" + item.id_produto, item.qtde, item.link ]); 
        }); 
    } 
    return { sucesso: true, msg: "Pedido processado!" }; 
  } catch(e) { return { sucesso: false, erro: e.message }; }
}

function buscarTimelineTOTVS(idPedido) {
  try {
    const ssLocal = SpreadsheetApp.getActiveSpreadsheet(); const wsPedidos = ssLocal.getSheetByName("DB_PEDIDOS"); const dadosLocais = wsPedidos.getDataRange().getValues(); let meuPedido = null; let objRecebimentos = {}; let objLinksNF = {}; let rowIndexLocal = -1;
    for (let i = 1; i < dadosLocais.length; i++) { if (String(dadosLocais[i][0]) === String(idPedido)) { rowIndexLocal = i + 1; meuPedido = { data: new Date(dadosLocais[i][1]), setor: String(dadosLocais[i][2]).toUpperCase().trim(), gestor: String(dadosLocais[i][3]).toUpperCase().trim().split(' ')[0], status: dadosLocais[i][4] }; try { objRecebimentos = JSON.parse(dadosLocais[i][8] || "{}"); } catch(e){} try { objLinksNF = JSON.parse(dadosLocais[i][9] || "{}"); } catch(e){} break; } }
    if (!meuPedido) return { sucesso: false, msg: "Pedido local não encontrado." }; let stepProgresso = 1; if (meuPedido.status === "APROVADO") stepProgresso = 2; if (meuPedido.status === "REPROVADO") return { sucesso: true, pacotes: [], currentStep: 0, msg: "Pedido Reprovado." }; if (stepProgresso === 1) return { sucesso: true, pacotes: [], currentStep: 1, msg: "Aguardando aprovação." };
    
    const ID_EXTERNA = '1OnbD4oxo2xzT1FZ0YNCYneKDjr0ncMNO74SB7MGSXFY'; const ABA_EXTERNA = 'TODO PROCESSO'; let ssExt; try { ssExt = SpreadsheetApp.openById(ID_EXTERNA); } catch(e) { return { sucesso: false, msg: "Erro CADIM." }; } const wsExt = ssExt.getSheetByName(ABA_EXTERNA); const dadosExt = wsExt.getDataRange().getValues(); let numRequisicaoEncontrado = null; const mesLocal = meuPedido.data.getMonth(); const anoLocal = meuPedido.data.getFullYear();
    for (let i = 1; i < dadosExt.length; i++) { let row = dadosExt[i]; let solEx = String(row[0]).toUpperCase().trim(); let dataEx = row[1]; let setorEx = String(row[2]).toUpperCase().trim(); let tipoEx = String(row[3]).toUpperCase().trim(); if (tipoEx === "MENSAL" && setorEx === meuPedido.setor && solEx.includes(meuPedido.gestor)) { if (dataEx instanceof Date && dataEx.getMonth() === mesLocal && dataEx.getFullYear() === anoLocal) { numRequisicaoEncontrado = String(row[9]).trim(); break; } } }
    
    if (numRequisicaoEncontrado && numRequisicaoEncontrado !== "" && rowIndexLocal > -1) {
        let cachedReq = String(dadosLocais[rowIndexLocal - 1][10] || "").trim();
        if (cachedReq !== numRequisicaoEncontrado) { wsPedidos.getRange(rowIndexLocal, 11).setValue(numRequisicaoEncontrado); }
    }

    if (!numRequisicaoEncontrado || numRequisicaoEncontrado === "") return { sucesso: true, pacotes: [], requisicao: "", currentStep: 2, msg: "Aprovado. Aguardando o TOTVS." }; 
    
    stepProgresso = 3; let pacotes = []; let temPedidoFornecedor = false; let todosEntregues = true;
    for (let i = 1; i < dadosExt.length; i++) { 
        let row = dadosExt[i]; 
        if (String(row[9]).trim() === numRequisicaoEncontrado) { 
            let forn = row[17] ? String(row[17]).trim() : "Em Cotação"; 
            let numPed = row[13] ? String(row[13]).trim() : "Aguardando"; 
            let prev = row[24] ? row[24] : "Sem Previsão"; if (prev instanceof Date) prev = Utilities.formatDate(prev, Session.getScriptTimeZone(), "dd/MM/yyyy"); 
            let stat = row[26] ? String(row[26]).trim() : "EM ABERTO"; 
            let chaveUnica = ("PACOTE_" + forn + "_" + numPed).replace(/[^a-zA-Z0-9]/g, "_").substring(0, 40); 
            let descItem = String(row[14] || "Item Indefinido").trim(); 
            let stringItemFinal = descItem;

            let pacoteExistente = pacotes.find(p => p.chave === chaveUnica); 
            if (!pacoteExistente) { 
                let recManual = !!objRecebimentos[chaveUnica]; let lnkNF = objLinksNF[chaveUnica] || ""; if (numPed !== "Aguardando") temPedidoFornecedor = true; if ((stat.includes("ABERTO") || stat === "") && !recManual) todosEntregues = false; 
                pacotes.push({ chave: chaveUnica, fornecedor: forn, pedidoTotvs: numPed, previsao: prev, status: stat, recebidoManual: recManual, linkNf: lnkNF, itensDaLista: [stringItemFinal] }); 
            } else {
                if (!pacoteExistente.itensDaLista.includes(stringItemFinal)) { pacoteExistente.itensDaLista.push(stringItemFinal); }
            }
        } 
    }
    if (temPedidoFornecedor) stepProgresso = 4; if (temPedidoFornecedor && todosEntregues && pacotes.length > 0) stepProgresso = 5; 
    return { sucesso: true, pacotes: pacotes, requisicao: numRequisicaoEncontrado, currentStep: stepProgresso, msg: "Dados carregados." };
  } catch(e) { return { sucesso: false, msg: "Erro: " + e.message }; }
}

function forcarRecebimentoManual(idPedido, chavePacote) { try { const ss = SpreadsheetApp.getActiveSpreadsheet(); const ws = ss.getSheetByName("DB_PEDIDOS"); const data = ws.getDataRange().getValues(); for (let i = 1; i < data.length; i++) { if (String(data[i][0]) === idPedido) { let objRecebimentos = {}; try { objRecebimentos = JSON.parse(data[i][8] || "{}"); } catch(e){} objRecebimentos[chavePacote] = true; ws.getRange(i + 1, 9).setValue(JSON.stringify(objRecebimentos)); return { sucesso: true }; } } return { sucesso: false, erro: "Pedido não encontrado." }; } catch(e) { return { sucesso: false, erro: e.message }; } }
function getOrCreateNFFolder() { const folderName = "ERP_Compras_Notas_Fiscais"; const folders = DriveApp.getFoldersByName(folderName); if (folders.hasNext()) return folders.next(); return DriveApp.createFolder(folderName); }
function salvarArquivoNF(idPedido, chavePacote, base64Data, fileName, mimeType) { try { const folder = getOrCreateNFFolder(); const cleanChave = chavePacote.replace(/[^a-zA-Z0-9]/g, "_"); const blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, idPedido + "_" + cleanChave + "_" + fileName); const file = folder.createFile(blob); const fileUrl = file.getUrl(); const ss = SpreadsheetApp.getActiveSpreadsheet(); const ws = ss.getSheetByName("DB_PEDIDOS"); const data = ws.getDataRange().getValues(); for (let i = 1; i < data.length; i++) { if (String(data[i][0]) === idPedido) { let objLinks = {}; try { objLinks = JSON.parse(data[i][9] || "{}"); } catch(e){} objLinks[chavePacote] = fileUrl; ws.getRange(i + 1, 10).setValue(JSON.stringify(objLinks)); break; } } return { sucesso: true, url: fileUrl }; } catch(e) { return { sucesso: false, erro: e.message }; } }

function listarTodasNotasFiscais() { 
    try { const ss = SpreadsheetApp.getActiveSpreadsheet(); const ws = ss.getSheetByName("DB_PEDIDOS"); const data = ws.getDataRange().getValues(); let nfs = []; 
    for (let i = 1; i < data.length; i++) { 
        let jsonLinksStr = String(data[i][9] || "").trim(); let reqTotvs = String(data[i][10] || "").trim(); let displayId = reqTotvs !== "" ? "REQ: " + reqTotvs : data[i][0];
        if (jsonLinksStr.startsWith("{")) { try { let objLinks = JSON.parse(jsonLinksStr); for (let chave in objLinks) { let nomeLimpo = chave.replace("PACOTE_", "").replace("_", " | Pedido TOTVS: "); nfs.push({ idDisplay: displayId, data: Utilities.formatDate(new Date(data[i][1]), Session.getScriptTimeZone(), "dd/MM/yyyy"), setor: data[i][2], gestor: data[i][3], pacote: nomeLimpo, link: objLinks[chave] }); } } catch(e){} } 
    } return { sucesso: true, dados: nfs.reverse() }; } catch(e) { return { sucesso: false, erro: e.message }; } 
}

function contarNFsTotais() {
  try {
     const ss = SpreadsheetApp.getActiveSpreadsheet(); const ws = ss.getSheetByName("DB_PEDIDOS"); const data = ws.getDataRange().getValues(); let count = 0;
     for (let i = 1; i < data.length; i++) { let jsonLinksStr = String(data[i][9] || "").trim(); if (jsonLinksStr.startsWith("{")) { try { let obj = JSON.parse(jsonLinksStr); count += Object.keys(obj).length; } catch(e){} } } return count;
  } catch(e) { return 0; }
}

// MURAL DE AVISOS E CHAT

function setupNotificacoesDB() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(); let ws = ss.getSheetByName("DB_NOTIFICACOES");
  if (!ws) { ws = ss.insertSheet("DB_NOTIFICACOES"); ws.appendRow(["ID", "DATA", "REMETENTE", "DESTINATARIO", "MENSAGEM", "LIDA_POR", "TIPO", "APAGADA_POR"]); }
  return ws;
}

function enviarNotificacao(remetente, destinatario, mensagem, tipo) {
  try {
    const ws = setupNotificacoesDB(); const id = "MSG-" + new Date().getTime();
    ws.appendRow([id, new Date(), remetente, destinatario, mensagem, "[]", tipo || "AVISO", "[]"]); return { sucesso: true };
  } catch(e) { return { sucesso: false, erro: e.message }; }
}

function obterNotificacoes(setorUser, perfil) {
  try {
    const ws = setupNotificacoesDB(); const dados = ws.getDataRange().getValues();
    let mensagens = []; let naoLidas = 0;
    let targetMark = perfil === 'ADMIN' ? 'ADMINISTRADOR' : setorUser;

    for (let i = 1; i < dados.length; i++) {
      let id = dados[i][0]; let dt = dados[i][1]; let rem = dados[i][2]; let dest = dados[i][3]; let msg = dados[i][4]; 
      let lidasStr = dados[i][5] || "[]"; let tipo = dados[i][6]; let apagadaStr = dados[i][7] || "[]";
      
      let arrLidas = []; try { arrLidas = JSON.parse(lidasStr); } catch(e){}
      let arrApagadas = []; try { arrApagadas = JSON.parse(apagadaStr); } catch(e){}
      
      if (arrApagadas.includes(targetMark)) continue;

      let isRelevant = false; let isUnread = false; 
      if (perfil === 'ADMIN') {
        isRelevant = true; if (dest === 'ADMINISTRADOR' && !arrLidas.includes(targetMark)) isUnread = true;
      } else {
        if (dest === setorUser || dest === 'TODOS' || rem === setorUser) {
          isRelevant = true; if ((dest === setorUser || dest === 'TODOS') && !arrLidas.includes(targetMark)) isUnread = true;
        }
      }
      
      if (isRelevant) {
        mensagens.push({ id: id, data: Utilities.formatDate(new Date(dt), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm"), remetente: rem, destinatario: dest, mensagem: msg, lida: arrLidas.includes(targetMark), tipo: tipo });
        if (isUnread) naoLidas++;
      }
    }
    return { sucesso: true, dados: mensagens, naoLidas: naoLidas };
  } catch(e) { return { sucesso: false, erro: e.message }; }
}

function marcarNotificacoesComoLidas(setorUser, remetenteEspecifico) {
  try {
    const ws = setupNotificacoesDB(); const dados = ws.getDataRange().getValues();
    for (let i = 1; i < dados.length; i++) {
       let rem = dados[i][2]; let dest = dados[i][3]; let deveMarcar = false;
       if (setorUser === 'ADMINISTRADOR') {
          if (dest === 'ADMINISTRADOR' && (!remetenteEspecifico || rem === remetenteEspecifico)) deveMarcar = true;
       } else {
          if ((dest === setorUser || dest === 'TODOS') && (!remetenteEspecifico || rem === remetenteEspecifico || dest === 'TODOS')) deveMarcar = true;
       }
       if (deveMarcar) {
          let arrLidas = []; try { arrLidas = JSON.parse(dados[i][5] || "[]"); } catch(e){}
          if (!arrLidas.includes(setorUser)) { arrLidas.push(setorUser); ws.getRange(i + 1, 6).setValue(JSON.stringify(arrLidas)); }
       }
    }
    return { sucesso: true };
  } catch(e) { return { sucesso: false, erro: e.message }; }
}

function apagarHistoricoChat(targetSetor, perfilUser, setorUser) {
  try {
    const ws = setupNotificacoesDB(); const dados = ws.getDataRange().getValues();
    let targetMark = perfilUser === 'ADMIN' ? 'ADMINISTRADOR' : setorUser;

    for (let i = 1; i < dados.length; i++) {
       let rem = dados[i][2]; let dest = dados[i][3]; let afetado = false;
       if (perfilUser === 'ADMIN') {
          if (targetSetor === 'COMUNICADOS GERAIS' && dest === 'TODOS') afetado = true;
          else if ((rem === 'ADMINISTRADOR' && dest === targetSetor) || (rem === targetSetor && dest === 'ADMINISTRADOR')) afetado = true;
       } else {
          if (targetSetor === 'COMUNICADOS GERAIS' && dest === 'TODOS') afetado = true;
          else if (targetSetor === 'ADMINISTRADOR' && ((rem === 'ADMINISTRADOR' && dest === setorUser) || (rem === setorUser && dest === 'ADMINISTRADOR') || dest === 'TODOS')) afetado = true;
       }
       if (afetado) {
          let apagadaStr = dados[i][7] || "[]"; let arrApagada = []; try { arrApagada = JSON.parse(apagadaStr); } catch(e){}
          if (!arrApagada.includes(targetMark)) { arrApagada.push(targetMark); ws.getRange(i + 1, 8).setValue(JSON.stringify(arrApagada)); }
       }
    }
    return { sucesso: true, msg: "Chat ocultado na sua tela com sucesso." };
  } catch(e) { return { sucesso: false, erro: e.message }; }
}


// BUSINESS INTELLIGENCE (BI)

function obterDadosBI(setorUser, perfil) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const wsPedidos = ss.getSheetByName("DB_PEDIDOS");
    const wsItens = ss.getSheetByName("DB_ITENS");
    const wsCatalogo = ss.getSheetByName("CATALOGO");

    const pedidos = wsPedidos.getDataRange().getValues();
    const itens = wsItens.getDataRange().getValues();
    const catalogo = wsCatalogo.getDataRange().getValues();

    let mapCatalogo = {};
    for(let i = 1; i < catalogo.length; i++) { mapCatalogo[String(catalogo[i][0]).replace(/'/g,"").trim()] = catalogo[i][1]; }

    let mesesNomes = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    let evolution = { "Jan":0, "Fev":0, "Mar":0, "Abr":0, "Mai":0, "Jun":0, "Jul":0, "Ago":0, "Set":0, "Out":0, "Nov":0, "Dez":0 };
    let statusCount = { "PENDENTE":0, "APROVADO":0, "REPROVADO":0 };
    let sectorCount = {}; 
    let productCount = {}; 
    let validPedidoIds = [];

    for(let i = 1; i < pedidos.length; i++) {
      let id = pedidos[i][0]; let dataStr = pedidos[i][1]; let setor = pedidos[i][2]; let status = pedidos[i][4];
      if (perfil === 'ADMIN' || setor === setorUser) {
         validPedidoIds.push(id);
         if(statusCount[status] !== undefined) statusCount[status]++;
         let dateObj = new Date(dataStr);
         if (!isNaN(dateObj.getTime())) { let mesIdx = dateObj.getMonth(); evolution[mesesNomes[mesIdx]]++; }
         if (perfil === 'ADMIN') { if(!sectorCount[setor]) sectorCount[setor] = 0; sectorCount[setor]++; }
      }
    }

    for(let i = 1; i < itens.length; i++) {
       let idPed = itens[i][0];
       if (validPedidoIds.includes(idPed)) {
          let idProd = String(itens[i][1]).replace(/'/g, "").trim();
          let qtde = parseInt(itens[i][2]) || 0;
          let desc = mapCatalogo[idProd] || idProd;

          // Ignora itens que foram zerados (recusados pelo admin)
          if (qtde === 0) continue;
          
          // Filtro Inteligente: Ignora produtos categorizados genericamente como "OUTROS"
          let nomeUpper = String(desc).toUpperCase().trim();
          if (nomeUpper === 'OUTROS' || nomeUpper.startsWith('OUTROS (')) continue;

          if(!productCount[desc]) productCount[desc] = 0;
          productCount[desc] += qtde;
       }
    }

    let resEvoLabels = Object.keys(evolution); let resEvoData = Object.values(evolution);
    let resStatusData = [statusCount["APROVADO"], statusCount["PENDENTE"], statusCount["REPROVADO"]];
    let resBarLabels = []; let resBarData = [];

    if (perfil === 'ADMIN') {
       let sortedSectors = Object.keys(sectorCount).sort((a,b) => sectorCount[b] - sectorCount[a]);
       resBarLabels = sortedSectors; resBarData = sortedSectors.map(s => sectorCount[s]);
    } else {
       let sortedProducts = Object.keys(productCount).sort((a,b) => productCount[b] - productCount[a]).slice(0, 5);
       resBarLabels = sortedProducts.map(p => p.length > 20 ? p.substring(0, 20) + "..." : p);
       resBarData = sortedProducts.map(p => productCount[p]);
    }

    let resTopLabels = []; let resTopData = [];
    let limiteGlobal = perfil === 'ADMIN' ? 10 : 5;
    let rankGlobal = Object.keys(productCount).sort((a,b) => productCount[b] - productCount[a]).slice(0, limiteGlobal);
    resTopLabels = rankGlobal.map(p => p.length > 25 ? p.substring(0, 25) + "..." : p);
    resTopData = rankGlobal.map(p => productCount[p]);

    return {
       sucesso: true,
       evolution: { labels: resEvoLabels, data: resEvoData },
       status: { data: resStatusData },
       bar: { labels: resBarLabels, data: resBarData },
       topProducts: { labels: resTopLabels, data: resTopData }
    };

  } catch(e) { return { sucesso: false, erro: e.message }; }
}
