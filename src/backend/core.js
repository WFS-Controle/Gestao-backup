import {
  constantTimeEqual,
  extractBearerToken,
  hashPassword,
  signToken,
  verifyPasswordHash,
  verifyToken
} from './auth.js';
import {
  ajustarParaDiaUtil,
  formatDateBr,
  formatDateIso,
  getSaoPauloParts,
  getSaoPauloTodayParts,
  makeOrderId,
  parseBrOrIsoDate
} from './dateUtils.js';
import { createGoogleSheetsStore, isGoogleSheetsConfigured } from './googleSheetsStore.js';
import { createMemoryStore } from './memoryStore.js';

const DEFAULT_SETORES = [
  'GERENCIA', 'SEGURANÇA', 'PASSAGEIROS', 'CEOP WIDE', 'CEOP 310',
  'CANAL', 'RAMPA NARROW', 'RAMPA WIDE', 'CARGAS', 'LIMPEZA', 'ESTEIRA', 'CML'
];

function getSetoresList(env) {
  if (env && env.SETORES_JSON) {
    try {
      const parsed = JSON.parse(env.SETORES_JSON);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((s) => String(s).trim()).filter(Boolean);
      }
    } catch {
      // Fallback below
    }
  }
  if (env && env.LISTA_SETORES) {
    const arr = String(env.LISTA_SETORES).split(',').map((s) => s.trim()).filter(Boolean);
    if (arr.length > 0) return arr;
  }
  return DEFAULT_SETORES;
}

function getStore(env) {
  return isGoogleSheetsConfigured(env) ? createGoogleSheetsStore(env) : createMemoryStore(env);
}

