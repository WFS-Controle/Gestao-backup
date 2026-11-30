import { formatDateBr, formatDateTimeBr, makeOrderId } from './dateUtils.js';

function base64ToUint8Array(base64) {
  const clean = String(base64 || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

let cachedMemoryState = null;

function createInitialState() {
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth();
  const prevMonth1 = new Date(curYear, curMonth - 1, 5, 10, 15, 0);
  const prevMonth2 = new Date(curYear, curMonth - 2, 4, 14, 30, 0);
  const curMonthDate1 = new Date(curYear, curMonth, 2, 9, 20, 0);
  const curMonthDate2 = new Date(curYear, curMonth, 3, 11, 45, 0);

  const seededPedidos = [
    {
      id: makeOrderId(prevMonth2),
      dataIso: prevMonth2.toISOString(),
      dataDisplay: formatDateTimeBr(prevMonth2),
      setor: 'GERENCIA',
      gestor: 'CARLOS SILVA',
      status: 'APROVADO',
      motivo: 'Suprimentos Mensais de Escritório e Copa',
      obsAdmin: 'Aprovado integralmente conforme orçamento mensal.',
      obsGestor: '',
      recebimentos: { PACOTE_KALUNGA_COMERCIO_E_INDUSTRIA_PC_104: true },
      linksNf: {},
      reqTotvs: 'REQ-88412'
    },
    {
      id: makeOrderId(prevMonth1),
      dataIso: prevMonth1.toISOString(),
      dataDisplay: formatDateTimeBr(prevMonth1),
      setor: 'SEGURANÇA',
      gestor: 'MARIANA SOUZA',
      status: 'REPROVADO',
      motivo: 'Solicitação Extra de Periféricos',
      obsAdmin: 'Fora da janela padrão; consolidar na próxima requisição mensal.',
      obsGestor: 'Necessidade emergencial para nova estação.',
      recebimentos: {},
      linksNf: {},
      reqTotvs: ''
    },
    {
      id: makeOrderId(curMonthDate1),
      dataIso: curMonthDate1.toISOString(),
      dataDisplay: formatDateTimeBr(curMonthDate1),
      setor: 'GERENCIA',
      gestor: 'CARLOS SILVA',
      status: 'APROVADO',
      motivo: 'Compra Mensal Operacional',
      obsAdmin: 'Liberado para faturamento no TOTVS.',
      obsGestor: 'Aumento de papel A4 devido a auditoria interna.',
      recebimentos: {},
      linksNf: {},
      reqTotvs: 'REQ-90125'
    },
    {
      id: makeOrderId(curMonthDate2),
      dataIso: curMonthDate2.toISOString(),
      dataDisplay: formatDateTimeBr(curMonthDate2),
      setor: 'PASSAGEIROS',
      gestor: 'FERNANDO LIMA',
      status: 'PENDENTE',
      motivo: 'Reposição de Estoque Limpeza e Copa',
      obsAdmin: '',
      obsGestor: '',
      recebimentos: {},
      linksNf: {},
      reqTotvs: ''
    }
  ];

  const seededItens = [
    { idPedido: seededPedidos[0].id, id_produto: 'PAPEL A4 SULFITE 75G (CX C/ 10 RESMAS)', qtde: 4, link: '' },
    { idPedido: seededPedidos[0].id, id_produto: 'CAFE TORRADO E MOIDO 500G', qtde: 10, link: '' },
    { idPedido: seededPedidos[1].id, id_produto: 'TONER IMPRESSORA LASERJET', qtde: 2, link: '' },
    { idPedido: seededPedidos[2].id, id_produto: 'PAPEL A4 SULFITE 75G (CX C/ 10 RESMAS)', qtde: 6, link: '' },
    { idPedido: seededPedidos[2].id, id_produto: 'CANETA ESFEROGRAFICA AZUL', qtde: 3, link: '' },
    { idPedido: seededPedidos[2].id, id_produto: 'COPO DESCARTAVEL 200ML', qtde: 15, link: '' },
    { idPedido: seededPedidos[3].id, id_produto: 'ALCOOL EM GEL 70% 500ML', qtde: 12, link: '' },
    { idPedido: seededPedidos[3].id, id_produto: 'DETERGENTE NEUTRO 500ML', qtde: 20, link: '' },
    { idPedido: seededPedidos[3].id, id_produto: 'SACO DE LIXO 100L REFORCADO', qtde: 8, link: '' }
  ];

  const seededTotvsRows = [
    ['SOLICITANTE', 'DATA', 'SETOR', 'TIPO', '', '', '', '', '', 'REQ', '', '', '', 'PEDIDO', 'ITEM', '', '', 'FORNECEDOR', '', '', '', '', '', '', 'PREVISAO', '', 'STATUS'],
    makeTotvsRow({
      solicitante: 'CARLOS SILVA',
      data: formatDateBr(prevMonth2),
      setor: 'GERENCIA',
      tipo: 'MENSAL',
      req: 'REQ-88412',
      pedido: 'PC-10452',
      item: 'PAPEL A4 SULFITE 75G (CX C/ 10 RESMAS)',
      fornecedor: 'KALUNGA COMERCIO E INDUSTRIA',
      previsao: formatDateBr(new Date(curYear, curMonth - 2, 15)),
      status: 'ENTREGUE'
    }),
    makeTotvsRow({
      solicitante: 'CARLOS SILVA',
      data: formatDateBr(prevMonth2),
      setor: 'GERENCIA',
      tipo: 'MENSAL',
      req: 'REQ-88412',
      pedido: 'PC-10452',
      item: 'CAFE TORRADO E MOIDO 500G',
      fornecedor: 'KALUNGA COMERCIO E INDUSTRIA',
      previsao: formatDateBr(new Date(curYear, curMonth - 2, 15)),
      status: 'ENTREGUE'
    }),
    makeTotvsRow({
      solicitante: 'CARLOS SILVA',
      data: formatDateBr(curMonthDate1),
      setor: 'GERENCIA',
      tipo: 'MENSAL',
      req: 'REQ-90125',
      pedido: 'PC-20911',
      item: 'PAPEL A4 SULFITE 75G (CX C/ 10 RESMAS)',
      fornecedor: 'GIMBA SUPRIMENTOS CORPORATIVOS',
      previsao: formatDateBr(new Date(curYear, curMonth, 12)),
      status: 'ENTREGUE'
    }),
    makeTotvsRow({
      solicitante: 'CARLOS SILVA',
      data: formatDateBr(curMonthDate1),
      setor: 'GERENCIA',
      tipo: 'MENSAL',
      req: 'REQ-90125',
      pedido: 'PC-20911',
      item: 'CANETA ESFEROGRAFICA AZUL',
      fornecedor: 'GIMBA SUPRIMENTOS CORPORATIVOS',
      previsao: formatDateBr(new Date(curYear, curMonth, 12)),
      status: 'ENTREGUE'
    }),
    makeTotvsRow({
      solicitante: 'CARLOS SILVA',
      data: formatDateBr(curMonthDate1),
      setor: 'GERENCIA',
      tipo: 'MENSAL',
      req: 'REQ-90125',
      pedido: 'PC-20914',
      item: 'COPO DESCARTAVEL 200ML',
      fornecedor: 'CASA LIMPA DISTRIBUIDORA',
      previsao: formatDateBr(new Date(curYear, curMonth, 18)),
      status: 'EM ABERTO'
    })
  ];

  const notifDate = new Date(curYear, curMonth, 1, 8, 30, 0);

  return {
    config: {
      AUTO_MODE: 'false',
      MANUAL_START: '',
      MANUAL_END: '',
      ADMIN_HASH: ''
    },
    pedidos: seededPedidos,
    itens: seededItens,
    totvsRows: seededTotvsRows,
    notificacoes: [
      {
        rowIndex: 2,
        id: 'MSG-1',
        dataIso: notifDate.toISOString(),
        dataDisplay: formatDateTimeBr(notifDate),
        remetente: 'ADMINISTRADOR',
        destinatario: 'TODOS',
        mensagem: 'Janela de compras mensal aberta! Enviem suas requisições com justificativa caso haja aumento de consumo.',
        lidaPor: [],
        tipo: 'AVISO',
        apagadaPor: []
      }
    ],
    nfFiles: new Map()
  };
}

function getMemoryState() {
  if (!cachedMemoryState) {
    cachedMemoryState = createInitialState();
  }
  return cachedMemoryState;
}

const CATALOGO = [
  ['PAPEL A4 SULFITE 75G (CX C/ 10 RESMAS)', 'CX', 'CX'],
  ['CANETA ESFEROGRAFICA AZUL', 'CX', 'CX'],
  ['TONER IMPRESSORA LASERJET', 'UNI', 'UNI'],
  ['CAFE TORRADO E MOIDO 500G', 'PCT', 'PCT'],
  ['COPO DESCARTAVEL 200ML', 'PCT', 'PCT'],
  ['ALCOOL EM GEL 70% 500ML', 'UNI', 'UNI'],
  ['DETERGENTE NEUTRO 500ML', 'UNI', 'UNI'],
  ['PAPEL TOALHA INTERFOLHADO', 'PCT', 'PCT'],
  ['FITA ADESIVA TRANSPARENTE 48X50', 'RL', 'RL'],
  ['LUVA NITRILICA PROCEDIMENTO', 'CX', 'CX'],
  ['SACO DE LIXO 100L REFORCADO', 'PCT', 'PCT'],
  ['ETIQUETA TERMICA ADESIVA', 'RL', 'RL']
];

function makeTotvsRow({ solicitante, data, setor, tipo, req, pedido, item, fornecedor, previsao, status }) {
  const row = new Array(27).fill('');
  row[0] = solicitante;
  row[1] = data;
  row[2] = setor;
  row[3] = tipo;
  row[9] = req;
  row[13] = pedido;
  row[14] = item;
  row[17] = fornecedor;
  row[24] = previsao;
  row[26] = status;
  return row;
}

export function createMemoryStore(env) {
  const state = getMemoryState();
  if (env && env.AUTO_MODE && state.config.AUTO_MODE === 'false') {
    state.config.AUTO_MODE = String(env.AUTO_MODE);
  }
  if (env && env.MANUAL_START && !state.config.MANUAL_START) {
    state.config.MANUAL_START = String(env.MANUAL_START);
  }
  if (env && env.MANUAL_END && !state.config.MANUAL_END) {
    state.config.MANUAL_END = String(env.MANUAL_END);
  }

  return {
    mode: 'in-memory',
    async getConfig() {
      return { ...state.config };
    },
    async setConfig(partial) {
      Object.assign(state.config, partial);
    },
    async getCatalogo() {
      return CATALOGO.map((r) => [...r]);
    },
    async getPedidos() {
      return state.pedidos.map((p, idx) => ({
        ...p,
        rowIndex: idx + 2,
        recebimentos: { ...(p.recebimentos || {}) },
        linksNf: { ...(p.linksNf || {}) }
      }));
    },
    async getItens() {
      return state.itens.map((it, idx) => ({ ...it, rowIndex: idx + 2 }));
    },
    async appendPedido(pedidoObj, itensArr) {
      state.pedidos.push({
        id: pedidoObj.id,
        dataIso: pedidoObj.dataIso,
        dataDisplay: formatDateTimeBr(pedidoObj.dataIso),
        setor: pedidoObj.setor,
        gestor: pedidoObj.gestor,
        status: pedidoObj.status,
        motivo: pedidoObj.motivo,
        obsAdmin: pedidoObj.obsAdmin || '',
        obsGestor: pedidoObj.obsGestor || '',
        recebimentos: pedidoObj.recebimentos || {},
        linksNf: pedidoObj.linksNf || {},
        reqTotvs: pedidoObj.reqTotvs || ''
      });
      for (const it of itensArr || []) {
        state.itens.push({
          idPedido: pedidoObj.id,
          id_produto: String(it.id_produto || '').replace(/'/g, '').trim(),
          qtde: Number(it.qtde) || 0,
          link: it.link || ''
        });
      }
    },
    async updatePedidoAndReplaceItens(idPedido, setorFilter, updates, newItensArr) {
      const p = state.pedidos.find(
        (x) => String(x.id) === String(idPedido) && (!setorFilter || x.setor === setorFilter)
      );
      if (!p) return false;
      Object.assign(p, updates);
      if (Array.isArray(newItensArr)) {
        for (let i = state.itens.length - 1; i >= 0; i--) {
          if (String(state.itens[i].idPedido) === String(idPedido)) {
            state.itens.splice(i, 1);
          }
        }
        for (const it of newItensArr) {
          state.itens.push({
            idPedido,
            id_produto: String(it.id_produto || '').replace(/'/g, '').trim(),
            qtde: Number(it.qtde) || 0,
            link: it.link || ''
          });
        }
      }
      return true;
    },
    async deletePedidoAndItens(idPedido, setorUser) {
      const idx = state.pedidos.findIndex(
        (p) => String(p.id) === String(idPedido) && p.setor === setorUser && p.status === 'PENDENTE'
      );
      if (idx === -1) return false;
      state.pedidos.splice(idx, 1);
      for (let i = state.itens.length - 1; i >= 0; i--) {
        if (String(state.itens[i].idPedido) === String(idPedido)) {
          state.itens.splice(i, 1);
        }
      }
      return true;
    },
    async updatePedidoField(idPedido, field, value) {
      const p = state.pedidos.find((x) => String(x.id) === String(idPedido));
      if (!p) return false;
      p[field] = value;
      return true;
    },
    async getTotvsProcessRows() {
      return state.totvsRows;
    },
    async uploadNfFile(idPedido, chavePacote, base64Data, fileName, mimeType) {
      const p = state.pedidos.find((x) => String(x.id) === String(idPedido));
      if (!p) throw new Error('Pedido não encontrado.');
      const cleanChave = String(chavePacote).replace(/[^a-zA-Z0-9]/g, '_');
      const fileId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const safeName = `${idPedido}_${cleanChave}_${String(fileName || 'nota_fiscal.pdf').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      state.nfFiles.set(fileId, {
        bytes: base64ToUint8Array(base64Data),
        mimeType: mimeType || 'application/pdf',
        fileName: safeName
      });
      const url = `/api/nf/${fileId}`;
      p.linksNf = { ...(p.linksNf || {}), [chavePacote]: url };
      return { url, fileId };
    },
    async getNfFile(fileId) {
      return state.nfFiles.get(fileId) || null;
    },
    async getNotificacoes() {
      return state.notificacoes.map((n, idx) => ({
        ...n,
        rowIndex: idx + 2,
        lidaPor: [...(n.lidaPor || [])],
        apagadaPor: [...(n.apagadaPor || [])]
      }));
    },
    async appendNotificacao(n) {
      state.notificacoes.push({
        rowIndex: state.notificacoes.length + 2,
        id: n.id,
        dataIso: n.dataIso,
        dataDisplay: formatDateTimeBr(n.dataIso),
        remetente: n.remetente,
        destinatario: n.destinatario,
        mensagem: n.mensagem,
        lidaPor: [...(n.lidaPor || [])],
        tipo: n.tipo || 'AVISO',
        apagadaPor: [...(n.apagadaPor || [])]
      });
    },
    async updateNotificacoesJson(updates) {
      for (const u of updates) {
        const item = state.notificacoes.find((n, idx) => idx + 2 === u.rowIndex || n.id === u.id);
        if (item) {
          item[u.field] = [...u.value];
        }
      }
    }
  };
}
