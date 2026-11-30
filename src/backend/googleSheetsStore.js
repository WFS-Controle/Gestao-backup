import { formatDateBr, formatDateTimeBr, parseBrOrIsoDate } from './dateUtils.js';

const encoder = new TextEncoder();
const tokenCache = new Map();
const sheetMetaCache = new Map();

function base64UrlEncodeBytes(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlEncodeJson(obj) {
  return base64UrlEncodeBytes(encoder.encode(JSON.stringify(obj)));
}

function pemToArrayBuffer(pem) {
  const clean = String(pem)
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function base64ToUint8Array(base64) {
  const clean = String(base64 || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function safeJsonParse(str, fallback) {
  try {
    if (!str) return fallback;
    return JSON.parse(String(str));
  } catch {
    return fallback;
  }
}

export function isGoogleSheetsConfigured(env) {
  return Boolean(
    env &&
      env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      env.GOOGLE_PRIVATE_KEY &&
      env.ID_PLANILHA_PRINCIPAL
  );
}

export function createGoogleSheetsStore(env) {
  const mainSheetId = String(env.ID_PLANILHA_PRINCIPAL).trim();
  const catalogSheetId = String(env.ID_CATALOGO || env.ID_PLANILHA_PRINCIPAL).trim();
  const totvsSheetId = String(env.ID_CADIM_TOTVS || '').trim();
  const serviceEmail = String(env.GOOGLE_SERVICE_ACCOUNT_EMAIL).trim();
  const privateKeyPem = String(env.GOOGLE_PRIVATE_KEY);

  async function getAccessToken() {
    const cached = tokenCache.get(serviceEmail);
    const nowSec = Math.floor(Date.now() / 1000);
    if (cached && cached.expiresAt > nowSec + 120) {
      return cached.token;
    }

    const header = base64UrlEncodeJson({ alg: 'RS256', typ: 'JWT' });
    const claim = base64UrlEncodeJson({
      iss: serviceEmail,
      scope: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600
    });
    const signingInput = `${header}.${claim}`;
    const key = await globalThis.crypto.subtle.importKey(
      'pkcs8',
      pemToArrayBuffer(privateKeyPem),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sig = await globalThis.crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      key,
      encoder.encode(signingInput)
    );
    const assertion = `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(sig))}`;

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion
      })
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Google OAuth error (${res.status}): ${text}`);
    }
    const json = await res.json();
    tokenCache.set(serviceEmail, {
      token: json.access_token,
      expiresAt: nowSec + Number(json.expires_in || 3600)
    });
    return json.access_token;
  }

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

  async function getSheetMap(spreadsheetId, forceRefresh = false) {
    if (!forceRefresh && sheetMetaCache.has(spreadsheetId)) {
      return sheetMetaCache.get(spreadsheetId);
    }
    const meta = await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties`
    );
    const map = {};
    for (const s of meta.sheets || []) {
      map[s.properties.title] = s.properties.sheetId;
    }
    sheetMetaCache.set(spreadsheetId, map);
    return map;
  }

  async function ensureSheet(spreadsheetId, title, headersRow) {
    let map = await getSheetMap(spreadsheetId);
    if (map[title] !== undefined) return map[title];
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
    map = await getSheetMap(spreadsheetId, true);
    if (headersRow && headersRow.length > 0) {
      await appendRows(spreadsheetId, title, [headersRow]);
    }
    return newId ?? map[title];
  }

  async function readRange(spreadsheetId, range) {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`;
    const data = await googleFetch(url);
    return data.values || [];
  }

  async function appendRows(spreadsheetId, sheetName, rows) {
    if (!rows.length) return;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${sheetName}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
    await googleFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: rows })
    });
  }

  async function updateRanges(spreadsheetId, dataItems) {
    if (!dataItems.length) return;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`;
    await googleFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: dataItems
      })
    });
  }

  async function deleteRowsDescending(spreadsheetId, sheetId, zeroBasedIndices) {
    if (!zeroBasedIndices.length) return;
    const sorted = [...zeroBasedIndices].sort((a, b) => b - a);
    const requests = sorted.map((idx) => ({
      deleteDimension: {
        range: {
          sheetId,
          dimension: 'ROWS',
          startIndex: idx,
          endIndex: idx + 1
        }
      }
    }));
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests })
      }
    );
  }

  async function getConfig() {
    await ensureSheet(mainSheetId, 'DB_CONFIG', ['CHAVE', 'VALOR']);
    const rows = await readRange(mainSheetId, 'DB_CONFIG!A1:B');
    const cfg = {
      AUTO_MODE: env.AUTO_MODE || 'false',
      MANUAL_START: env.MANUAL_START || '',
      MANUAL_END: env.MANUAL_END || '',
      ADMIN_HASH: ''
    };
    for (let i = 1; i < rows.length; i++) {
      const k = String(rows[i][0] || '').trim();
      const v = rows[i][1] !== undefined ? String(rows[i][1]) : '';
      if (k in cfg) cfg[k] = v;
    }
    return cfg;
  }

  async function setConfig(partial) {
    await ensureSheet(mainSheetId, 'DB_CONFIG', ['CHAVE', 'VALOR']);
    const rows = await readRange(mainSheetId, 'DB_CONFIG!A1:B');
    const rowByKey = new Map();
    for (let i = 1; i < rows.length; i++) {
      const k = String(rows[i][0] || '').trim();
      if (k) rowByKey.set(k, i + 1);
    }
    const updates = [];
    const appends = [];
    for (const [k, v] of Object.entries(partial)) {
      const rowNum = rowByKey.get(k);
      if (rowNum) {
        updates.push({ range: `DB_CONFIG!B${rowNum}`, values: [[String(v ?? '')]] });
      } else {
        appends.push([k, String(v ?? '')]);
      }
    }
    if (updates.length) await updateRanges(mainSheetId, updates);
    if (appends.length) await appendRows(mainSheetId, 'DB_CONFIG', appends);
  }

  async function getCatalogo() {
    const rows = await readRange(catalogSheetId, 'CATALOGO!A2:C');
    return rows.map((r) => [
      String(r[0] || '').trim(),
      String(r[1] || '').trim(),
      String(r[2] || r[1] || '').trim()
    ]);
  }

  async function getPedidos() {
    const rows = await readRange(mainSheetId, 'DB_PEDIDOS!A1:K');
    const list = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r[0]) continue;
      const parsedDate = parseBrOrIsoDate(r[1]);
      const dataIso = parsedDate ? parsedDate.toISOString() : '';
      const dataDisplay = parsedDate ? formatDateTimeBr(parsedDate) : String(r[1] || '');
      list.push({
        rowIndex: i + 1,
        id: String(r[0]),
        dataIso,
        dataDisplay,
        setor: String(r[2] || ''),
        gestor: String(r[3] || ''),
        status: String(r[4] || ''),
        motivo: String(r[5] || ''),
        obsAdmin: String(r[6] || ''),
        obsGestor: String(r[7] || ''),
        recebimentos: safeJsonParse(r[8], {}),
        linksNf: safeJsonParse(r[9], {}),
        reqTotvs: String(r[10] || '').trim()
      });
    }
    return list;
  }

  async function getItens() {
    const rows = await readRange(mainSheetId, 'DB_ITENS!A1:D');
    const list = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r[0]) continue;
      list.push({
        rowIndex: i + 1,
        idPedido: String(r[0]),
        id_produto: String(r[1] || '').replace(/'/g, '').trim(),
        qtde: Number(r[2]) || 0,
        link: String(r[3] || '')
      });
    }
    return list;
  }

  async function appendPedido(pedidoObj, itensArr) {
    await appendRows(mainSheetId, 'DB_PEDIDOS', [
      [
        pedidoObj.id,
        formatDateTimeBr(pedidoObj.dataIso),
        pedidoObj.setor,
        pedidoObj.gestor,
        pedidoObj.status,
        pedidoObj.motivo,
        pedidoObj.obsAdmin || '',
        pedidoObj.obsGestor || '',
        JSON.stringify(pedidoObj.recebimentos || {}),
        JSON.stringify(pedidoObj.linksNf || {}),
        pedidoObj.reqTotvs || ''
      ]
    ]);

    if (itensArr && itensArr.length > 0) {
      await appendRows(
        mainSheetId,
        'DB_ITENS',
        itensArr.map((it) => [
          pedidoObj.id,
          `'${String(it.id_produto || '').replace(/'/g, '').trim()}`,
          Number(it.qtde) || 0,
          it.link || ''
        ])
      );
    }
  }

  async function updatePedidoAndReplaceItens(idPedido, setorFilter, updates, newItensArr) {
    const pedidos = await getPedidos();
    const target = pedidos.find(
      (p) => String(p.id) === String(idPedido) && (!setorFilter || p.setor === setorFilter)
    );
    if (!target) return false;

    const rangeUpdates = [];
    if (updates.status !== undefined) {
      rangeUpdates.push({ range: `DB_PEDIDOS!E${target.rowIndex}`, values: [[updates.status]] });
    }
    if (updates.motivo !== undefined) {
      rangeUpdates.push({ range: `DB_PEDIDOS!F${target.rowIndex}`, values: [[updates.motivo]] });
    }
    if (updates.obsAdmin !== undefined) {
      rangeUpdates.push({ range: `DB_PEDIDOS!G${target.rowIndex}`, values: [[updates.obsAdmin]] });
    }
    if (updates.obsGestor !== undefined) {
      rangeUpdates.push({ range: `DB_PEDIDOS!H${target.rowIndex}`, values: [[updates.obsGestor]] });
    }
    if (rangeUpdates.length) {
      await updateRanges(mainSheetId, rangeUpdates);
    }

    if (Array.isArray(newItensArr)) {
      const sheetMap = await getSheetMap(mainSheetId);
      const itensSheetId = sheetMap['DB_ITENS'];
      const itens = await getItens();
      const deleteIndices = itens
        .filter((it) => String(it.idPedido) === String(idPedido))
        .map((it) => it.rowIndex - 1);
      if (deleteIndices.length && itensSheetId !== undefined) {
        await deleteRowsDescending(mainSheetId, itensSheetId, deleteIndices);
      }
      if (newItensArr.length > 0) {
        await appendRows(
          mainSheetId,
          'DB_ITENS',
          newItensArr.map((it) => [
            idPedido,
            `'${String(it.id_produto || '').replace(/'/g, '').trim()}`,
            Number(it.qtde) || 0,
            it.link || ''
          ])
        );
      }
    }
    return true;
  }

  async function deletePedidoAndItens(idPedido, setorUser) {
    const sheetMap = await getSheetMap(mainSheetId);
    const pedidos = await getPedidos();
    const target = pedidos.find(
      (p) => String(p.id) === String(idPedido) && p.setor === setorUser && p.status === 'PENDENTE'
    );
    if (!target) return false;

    const pedSheetId = sheetMap['DB_PEDIDOS'];
    if (pedSheetId !== undefined) {
      await deleteRowsDescending(mainSheetId, pedSheetId, [target.rowIndex - 1]);
    }

    const itensSheetId = sheetMap['DB_ITENS'];
    const itens = await getItens();
    const deleteIndices = itens
      .filter((it) => String(it.idPedido) === String(idPedido))
      .map((it) => it.rowIndex - 1);
    if (deleteIndices.length && itensSheetId !== undefined) {
      await deleteRowsDescending(mainSheetId, itensSheetId, deleteIndices);
    }
    return true;
  }

  async function updatePedidoField(idPedido, field, value) {
    const pedidos = await getPedidos();
    const target = pedidos.find((p) => String(p.id) === String(idPedido));
    if (!target) return false;
    const colMap = { recebimentos: 'I', linksNf: 'J', reqTotvs: 'K' };
    const col = colMap[field];
    if (!col) return false;
    const cellVal = field === 'reqTotvs' ? String(value || '') : JSON.stringify(value || {});
    await updateRanges(mainSheetId, [
      { range: `DB_PEDIDOS!${col}${target.rowIndex}`, values: [[cellVal]] }
    ]);
    return true;
  }

  async function getTotvsProcessRows() {
    if (!totvsSheetId) return null;
    return readRange(totvsSheetId, 'TODO PROCESSO!A1:AA');
  }

  async function getOrCreateDriveFolderId() {
    if (env.DRIVE_NF_FOLDER_ID) return String(env.DRIVE_NF_FOLDER_ID).trim();
    const q = encodeURIComponent(
      "name = 'ERP_Compras_Notas_Fiscais' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
    );
    const search = await googleFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`);
    if (search.files && search.files.length > 0) {
      return search.files[0].id;
    }
    const created = await googleFetch('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'ERP_Compras_Notas_Fiscais',
        mimeType: 'application/vnd.google-apps.folder'
      })
    });
    return created.id;
  }

  async function uploadNfFile(idPedido, chavePacote, base64Data, fileName, mimeType) {
    const folderId = await getOrCreateDriveFolderId();
    const cleanChave = String(chavePacote).replace(/[^a-zA-Z0-9]/g, '_');
    const safeName = `${idPedido}_${cleanChave}_${String(fileName || 'nota_fiscal.pdf').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const boundary = `wfs_boundary_${Date.now()}`;
    const metadata = JSON.stringify({ name: safeName, parents: [folderId] });
    const fileBytes = base64ToUint8Array(base64Data);

    const part1 = encoder.encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${mimeType || 'application/pdf'}\r\n\r\n`
    );
    const part3 = encoder.encode(`\r\n--${boundary}--`);
    const bodyBytes = new Uint8Array(part1.length + fileBytes.length + part3.length);
    bodyBytes.set(part1, 0);
    bodyBytes.set(fileBytes, part1.length);
    bodyBytes.set(part3, part1.length + fileBytes.length);

    const token = await getAccessToken();
    const res = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`
        },
        body: bodyBytes
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Google Drive upload error (${res.status}): ${txt}`);
    }
    const uploaded = await res.json();
    const url = uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;

    const pedidos = await getPedidos();
    const target = pedidos.find((p) => String(p.id) === String(idPedido));
    if (target) {
      const nextLinks = { ...(target.linksNf || {}), [chavePacote]: url };
      await updatePedidoField(idPedido, 'linksNf', nextLinks);
    }
    return { url };
  }

  async function getNfFile() {
    return null; // Drive URLs are opened directly via webViewLink
  }

  async function getNotificacoes() {
    await ensureSheet(mainSheetId, 'DB_NOTIFICACOES', [
      'ID', 'DATA', 'REMETENTE', 'DESTINATARIO', 'MENSAGEM', 'LIDA_POR', 'TIPO', 'APAGADA_POR'
    ]);
    const rows = await readRange(mainSheetId, 'DB_NOTIFICACOES!A1:H');
    const list = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r[0]) continue;
      const parsedDate = parseBrOrIsoDate(r[1]);
      list.push({
        rowIndex: i + 1,
        id: String(r[0]),
        dataIso: parsedDate ? parsedDate.toISOString() : '',
        dataDisplay: parsedDate ? formatDateTimeBr(parsedDate) : formatDateBr(new Date()),
        remetente: String(r[2] || ''),
        destinatario: String(r[3] || ''),
        mensagem: String(r[4] || ''),
        lidaPor: safeJsonParse(r[5], []),
        tipo: String(r[6] || 'AVISO'),
        apagadaPor: safeJsonParse(r[7], [])
      });
    }
    return list;
  }

  async function appendNotificacao(n) {
    await ensureSheet(mainSheetId, 'DB_NOTIFICACOES', [
      'ID', 'DATA', 'REMETENTE', 'DESTINATARIO', 'MENSAGEM', 'LIDA_POR', 'TIPO', 'APAGADA_POR'
    ]);
    await appendRows(mainSheetId, 'DB_NOTIFICACOES', [
      [
        n.id,
        formatDateTimeBr(n.dataIso),
        n.remetente,
        n.destinatario,
        n.mensagem,
        JSON.stringify(n.lidaPor || []),
        n.tipo || 'AVISO',
        JSON.stringify(n.apagadaPor || [])
      ]
    ]);
  }

  async function updateNotificacoesJson(updates) {
    if (!updates.length) return;
    const dataItems = updates.map((u) => {
      const col = u.field === 'lidaPor' ? 'F' : 'H';
      return {
        range: `DB_NOTIFICACOES!${col}${u.rowIndex}`,
        values: [[JSON.stringify(u.value || [])]]
      };
    });
    await updateRanges(mainSheetId, dataItems);
  }

  return {
    mode: 'google-sheets',
    getConfig,
    setConfig,
    getCatalogo,
    getPedidos,
    getItens,
    appendPedido,
    updatePedidoAndReplaceItens,
    deletePedidoAndItens,
    updatePedidoField,
    getTotvsProcessRows,
    uploadNfFile,
    getNfFile,
    getNotificacoes,
    appendNotificacao,
    updateNotificacoesJson
  };
}