function isSafeHttpUrl(raw) {
  if (!raw) return true;
  const s = String(raw).trim();
  if (!s) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

async function signNfLinkIfLocal(link, env) {
  if (!link || typeof link !== 'string') return '';
  if (link.startsWith('/api/nf/')) {
    const fileId = link.slice('/api/nf/'.length).split('?')[0];
    const token = await signToken({ scope: 'nf-read', fileId }, env, 3600);
    return `/api/nf/${encodeURIComponent(fileId)}?token=${encodeURIComponent(token)}`;
  }
  return link;
}

function buildCatalogMap(catalogoRows) {
  const mapa = {};
  for (const row of catalogoRows) {
    const nomeProduto = String(row[0] || '').replace(/'/g, '').trim();
    const unidade = row[2] ? String(row[2]).trim() : (row[1] ? String(row[1]).trim() : '');
    if (nomeProduto) {
      mapa[nomeProduto] = unidade ? `${nomeProduto} (${unidade})` : nomeProduto;
    }
  }
  return mapa;
}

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
  const cfg = await store.getConfig();
  const isAuto = cfg.AUTO_MODE === 'true';
  const today = getSaoPauloTodayParts();
  let dataInicio = '';
  let dataFim = '';

  if (isAuto) {
    dataInicio = formatDateIso(ajustarParaDiaUtil(today.year, today.monthZero, 1));
    dataFim = formatDateIso(ajustarParaDiaUtil(today.year, today.monthZero, 10));
  } else {
    dataInicio = cfg.MANUAL_START || '';
    dataFim = cfg.MANUAL_END || '';
  }

  let isLocked = false;
  if (dataInicio && dataFim) {
    isLocked = today.isoToday < dataInicio || today.isoToday > dataFim;
  } else if (!isAuto) {
    isLocked = false;
  }

  return { inicio: dataInicio, fim: dataFim, isLocked, isAuto };
}

export async function handleRpcRequest({ fnName, args = [], authHeader, env }) {
  const store = getStore(env);
  const setores = getSetoresList(env);

  // -------------------------------------------------------------------------
  // Public authentication & bootstrap endpoints
  // -------------------------------------------------------------------------
  if (fnName === 'getListaSetores') {
    return { status: 200, result: setores.concat(['ADMINISTRADOR']) };
  }

  if (fnName === 'getAuthStatus') {
    const cfg = await store.getConfig();
    const adminConfigured = Boolean(
      (env && env.ADMIN_PASSWORD) || (cfg && cfg.ADMIN_HASH)
    );
    return {
      status: 200,
      result: { adminConfigured, storageMode: store.mode }
    };
  }

  if (fnName === 'configurarAdminInicial') {
    const [novaSenha] = args;
    if (env && env.ADMIN_PASSWORD) {
      return { status: 200, result: { erro: 'A senha do administrador já está definida nas variáveis de ambiente.' } };
    }
    const cfg = await store.getConfig();
    if (cfg.ADMIN_HASH) {
      return { status: 200, result: { erro: 'Administrador já configurado.' } };
    }
    const pw = String(novaSenha || '').trim();
    if (pw.length < 6) {
      return { status: 200, result: { erro: 'A senha inicial deve ter pelo menos 6 caracteres.' } };
    }
    const hash = await hashPassword(pw);
    await store.setConfig({ ADMIN_HASH: hash });
    const sessionUser = { perfil: 'ADMIN', setor: 'VISÃO GLOBAL', usuario: 'ADMINISTRADOR' };
    const token = await signToken(sessionUser, env);
    return { status: 200, result: { sucesso: true, token, ...sessionUser } };
  }

  if (fnName === 'tentarLogin') {
    const [setor, nome, senha] = args;
    if (setor === 'ADMINISTRADOR') {
      const envPass = env && env.ADMIN_PASSWORD ? String(env.ADMIN_PASSWORD) : '';
      const cfg = await store.getConfig();
      if (envPass) {
        if (!constantTimeEqual(String(senha || ''), envPass)) {
          return { status: 200, result: { erro: 'Senha incorreta.' } };
        }
      } else if (cfg.ADMIN_HASH) {
        const ok = await verifyPasswordHash(String(senha || ''), cfg.ADMIN_HASH);
        if (!ok) {
          return { status: 200, result: { erro: 'Senha incorreta.' } };
        }
      } else {
        return {
          status: 200,
          result: {
            erro: 'Defina a senha inicial do Administrador para o primeiro acesso.',
            needsSetup: true
          }
        };
      }
      const sessionUser = { perfil: 'ADMIN', setor: 'VISÃO GLOBAL', usuario: 'ADMINISTRADOR' };
      const token = await signToken(sessionUser, env);
      return { status: 200, result: { sucesso: true, token, ...sessionUser } };
    }

    if (!setores.includes(setor)) {
      return { status: 200, result: { erro: 'Setor inválido.' } };
    }
    if (!nome || String(nome).trim().length < 3) {
      return { status: 200, result: { erro: 'Digite seu nome completo.' } };
    }
    const sessionUser = {
      perfil: 'FOCAL',
      setor,
      usuario: String(nome).trim().toUpperCase()
    };
    const token = await signToken(sessionUser, env);
    return { status: 200, result: { sucesso: true, token, ...sessionUser } };
  }

  // -------------------------------------------------------------------------
  // Protected endpoints — verify signed session token
  // -------------------------------------------------------------------------
  const token = extractBearerToken(authHeader);
  const session = await verifyToken(token, env);
  if (!session || !session.perfil) {
    return { status: 401, error: 'Sessão expirada ou não autenticada.' };
  }

  const isAdmin = session.perfil === 'ADMIN';

  if (fnName === 'getPrazoSistema') {
    return { status: 200, result: await computePrazoSistema(store) };
  }

  if (fnName === 'setPrazoSistema') {
    if (!isAdmin) return { status: 403, error: 'Acesso restrito ao Administrador.' };
    const [ini, fim, isAuto] = args;
    await store.setConfig({
      AUTO_MODE: isAuto ? 'true' : 'false',
      MANUAL_START: ini ? String(ini) : '',
      MANUAL_END: fim ? String(fim) : ''
    });
    return { status: 200, result: 'Configuração salva com sucesso!' };
  }

  if (fnName === 'obterCatalogo') {
    try {
      const dados = await store.getCatalogo();
      return { status: 200, result: { sucesso: true, dados } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'salvarNovoPedido') {
    try {
      const [dadosPedido] = args;
      const prazo = await computePrazoSistema(store);
      if (prazo.isLocked && !isAdmin) {
        return { status: 200, result: { sucesso: false, erro: 'SISTEMA FECHADO!' } };
      }
      if (!dadosPedido || !String(dadosPedido.motivo || '').trim()) {
        return { status: 200, result: { sucesso: false, erro: 'Motivo obrigatório.' } };
      }
      const itensRaw = Array.isArray(dadosPedido.itens) ? dadosPedido.itens : [];
      if (itensRaw.length === 0) {
        return { status: 200, result: { sucesso: false, erro: 'Adicione ao menos um item.' } };
      }
      for (const it of itensRaw) {
        if (it.link && !isSafeHttpUrl(it.link)) {
          return { status: 200, result: { sucesso: false, erro: 'Link de referência inválido (use http/https).' } };
        }
      }

      const targetSetor = isAdmin && dadosPedido.setor && setores.includes(dadosPedido.setor)
        ? dadosPedido.setor
        : session.setor;

      const agora = new Date();
      let idPedido = makeOrderId(agora);
      const existing = await store.getPedidos();
      if (existing.some((p) => p.id === idPedido)) {
        idPedido = `${idPedido}-${Math.floor(Math.random() * 900 + 100)}`;
      }

      const cleanItens = itensRaw.map((item) => ({
        id_produto: String(item.id_produto || '').replace(/'/g, '').trim(),
        qtde: Math.max(1, parseInt(item.qtde, 10) || 1),
        link: String(item.link || '').trim()
      }));

      await store.appendPedido(
        {
          id: idPedido,
          dataIso: agora.toISOString(),
          setor: targetSetor,
          gestor: session.usuario,
          status: 'PENDENTE',
          motivo: String(dadosPedido.motivo).trim(),
          obsAdmin: '',
          obsGestor: String(dadosPedido.obsGestor || '').trim(),
          recebimentos: {},
          linksNf: {},
          reqTotvs: ''
        },
        cleanItens
      );

      return { status: 200, result: { sucesso: true, idGerado: idPedido } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'excluirPedidoFocal') {
    try {
      const [idPedido] = args;
      const prazo = await computePrazoSistema(store);
      if (prazo.isLocked) {
        return { status: 200, result: { sucesso: false, erro: 'A Janela de Compras já está fechada.' } };
      }
      const deleted = await store.deletePedidoAndItens(idPedido, session.setor);
      if (!deleted) {
        return { status: 200, result: { sucesso: false, erro: 'Pedido não encontrado ou não pode ser excluído.' } };
      }
      return { status: 200, result: { sucesso: true, msg: 'Pedido cancelado com sucesso.' } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'atualizarPedidoFocal') {
    try {
      const [dadosPedido] = args;
      const prazo = await computePrazoSistema(store);
      if (prazo.isLocked) {
        return { status: 200, result: { sucesso: false, erro: 'A Janela de Compras já está fechada!' } };
      }
      const itensRaw = Array.isArray(dadosPedido?.itens) ? dadosPedido.itens : [];
      if (itensRaw.length === 0) {
        return { status: 200, result: { sucesso: false, erro: 'Adicione ao menos um item.' } };
      }
      for (const it of itensRaw) {
        if (it.link && !isSafeHttpUrl(it.link)) {
          return { status: 200, result: { sucesso: false, erro: 'Link de referência inválido (use http/https).' } };
        }
      }
      const cleanItens = itensRaw.map((item) => ({
        id_produto: String(item.id_produto || '').replace(/'/g, '').trim(),
        qtde: Math.max(1, parseInt(item.qtde, 10) || 1),
        link: String(item.link || '').trim()
      }));

      const ok = await store.updatePedidoAndReplaceItens(
        dadosPedido.idPedido,
        session.setor,
        {
          motivo: String(dadosPedido.motivo || '').trim(),
          obsGestor: String(dadosPedido.obsGestor || '').trim()
        },
        cleanItens
      );
      if (!ok) {
        return { status: 200, result: { sucesso: false, erro: 'Pedido não encontrado ou sem permissão.' } };
      }
      return { status: 200, result: { sucesso: true, msg: 'Pedido atualizado com sucesso!' } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'obterMeusPedidos') {
    try {
      const pedidos = await store.getPedidos();
      const meusPedidos = pedidos
        .filter((row) => isAdmin || row.setor === session.setor)
        .map((row) => ({
          id: row.id,
          reqTotvs: String(row.reqTotvs || '').trim(),
          data: row.dataDisplay,
          setor: row.setor,
          gestor: String(row.gestor || ''),
          motivo: row.motivo,
          status: row.status,
          obsAdmin: row.obsAdmin || '',
          obsGestor: row.obsGestor || ''
        }))
        .reverse();
      const systemInfo = await computePrazoSistema(store);
      return { status: 200, result: { sucesso: true, dados: meusPedidos, system: systemInfo } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'obterDetalhesPedido') {
    try {
      const [idPedido] = args;
      const pedidos = await store.getPedidos();
      const pedido = pedidos.find((p) => String(p.id) === String(idPedido));
      if (!pedido) return { status: 200, result: { sucesso: false, erro: 'Pedido não encontrado.' } };
      if (!isAdmin && pedido.setor !== session.setor) {
        return { status: 403, error: 'Sem permissão para visualizar este pedido.' };
      }
      const [catalogoRows, itens] = await Promise.all([store.getCatalogo(), store.getItens()]);
      const mapaCatalogo = buildCatalogMap(catalogoRows);
      const itensEncontrados = itens
        .filter((it) => String(it.idPedido) === String(idPedido))
        .map((it) => formatarItem(it, mapaCatalogo));
      return { status: 200, result: { sucesso: true, dados: itensEncontrados } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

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
    try {
      const targetSetor = session.setor;
      const pedidos = await store.getPedidos();
      let ultimo = null;
      for (let i = pedidos.length - 1; i >= 0; i--) {
        if (pedidos[i].setor === targetSetor) {
          ultimo = pedidos[i];
          break;
        }
      }
      if (!ultimo) return { status: 200, result: { sucesso: false } };

      const meses = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
      ];
      const parts = getSaoPauloParts(ultimo.dataIso || parseBrOrIsoDate(ultimo.dataDisplay));
      const mesNome = parts ? meses[Number(parts.month) - 1] : 'Mês Anterior';

      const [catalogoRows, itensAll] = await Promise.all([store.getCatalogo(), store.getItens()]);
      const mapaCatalogo = buildCatalogMap(catalogoRows);
      const itens = itensAll
        .filter((it) => String(it.idPedido) === String(ultimo.id))
        .map((it) => {
          const nomeSalvo = String(it.id_produto).replace(/'/g, '').trim();
          return {
            id_produto: nomeSalvo,
            descricao: mapaCatalogo[nomeSalvo] || nomeSalvo,
            qtde: it.qtde,
            link: it.link || ''
          };
        });
      return { status: 200, result: { sucesso: true, mes: mesNome, itens } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'processarDecisaoAdmin') {
    if (!isAdmin) return { status: 403, error: 'Acesso restrito ao Administrador.' };
    try {
      const [payload] = args;
      const statusFinal = payload.acao === 'REPROVAR' ? 'REPROVADO' : String(payload.acao || '');
      if (statusFinal !== 'APROVADO' && statusFinal !== 'REPROVADO') {
        return { status: 200, result: { sucesso: false, erro: 'Ação inválida.' } };
      }

      const newItens = statusFinal === 'APROVADO' && Array.isArray(payload.itensAtualizados)
        ? payload.itensAtualizados.map((item) => ({
            id_produto: String(item.id_produto || '').replace(/'/g, '').trim(),
            qtde: Math.max(0, parseInt(item.qtde, 10) || 0),
            link: String(item.link || '').trim()
          }))
        : null;

      // Aprovar com lista vazia apagaria todos os itens do pedido
      if (statusFinal === 'APROVADO' && (!newItens || newItens.length === 0)) {
        return { status: 200, result: { sucesso: false, erro: 'Lista de itens vazia. Reabra o pedido antes de aprovar.' } };
      }

      const ok = await store.updatePedidoAndReplaceItens(
        payload.idPedido,
        null,
        {
          status: statusFinal,
          obsAdmin: String(payload.justificativa || '').trim()
        },
        newItens
      );
      if (!ok) {
        return { status: 200, result: { sucesso: false, erro: 'Pedido não encontrado.' } };
      }
      return { status: 200, result: { sucesso: true, msg: 'Pedido processado!' } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'buscarTimelineTOTVS') {
    try {
      const [idPedido] = args;
      const pedidos = await store.getPedidos();
      const meuPedido = pedidos.find((p) => String(p.id) === String(idPedido));
      if (!meuPedido) return { status: 200, result: { sucesso: false, msg: 'Pedido local não encontrado.' } };
      if (!isAdmin && meuPedido.setor !== session.setor) {
        return { status: 403, error: 'Sem permissão para visualizar este rastreio.' };
      }

      if (meuPedido.status === 'REPROVADO' || meuPedido.status === 'REPROVAR') {
        return { status: 200, result: { sucesso: true, pacotes: [], currentStep: 0, msg: 'Pedido Reprovado.' } };
      }
      if (meuPedido.status !== 'APROVADO') {
        return { status: 200, result: { sucesso: true, pacotes: [], currentStep: 1, msg: 'Aguardando aprovação.' } };
      }

      let dadosExt = null;
      try {
        dadosExt = await store.getTotvsProcessRows();
      } catch (e) {
        return { status: 200, result: { sucesso: false, msg: `Erro CADIM: ${e.message}` } };
      }

      if (!dadosExt) {
        return {
          status: 200,
          result: {
            sucesso: true,
            pacotes: [],
            requisicao: meuPedido.reqTotvs || '',
            currentStep: 2,
            msg: 'Aprovado. Aguardando o TOTVS.'
          }
        };
      }

      const pedidoDate = parseBrOrIsoDate(meuPedido.dataIso || meuPedido.dataDisplay);
      const pedidoParts = pedidoDate ? getSaoPauloParts(pedidoDate) : null;
      const mesLocal = pedidoParts ? Number(pedidoParts.month) - 1 : -1;
      const anoLocal = pedidoParts ? Number(pedidoParts.year) : -1;
      const gestorPrimeiroNome = String(meuPedido.gestor || '').toUpperCase().trim().split(' ')[0];
      const setorPedidoUpper = String(meuPedido.setor || '').toUpperCase().trim();

      let numRequisicaoEncontrado = meuPedido.reqTotvs || null;
      if (!numRequisicaoEncontrado) {
        for (let i = 1; i < dadosExt.length; i++) {
          const row = dadosExt[i];
          const solEx = String(row[0] || '').toUpperCase().trim();
          const dataEx = parseBrOrIsoDate(row[1]);
          const setorEx = String(row[2] || '').toUpperCase().trim();
          const tipoEx = String(row[3] || '').toUpperCase().trim();
          if (tipoEx === 'MENSAL' && setorEx === setorPedidoUpper && solEx.includes(gestorPrimeiroNome)) {
            const exParts = dataEx ? getSaoPauloParts(dataEx) : null;
            if (exParts && Number(exParts.month) - 1 === mesLocal && Number(exParts.year) === anoLocal) {
              numRequisicaoEncontrado = String(row[9] || '').trim();
              break;
            }
          }
        }
        if (numRequisicaoEncontrado) {
          await store.updatePedidoField(meuPedido.id, 'reqTotvs', numRequisicaoEncontrado);
        }
      }

      if (!numRequisicaoEncontrado) {
        return {
          status: 200,
          result: { sucesso: true, pacotes: [], requisicao: '', currentStep: 2, msg: 'Aprovado. Aguardando o TOTVS.' }
        };
      }

      let stepProgresso = 3;
      const pacotes = [];
      let temPedidoFornecedor = false;
      let todosEntregues = true;
      const objRecebimentos = meuPedido.recebimentos || {};
      const objLinksNF = meuPedido.linksNf || {};

      for (let i = 1; i < dadosExt.length; i++) {
        const row = dadosExt[i];
        if (String(row[9] || '').trim() === numRequisicaoEncontrado) {
          const forn = row[17] ? String(row[17]).trim() : 'Em Cotação';
          const numPed = row[13] ? String(row[13]).trim() : 'Aguardando';
          const parsedPrev = parseBrOrIsoDate(row[24]);
          const prev = parsedPrev ? formatDateBr(parsedPrev) : (row[24] ? String(row[24]) : 'Sem Previsão');
          const stat = row[26] ? String(row[26]).trim() : 'EM ABERTO';
          const chaveUnica = `PACOTE_${forn}_${numPed}`.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 40);
          const descItem = String(row[14] || 'Item Indefinido').trim();

          let pacoteExistente = pacotes.find((p) => p.chave === chaveUnica);
          if (!pacoteExistente) {
            const recManual = Boolean(objRecebimentos[chaveUnica]);
            const rawLnk = objLinksNF[chaveUnica] || '';
            const lnkNF = await signNfLinkIfLocal(rawLnk, env);
            if (numPed !== 'Aguardando') temPedidoFornecedor = true;
            if ((stat.includes('ABERTO') || stat === '') && !recManual) todosEntregues = false;
            pacotes.push({
              chave: chaveUnica,
              fornecedor: forn,
              pedidoTotvs: numPed,
              previsao: prev,
              status: stat,
              recebidoManual: recManual,
              linkNf: lnkNF,
              itensDaLista: [descItem]
            });
          } else if (!pacoteExistente.itensDaLista.includes(descItem)) {
            pacoteExistente.itensDaLista.push(descItem);
          }
        }
      }

      if (temPedidoFornecedor) stepProgresso = 4;
      if (temPedidoFornecedor && todosEntregues && pacotes.length > 0) stepProgresso = 5;

      return {
        status: 200,
        result: {
          sucesso: true,
          pacotes,
          requisicao: numRequisicaoEncontrado,
          currentStep: stepProgresso,
          msg: 'Dados carregados.'
        }
      };
    } catch (e) {
      return { status: 200, result: { sucesso: false, msg: `Erro: ${e.message}` } };
    }
  }

  if (fnName === 'forcarRecebimentoManual') {
    try {
      const [idPedido, chavePacote] = args;
      const pedidos = await store.getPedidos();
      const pedido = pedidos.find((p) => String(p.id) === String(idPedido));
      if (!pedido) return { status: 200, result: { sucesso: false, erro: 'Pedido não encontrado.' } };
      if (!isAdmin && pedido.setor !== session.setor) {
        return { status: 403, error: 'Sem permissão para alterar este pedido.' };
      }
      const nextRecebimentos = { ...(pedido.recebimentos || {}), [String(chavePacote)]: true };
      await store.updatePedidoField(idPedido, 'recebimentos', nextRecebimentos);
      return { status: 200, result: { sucesso: true } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'salvarArquivoNF') {
    try {
      const [idPedido, chavePacote, base64Data, fileName, mimeType] = args;
      const pedidos = await store.getPedidos();
      const pedido = pedidos.find((p) => String(p.id) === String(idPedido));
      if (!pedido) return { status: 200, result: { sucesso: false, erro: 'Pedido não encontrado.' } };
      if (!isAdmin && pedido.setor !== session.setor) {
        return { status: 403, error: 'Sem permissão para anexar NF neste pedido.' };
      }

      const allowedTypes = ['application/pdf', 'image/png', 'image/jpeg'];
      const cleanMime = allowedTypes.includes(mimeType) ? mimeType : 'application/pdf';
      const b64 = String(base64Data || '');
      if (!b64 || b64.length > 14 * 1024 * 1024) {
        return { status: 200, result: { sucesso: false, erro: 'Arquivo inválido ou excede 10MB.' } };
      }

      const res = await store.uploadNfFile(idPedido, String(chavePacote), b64, fileName, cleanMime);
      const signedUrl = await signNfLinkIfLocal(res.url, env);
      return { status: 200, result: { sucesso: true, url: signedUrl } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'listarTodasNotasFiscais') {
    if (!isAdmin) return { status: 403, error: 'Acesso restrito ao Administrador.' };
    try {
      const pedidos = await store.getPedidos();
      const nfs = [];
      for (const p of pedidos) {
        const reqTotvs = String(p.reqTotvs || '').trim();
        const displayId = reqTotvs !== '' ? `REQ: ${reqTotvs}` : p.id;
        const objLinks = p.linksNf || {};
        for (const chave of Object.keys(objLinks)) {
          const nomeLimpo = chave.replace('PACOTE_', '').replace('_', ' | Pedido TOTVS: ');
          nfs.push({
            idDisplay: displayId,
            data: formatDateBr(p.dataIso || parseBrOrIsoDate(p.dataDisplay) || new Date()),
            setor: p.setor,
            gestor: p.gestor,
            pacote: nomeLimpo,
            link: await signNfLinkIfLocal(objLinks[chave], env)
          });
        }
      }
      return { status: 200, result: { sucesso: true, dados: nfs.reverse() } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'contarNFsTotais') {
    if (!isAdmin) return { status: 403, error: 'Acesso restrito ao Administrador.' };
    try {
      const pedidos = await store.getPedidos();
      let count = 0;
      for (const p of pedidos) {
        count += Object.keys(p.linksNf || {}).length;
      }
      return { status: 200, result: count };
    } catch {
      return { status: 200, result: 0 };
    }
  }

  if (fnName === 'enviarNotificacao') {
    try {
      const [_remetenteIgnorado, destinatario, mensagem, tipo] = args;
      const remetenteSeguro = isAdmin ? 'ADMINISTRADOR' : session.setor;
      const destSeguro = isAdmin ? String(destinatario || 'TODOS') : 'ADMINISTRADOR';
      const msg = String(mensagem || '').trim();
      if (!msg) return { status: 200, result: { sucesso: false, erro: 'Mensagem vazia.' } };
      await store.appendNotificacao({
        id: `MSG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        dataIso: new Date().toISOString(),
        remetente: remetenteSeguro,
        destinatario: destSeguro,
        mensagem: msg,
        lidaPor: [],
        tipo: String(tipo || 'AVISO'),
        apagadaPor: []
      });
      return { status: 200, result: { sucesso: true } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'obterNotificacoes') {
    try {
      const all = await store.getNotificacoes();
      const targetMark = isAdmin ? 'ADMINISTRADOR' : session.setor;
      const mensagens = [];
      let naoLidas = 0;

      for (const n of all) {
        if ((n.apagadaPor || []).includes(targetMark)) continue;
        let isRelevant = false;
        let isUnread = false;

        if (isAdmin) {
          isRelevant = true;
          if (n.destinatario === 'ADMINISTRADOR' && !(n.lidaPor || []).includes(targetMark)) {
            isUnread = true;
          }
        } else if (
          n.destinatario === session.setor ||
          n.destinatario === 'TODOS' ||
          n.remetente === session.setor
        ) {
          isRelevant = true;
          if (
            (n.destinatario === session.setor || n.destinatario === 'TODOS') &&
            !(n.lidaPor || []).includes(targetMark)
          ) {
            isUnread = true;
          }
        }

        if (isRelevant) {
          mensagens.push({
            id: n.id,
            data: n.dataDisplay,
            remetente: n.remetente,
            destinatario: n.destinatario,
            mensagem: n.mensagem,
            lida: (n.lidaPor || []).includes(targetMark),
            tipo: n.tipo
          });
          if (isUnread) naoLidas++;
        }
      }

      return { status: 200, result: { sucesso: true, dados: mensagens, naoLidas } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'marcarNotificacoesComoLidas') {
    try {
      const [_setorIgnorado, remetenteEspecifico] = args;
      const targetMark = isAdmin ? 'ADMINISTRADOR' : session.setor;
      const all = await store.getNotificacoes();
      const updates = [];

      for (const n of all) {
        let deveMarcar = false;
        if (targetMark === 'ADMINISTRADOR') {
          if (n.destinatario === 'ADMINISTRADOR' && (!remetenteEspecifico || n.remetente === remetenteEspecifico)) {
            deveMarcar = true;
          }
        } else if (
          (n.destinatario === targetMark || n.destinatario === 'TODOS') &&
          (!remetenteEspecifico || n.remetente === remetenteEspecifico || n.destinatario === 'TODOS')
        ) {
          deveMarcar = true;
        }
        if (deveMarcar && !(n.lidaPor || []).includes(targetMark)) {
          updates.push({
            rowIndex: n.rowIndex,
            id: n.id,
            field: 'lidaPor',
            value: [...(n.lidaPor || []), targetMark]
          });
        }
      }
      await store.updateNotificacoesJson(updates);
      return { status: 200, result: { sucesso: true } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'apagarHistoricoChat') {
    try {
      const [targetSetor] = args;
      const targetMark = isAdmin ? 'ADMINISTRADOR' : session.setor;
      const all = await store.getNotificacoes();
      const updates = [];

      for (const n of all) {
        let afetado = false;
        if (isAdmin) {
          if (targetSetor === 'COMUNICADOS GERAIS' && n.destinatario === 'TODOS') afetado = true;
          else if (
            (n.remetente === 'ADMINISTRADOR' && n.destinatario === targetSetor) ||
            (n.remetente === targetSetor && n.destinatario === 'ADMINISTRADOR')
          ) {
            afetado = true;
          }
        } else {
          if (targetSetor === 'COMUNICADOS GERAIS' && n.destinatario === 'TODOS') afetado = true;
          else if (
            targetSetor === 'ADMINISTRADOR' &&
            ((n.remetente === 'ADMINISTRADOR' && n.destinatario === session.setor) ||
              (n.remetente === session.setor && n.destinatario === 'ADMINISTRADOR') ||
              n.destinatario === 'TODOS')
          ) {
            afetado = true;
          }
        }

        if (afetado && !(n.apagadaPor || []).includes(targetMark)) {
          updates.push({
            rowIndex: n.rowIndex,
            id: n.id,
            field: 'apagadaPor',
            value: [...(n.apagadaPor || []), targetMark]
          });
        }
      }
      await store.updateNotificacoesJson(updates);
      return { status: 200, result: { sucesso: true, msg: 'Chat ocultado na sua tela com sucesso.' } };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  if (fnName === 'obterDadosBI') {
    try {
      const [setorFiltroReq, perfilFiltroReq] = args;
      const effectivePerfil = isAdmin && perfilFiltroReq === 'ADMIN' ? 'ADMIN' : (isAdmin && perfilFiltroReq !== 'ADMIN' ? 'GESTOR' : 'FOCAL');
      const effectiveSetor = isAdmin ? (setorFiltroReq || session.setor) : session.setor;

      const [pedidos, itens, catalogoRows] = await Promise.all([
        store.getPedidos(),
        store.getItens(),
        store.getCatalogo()
      ]);

      const mapCatalogo = {};
      for (const row of catalogoRows) {
        mapCatalogo[String(row[0] || '').replace(/'/g, '').trim()] = row[1];
      }

      const mesesNomes = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
      const evolution = {
        Jan: 0, Fev: 0, Mar: 0, Abr: 0, Mai: 0, Jun: 0,
        Jul: 0, Ago: 0, Set: 0, Out: 0, Nov: 0, Dez: 0
      };
      const statusCount = { PENDENTE: 0, APROVADO: 0, REPROVADO: 0 };
      const sectorCount = {};
      const productCount = {};
      const validPedidoIds = [];

      for (const p of pedidos) {
        if (effectivePerfil === 'ADMIN' || p.setor === effectiveSetor) {
          validPedidoIds.push(p.id);
          const st = p.status === 'REPROVAR' ? 'REPROVADO' : p.status;
          if (statusCount[st] !== undefined) statusCount[st]++;
          const dateObj = parseBrOrIsoDate(p.dataIso || p.dataDisplay);
          const parts = dateObj ? getSaoPauloParts(dateObj) : null;
          if (parts) {
            const mesIdx = Number(parts.month) - 1;
            if (mesesNomes[mesIdx]) evolution[mesesNomes[mesIdx]]++;
          }
          if (effectivePerfil === 'ADMIN') {
            sectorCount[p.setor] = (sectorCount[p.setor] || 0) + 1;
          }
        }
      }

      for (const it of itens) {
        if (validPedidoIds.includes(it.idPedido)) {
          const idProd = String(it.id_produto).replace(/'/g, '').trim();
          const qtde = parseInt(it.qtde, 10) || 0;
          if (qtde === 0) continue;
          const desc = idProd;
          const nomeUpper = String(desc).toUpperCase().trim();
          if (nomeUpper === 'OUTROS' || nomeUpper.startsWith('OUTROS (')) continue;
          productCount[desc] = (productCount[desc] || 0) + qtde;
        }
      }

      const resEvoLabels = Object.keys(evolution);
      const resEvoData = Object.values(evolution);
      const resStatusData = [statusCount.APROVADO, statusCount.PENDENTE, statusCount.REPROVADO];

      let resBarLabels = [];
      let resBarData = [];
      if (effectivePerfil === 'ADMIN') {
        const sortedSectors = Object.keys(sectorCount).sort((a, b) => sectorCount[b] - sectorCount[a]);
        resBarLabels = sortedSectors;
        resBarData = sortedSectors.map((s) => sectorCount[s]);
      } else {
        const sortedProducts = Object.keys(productCount)
          .sort((a, b) => productCount[b] - productCount[a])
          .slice(0, 5);
        resBarLabels = sortedProducts.map((p) => (p.length > 20 ? `${p.substring(0, 20)}...` : p));
        resBarData = sortedProducts.map((p) => productCount[p]);
      }

      const limiteGlobal = effectivePerfil === 'ADMIN' ? 10 : 5;
      const rankGlobal = Object.keys(productCount)
        .sort((a, b) => productCount[b] - productCount[a])
        .slice(0, limiteGlobal);
      const resTopLabels = rankGlobal.map((p) => (p.length > 25 ? `${p.substring(0, 25)}...` : p));
      const resTopData = rankGlobal.map((p) => productCount[p]);

      return {
        status: 200,
        result: {
          sucesso: true,
          evolution: { labels: resEvoLabels, data: resEvoData },
          status: { data: resStatusData },
          bar: { labels: resBarLabels, data: resBarData },
          topProducts: { labels: resTopLabels, data: resTopData }
        }
      };
    } catch (e) {
      return { status: 200, result: { sucesso: false, erro: e.message } };
    }
  }

  return { status: 404, error: `RPC method not found: ${fnName}` };
}

export async function handleNfDownload({ fileId, queryToken, authHeader, env }) {
  const token = queryToken || extractBearerToken(authHeader);
  const claims = await verifyToken(token, env);
  if (!claims) {
    return { status: 401, text: 'Não autorizado.' };
  }
  if (claims.scope === 'nf-read' && claims.fileId !== fileId) {
    return { status: 403, text: 'Token inválido para este arquivo.' };
  }
  const store = getStore(env);
  const file = await store.getNfFile(fileId);
  if (!file) {
    return { status: 404, text: 'Nota fiscal não encontrada.' };
  }
  return {
    status: 200,
    bytes: file.bytes,
    mimeType: file.mimeType,
    fileName: file.fileName
  };
}
