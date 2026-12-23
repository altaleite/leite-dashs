/**
 * ALTA PRIME — servidor de negócio (Apps Script vinculado à planilha privada
 * "Alta Prime | Base operacional privada"). Versão 1.0 · 14/12/2026.
 *
 * LOGIN E PERMISSÕES SÃO CENTRAIS (Dashs Leite Alta):
 *  - Quem entra e quem é administrador do Prime é definido SÓ na planilha de acessos dos
 *    Dashs Leite (aba Acessos, coluna "prime": Admin | Usuário | vazio).
 *  - Este servidor NÃO tem lista de usuários. Toda chamada confere a sessão no servidor
 *    central (ação prime/nivel). Se o central não responder, nega (falha fechada).
 *  - Os destinatários dos e-mails de encomenda são os administradores Prime ativos no central.
 *
 * Interface: https://altaleite.github.io/leite-dashs/alta-prime/ (só tela; nenhum dado no GitHub).
 * Chamada: POST text/plain { m: método, s: {email, token, expires}, a: [argumentos] }.
 *
 * Propriedades do script (gravadas sozinhas; não há segredo compartilhado entre os servidores):
 *   PRIME_SHEET_ID  id desta planilha (configurarPrime)
 *   PRIME_SECRET    gerado sozinho (não mexer)
 *   PRIME_URL       endereço do Alta Prime (vai no e-mail)
 *   PRIME_ADMINS    última lista de administradores Prime vinda do central (atualiza a cada login/minuto)
 */
// Servidor central de login dos Dashs Leite (mesma URL pública do auth.js do portal).
var PRIME_LOGIN_URL = 'https://script.google.com/macros/s/AKfycbz3AFkhkV-6zqH6Z9mn8LjglCoDiAxBHgOdRBYc5-hhJyJYOVJD4wC2QI8bn-JHgwgF/exec';

var PRIME_AUTH_CACHE_S = 60;   // revogação no central vale em até 1 minuto

function doGet(e) {
  if (e && e.parameter && e.parameter.conferencia) return conferenciaResposta_(); // Conferencia.gs
  return HtmlService.createHtmlOutput('<p style="font-family:sans-serif">Alta Prime: acesse ' +
    '<a href="https://altaleite.github.io/leite-dashs/alta-prime/">altaleite.github.io/leite-dashs/alta-prime</a>.</p>');
}

var PRIME_API = {
  getSnapshot: getSnapshot_,
  findClients: findClients_,
  registerOrder: registerOrder_,
  changeOrder: changeOrder_,
  saveCatalog: saveCatalog_,
  replaceClients: replaceClients_
};

function doPost(e) {
  var x;
  try { x = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return primeOut_({ ok: false, error: 'Pedido inválido.' }); }
  var m = String(x.m || ''), args = Array.isArray(x.a) ? x.a : [];
  if (!Object.prototype.hasOwnProperty.call(PRIME_API, m)) return primeOut_({ ok: false, error: 'Ação desconhecida.' });
  try {
    var u = primeAuth_(x.s);
    return primeOut_({ ok: true, data: PRIME_API[m].apply(null, [u].concat(args)) });
  } catch (err) {
    if (err && err.publico) return primeOut_({ ok: false, error: err.message, code: err.code || 'erro' });
    console.error(m + ': ' + (err && err.stack || err));
    return primeOut_({ ok: false, error: 'Não foi possível concluir a operação. Tente novamente.', code: 'erro' });
  }
}

function primeOut_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function falha_(msg, code) { var e = new Error(msg); e.publico = true; e.code = code || 'erro'; return e; }

/* ---------- configuração (rodar uma vez no editor: botão Executar) ---------- */
function configurarPrime() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw Error('Execute pelo script vinculado à planilha.');
  var p = PropertiesService.getScriptProperties();
  p.setProperty('PRIME_SHEET_ID', ss.getId());
  if (!p.getProperty('PRIME_SECRET')) p.setProperty('PRIME_SECRET', Utilities.getUuid() + Utilities.getUuid());
  if (!p.getProperty('PRIME_URL')) p.setProperty('PRIME_URL', 'https://altaleite.github.io/leite-dashs/alta-prime/');
  ['Catalogo', 'Faturamento', 'Prime_Encomendas', 'Auditoria'].forEach(function (n) { if (!ss.getSheetByName(n)) throw Error('Aba ausente: ' + n); });
  // A antiga aba Acessos (protótipo V0.5) não vale mais: a lista é a central.
  var old = ss.getSheetByName('Acessos');
  if (old && old.getLastRow() <= 1) ss.deleteSheet(old);
  primeValidState_(primeReadState_().state);
  Logger.log('Faturamento: ' + (primeClientRows_().length) + ' linhas. Catálogo: ' + primeReadState_().state.bulls.length + ' touros.');
  try { Logger.log('Servidor central respondeu: ' + JSON.stringify(primeCentral_({ acao: 'prime', op: 'nivel' }))); }
  catch (e) { Logger.log('Servidor central ainda sem a ação prime: ' + e.message); }
  primeInstalarNotificacoes();
  Logger.log('Configuração concluída.');
}

/* ---------- acesso central ---------- */
function primeCentral_(payload) {
  var url = PRIME_LOGIN_URL, resp;
  try {
    resp = UrlFetchApp.fetch(url, { method: 'post', contentType: 'text/plain', payload: JSON.stringify(payload), muteHttpExceptions: true, followRedirects: true });
  } catch (e) { throw falha_('Serviço central de acesso indisponível. Tente de novo em instantes.', 'central'); }
  if (resp.getResponseCode() !== 200) throw falha_('Serviço central de acesso indisponível. Tente de novo em instantes.', 'central');
  var r;
  try { r = JSON.parse(resp.getContentText()); } catch (e) { r = null; }
  if (!r || typeof r.ok !== 'boolean') throw falha_('Serviço central de acesso indisponível. Tente de novo em instantes.', 'central');
  return r;
}

function primeAuth_(s) {
  s = s && typeof s === 'object' ? s : {};
  var email = String(s.email || '').trim().toLowerCase(), token = String(s.token || ''), exp = Number(s.expires);
  if (!email || !token || !(exp > Date.now())) throw falha_('Sessão expirada. Entre novamente.', 'sessao');
  if (email.length > 254 || token.length > 200) throw falha_('Sessão inválida. Entre novamente.', 'sessao');
  var c = CacheService.getScriptCache(), key = 'auth:' + primeHash_(email + '|' + token + '|' + exp), hit = c.get(key), r;
  if (hit) r = JSON.parse(hit);
  else {
    r = primeCentral_({ acao: 'prime', op: 'nivel', email: email, token: token, expires: exp });
    if (r.ok && Array.isArray(r.admins)) primeGuardarAdmins_(r.admins);
    r = r.ok ? { ok: true, email: String(r.email || '').toLowerCase(), nome: String(r.nome || ''), prime: String(r.prime || '') } : { ok: false };
    c.put(key, JSON.stringify(r), r.ok ? PRIME_AUTH_CACHE_S : 20);
  }
  if (!r.ok || r.email !== email) throw falha_('Sessão expirada ou acesso revogado. Entre novamente.', 'sessao');
  if (r.prime !== 'admin' && r.prime !== 'usuario')
    throw falha_('Seu e-mail não tem acesso ao Alta Prime. Peça a liberação ao administrador dos Dashs Leite.', 'sem_prime');
  return { email: r.email, name: r.nome || r.email, role: r.prime === 'admin' ? 'admin' : 'user' };
}

// Administradores Prime ativos, como o central informou na última conferência de sessão
// (no máximo 1 minuto antes de qualquer encomenda, porque a encomenda passa por essa conferência).
function primeGuardarAdmins_(list) {
  var ok = list.filter(function (a) { return a && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email || ''); })
    .map(function (a) { return { email: String(a.email).toLowerCase(), nome: String(a.nome || '') }; });
  var p = PropertiesService.getScriptProperties(), novo = JSON.stringify(ok);
  if (p.getProperty('PRIME_ADMINS') !== novo) p.setProperty('PRIME_ADMINS', novo);
}
function primeAdmins_() {
  var raw = PropertiesService.getScriptProperties().getProperty('PRIME_ADMINS');
  var list = raw ? JSON.parse(raw) : [];
  if (!list.length) throw Error('Nenhum administrador Prime conhecido ainda (o central informa no primeiro acesso).');
  return list;
}

/* ---------- base privada ---------- */
function primeSS_() {
  var id = PropertiesService.getScriptProperties().getProperty('PRIME_SHEET_ID');
  if (!id) throw falha_('Servidor não configurado.');
  return SpreadsheetApp.openById(id);
}
function primeHash_(s) {
  var p = PropertiesService.getScriptProperties(), key = p.getProperty('PRIME_SECRET');
  if (!key) { key = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('PRIME_SECRET', key); }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(s), key)).replace(/=+$/, '');
}
function primeDate_(d) { return Utilities.formatDate(new Date(d), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss'); }
function primeAudit_(email, act, detail) {
  try { primeSS_().getSheetByName('Auditoria').appendRow([new Date(), "'" + email, act, "'" + JSON.stringify(detail).slice(0, 10000)]); }
  catch (e) { console.error('Falha na auditoria: ' + String(e)); }
}
function primeReadState_() {
  var s = primeSS_().getSheetByName('Catalogo'), last = Math.max(2, s.getLastColumn()), v = s.getRange(2, 1, 1, last).getValues()[0];
  return { version: Number(v[0]), state: JSON.parse(v.slice(1).join('')) };
}

function primeValidState_(s) {
  if (!s || !Array.isArray(s.bulls) || !s.bulls.length || s.bulls.length > 2000 || !Array.isArray(s.lots) || s.lots.length > 10000 || !s.orders || !s.limits || Array.isArray(s.orders) || Array.isArray(s.limits)) throw falha_('Estrutura de catálogo inválida.');
  var ids = {};
  s.bulls.forEach(function (b) {
    if (!b || !/^011[A-Z]{2}\d{5}$/.test(b.code) || ids[b.code] || typeof b.name !== 'string' || !b.name.trim() || b.name.length > 150 || typeof b.selected !== 'boolean' || !b.config || typeof b.config !== 'object') throw falha_('Touro inválido ou duplicado: ' + String(b && b.code));
    ids[b.code] = 1;
    ['tpi', 'nm', 'ped', 'beta'].forEach(function (k) { if (b[k] != null && (typeof b[k] !== 'string' || b[k].length > 200)) throw falha_('Dado genético inválido: ' + b.code); });
    if (b.photo && (typeof b.photo !== 'string' || b.photo.length > 600 || !/^https:\/\/[^\s"'<>]+$/i.test(b.photo))) throw falha_('Foto inválida: ' + b.code);
    ['Convencional', 'Sexado'].forEach(function (t) {
      var c = b.config[t] || {};
      ['order', 'stock', 'import', 'review', 'importReview', 'listed'].forEach(function (k) { if (c[k] != null && typeof c[k] !== 'boolean') throw falha_('Status inválido: ' + b.code); });
      ['term', 'sourceStatus', 'oldEta', 'priceSource'].forEach(function (k) { if (c[k] != null && (typeof c[k] !== 'string' || c[k].length > 300)) throw falha_('Texto inválido: ' + b.code); });
      if (c.stockQty != null && (!Number.isSafeInteger(c.stockQty) || c.stockQty < 0)) throw falha_('Saldo inválido: ' + b.code);
      if (c.price != null && (!isFinite(c.price) || typeof c.price !== 'number' || c.price < 0)) throw falha_('Preço inválido: ' + b.code);
      if (c.prices != null && (!Array.isArray(c.prices) || c.prices.some(function (p) { return !Array.isArray(p) || p.length !== 2 || typeof p[0] !== 'number' || p[0] < 0 || p[0] > 100 || typeof p[1] !== 'number' || !isFinite(p[1]) || p[1] < 0; }))) throw falha_('Tabela de preço inválida: ' + b.code);
    });
  });
  var lotIds = {};
  s.lots.forEach(function (l) {
    if (!l || typeof l.id !== 'string' || !l.id || l.id.length > 200 || lotIds[l.id] != null || !ids[l.bull] || ['Convencional', 'Sexado'].indexOf(l.type) < 0 || l.code !== (l.type === 'Sexado' ? '511' : '011') + String(l.bull).slice(3) || !Number.isSafeInteger(l.qty) || l.qty < 0) throw falha_('Lote inválido: ' + String(l && l.id));
    ['invoice', 'eta', 'status', 'notes'].forEach(function (k) { if (l[k] != null && (typeof l[k] !== 'string' || l[k].length > 500)) throw falha_('Lote inválido: ' + l.id); });
    lotIds[l.id] = l.qty;
  });
  Object.keys(s.limits).forEach(function (id) { var n = s.limits[id]; if (lotIds[id] == null || !Number.isSafeInteger(n) || n < 0 || n > lotIds[id]) throw falha_('Saldo de importação inválido.'); });
  Object.keys(s.orders).forEach(function (code) {
    var o = s.orders[code];
    if (!/^(011|511)[A-Z]{2}\d{5}$/.test(code) || !o || typeof o !== 'object' || Object.keys(o).some(function (k) { return typeof o[k] !== 'number' || !isFinite(o[k]); })) throw falha_('Monitoramento inválido.');
  });
  return s;
}

/* ---------- catálogo ---------- */
function getSnapshot_(u) {
  var rs = primeReadState_(), state = rs.state;
  if (u.role !== 'admin') {
    var bs = state.bulls.filter(function (b) { return b.selected; }), ids = {};
    bs.forEach(function (b) { ids[b.code] = 1; });
    state.bulls = bs;
    state.lots = state.lots.filter(function (l) { return ids[l.bull]; });
    state.orders = {};
    var lim = {};
    state.lots.forEach(function (l) { if (state.limits[l.id] != null) lim[l.id] = state.limits[l.id]; });
    state.limits = lim;
  }
  var lista = primeAplicarLista_(state);
  return { user: u, version: rs.version, state: state, reservations: primeRequests_(u), lista: lista };
}

/* ---------- lista online (https://altaleite.github.io/lista/) ----------
 * A lista de preços online é a fonte de "Em lista" (pronta entrega) e do preço de lista.
 * Convencional e sexado são lidos separadamente (011 e 511 nunca se somam).
 * SEM_OFERTA ou fora da lista = não está em lista. CONFERIR_ESTOQUE = em lista, com aviso.
 * Encomenda e importação continuam sendo definidas pelos ADMs do Prime.
 * Se a lista não responder, vale a última leitura boa (com a data); sem nenhuma, nada é alterado. */
var PRIME_LISTA_URL = 'https://script.google.com/macros/s/AKfycbwfmp4u62YBmz9L1PnZfAdVJyhdhqpDzoKRo0j6pLa-dMfEKdwRA900PtF4Fij67bLu/exec';

function primeListaOnline_(codes) {
  var cache = CacheService.getScriptCache(), hit = cache.get('lista:v1');
  if (hit) return JSON.parse(hit);
  var props = PropertiesService.getScriptProperties(), out = null;
  try {
    var resp = UrlFetchApp.fetch(PRIME_LISTA_URL, { muteHttpExceptions: true, followRedirects: true });
    var d = resp.getResponseCode() === 200 ? JSON.parse(resp.getContentText()) : null;
    if (d && Array.isArray(d.touros) && d.touros.length) {
      var map = {}, num = function (v) { v = Number(v); return isFinite(v) && v > 0 ? v : null; };
      d.touros.forEach(function (t) {
        var k = String(t.codigoBase || t.codigo || '').toUpperCase().replace(/\s+/g, '').slice(3);
        if (!/^[A-Z]{2}\d{5}$/.test(k) || !codes[k]) return;
        var e = {
          C: [num(t.convLista), String(t.convSituacao || ''), t.convEmPromo ? num(t.convProm) : null, num(t.convQtdMinPromo)],
          S: [num(t.sexLista), String(t.sexSituacao || ''), t.sexEmPromo ? num(t.sexProm) : null, num(t.sexQtdMinPromo)],
          f: String(t.promoFim || '').slice(0, 20)
        };
        var vivo = function (x) { return x && x[0] && x[1] !== 'SEM_OFERTA'; };
        if (!map[k] || (!vivo(map[k].C) && !vivo(map[k].S))) map[k] = e;   // código repetido: fica o que tem oferta
      });
      out = { fonte: 'online', atualizada: String(d.ultimaAlteracaoLista || ''), lida: new Date().toISOString(), map: map };
      props.setProperty('PRIME_LISTA_ULTIMA', JSON.stringify(out));
    }
  } catch (e) { console.error('Lista online: ' + e); }
  if (!out) {
    var raw = props.getProperty('PRIME_LISTA_ULTIMA');
    out = raw ? JSON.parse(raw) : { fonte: 'indisponivel', map: {} };
    if (raw) out.fonte = 'ultima';
  }
  cache.put('lista:v1', JSON.stringify(out), out.fonte === 'online' ? 600 : 60);
  return out;
}

function primeAplicarLista_(state) {
  var codes = {};
  state.bulls.forEach(function (b) { codes[b.code.slice(3)] = 1; });
  var L = primeListaOnline_(codes), info = {};
  if (L.fonte === 'indisponivel') return { fonte: L.fonte, info: info };
  state.bulls.forEach(function (b) {
    var e = L.map[b.code.slice(3)];
    [['Convencional', 'C', '011'], ['Sexado', 'S', '511']].forEach(function (p) {
      var c = b.config[p[0]] = b.config[p[0]] || {}, x = e && e[p[1]];
      var vivo = !!(x && x[0] && x[1] !== 'SEM_OFERTA');
      c.stock = vivo;
      if (!vivo) return;
      if (c.price !== x[0]) c.prices = [];   // preço mudou: a tabela por comissão antiga não vale mais
      c.price = x[0];
      c.priceSource = 'Lista online';
      info[p[2] + b.code.slice(3)] = { sit: x[1], promo: x[2] && x[2] < x[0] ? x[2] : null, min: x[3], fim: x[2] && x[2] < x[0] ? e.f : '' };
    });
  });
  return { fonte: L.fonte, atualizada: L.atualizada || '', lida: L.lida || '', info: info };
}

function saveCatalog_(u, version, state) {
  if (u.role !== 'admin') throw falha_('Permissão administrativa necessária.', 'adm');
  primeValidState_(state);
  var json = JSON.stringify(state);
  if (json.length > 600000) throw falha_('Catálogo excede a capacidade desta versão.');
  return primeLocked_(function () {
    var cur = primeReadState_();
    if (cur.version !== version) throw falha_('Dados alterados por outro administrador. Clique em Atualizar antes de editar.', 'versao');
    var sh = primeSS_().getSheetByName('Catalogo'), chunks = json.match(/[\s\S]{1,30000}/g) || [''];
    var cols = Math.max(sh.getLastColumn(), chunks.length + 1);
    if (cols > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
    var row = [version + 1].concat(chunks);
    while (row.length < cols) row.push('');
    // Cópia de segurança da versão anterior (aba Catalogo_Historico, últimas versões).
    primeGuardarHistorico_(cur.version, u.email);
    sh.getRange(2, 1, 1, cols).setNumberFormat('@').setValues([row.map(String)]);
    sh.getRange(2, 1).setNumberFormat('0').setValue(version + 1);
    SpreadsheetApp.flush();
    primeAudit_(u.email, 'CATALOGO', { version: version + 1 });
    return version + 1;
  });
}

function primeGuardarHistorico_(version, email) {
  try {
    var ss = primeSS_(), src = ss.getSheetByName('Catalogo'), h = ss.getSheetByName('Catalogo_Historico');
    if (!h) { h = ss.insertSheet('Catalogo_Historico'); h.appendRow(['Versão', 'Guardada em', 'Por', 'Estado JSON']); h.setFrozenRows(1); }
    var v = src.getRange(2, 2, 1, Math.max(1, src.getLastColumn() - 1)).getValues()[0].join('');
    var chunks = v.match(/[\s\S]{1,30000}/g) || [''];
    h.appendRow([version, new Date(), "'" + email].concat(chunks));
    if (h.getLastRow() > 41) h.deleteRows(2, h.getLastRow() - 41);   // guarda as 40 últimas
  } catch (e) { console.error('Histórico do catálogo: ' + e); }
}

/* ---------- encomendas ---------- */
function primeRequests_(u) {
  var sh = primeSS_().getSheetByName('Prime_Encomendas'), n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 9).getValues().filter(function (row) { return row[0]; }).map(function (row) {
    var r = JSON.parse(row[2]);
    r.date = primeDate_(row[1]); r.status = row[7] || 'Recebida'; r.mailStatus = row[3]; r.history = JSON.parse(row[8] || '[]');
    return r;
  }).filter(function (r) { return u.role === 'admin' || r.ownerEmail === u.email; })
    .map(function (r) { if (u.role !== 'admin') delete r.mailStatus; return r; });
}

function primeNorm_(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
// Cadastro de faturamento com cache (1 h; zerado a cada importação): a busca fica rápida.
function primeClientRows_() {
  var c = CacheService.getScriptCache(), meta = c.get('fat:n');
  if (meta) {
    var keys = []; for (var i = 0; i < Number(meta); i++) keys.push('fat:' + i);
    var got = c.getAll(keys), parts = keys.map(function (k) { return got[k]; });
    if (parts.every(function (x) { return x; })) {
      try { return JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(parts.join('')), 'application/x-gzip')).getDataAsString()); } catch (e) {}
    }
  }
  var sh = primeSS_().getSheetByName('Faturamento'), n = sh.getLastRow();
  var rows = n < 2 ? [] : sh.getRange(2, 1, n - 1, 3).getDisplayValues();
  try {
    var z = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(rows))).getBytes()), put = {}, k = 0;
    for (var j = 0; j < z.length; j += 90000) put['fat:' + (k++)] = z.slice(j, j + 90000);
    if (k <= 40) { c.putAll(put, 3600); c.put('fat:n', String(k), 3600); }
  } catch (e) { console.error('cache faturamento: ' + e); }
  return rows;
}
function primeLimparCacheFaturamento_() { CacheService.getScriptCache().remove('fat:n'); }
function findClients_(u, q) {
  q = primeNorm_(q);
  if (q.length < 3 || q.length > 150) return [];
  var out = [], rows = primeClientRows_();
  for (var i = 0; i < rows.length && out.length < 15; i++) if (primeNorm_(rows[i][0]).indexOf(q) >= 0) out.push({ name: rows[i][0], region: rows[i][1], district: rows[i][2] });
  return out;
}

function registerOrder_(u, req) {
  req = req && typeof req === 'object' ? req : {};
  var code = String(req.code || ''), type = String(req.type || '');
  if (!/^(011|511)[A-Z]{2}\d{5}$/.test(code) || ['Convencional', 'Sexado'].indexOf(type) < 0 || (type === 'Sexado') !== (code.indexOf('511') === 0)) throw falha_('Código inválido.');
  var st = primeReadState_().state, b = st.bulls.filter(function (x) { return x.code === '011' + code.slice(3); })[0];
  if (!b || !b.selected || !(b.config[type] && b.config[type].order)) throw falha_('Encomenda não disponível para este touro. Clique em Atualizar.');
  var r = { id: String(req.id || ''), code: code, type: type, bull: b.name, owner: u.name, ownerEmail: u.email,
    client: primeTxt_(req.client), billing: String(req.billing || ''), region: String(req.region || ''), district: String(req.district || ''),
    qty: req.qty, price: req.price, commission: req.commission, notes: primeTxt_(req.notes || '') };
  var result = primeRegistrarEncomenda_(r);
  if (!result.duplicate) primeAudit_(u.email, 'ENCOMENDA', { id: r.id, code: code, qty: r.qty });
  return result;
}
function primeTxt_(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim(); }

function changeOrder_(u, id, status) {
  id = String(id || ''); status = String(status || '');
  return primeLocked_(function () {
    var sh = primeSS_().getSheetByName('Prime_Encomendas'), n = sh.getLastRow();
    if (n < 2) throw falha_('Solicitação não encontrada.');
    var rows = sh.getRange(2, 1, n - 1, 9).getValues(), i = -1;
    for (var k = 0; k < rows.length; k++) if (rows[k][0] === id) { i = k; break; }
    if (i < 0) throw falha_('Solicitação não encontrada.');
    var row = rows[i], r = JSON.parse(row[2]), old = row[7] || 'Recebida';
    if (u.role !== 'admin' && r.ownerEmail !== u.email) throw falha_('Sem acesso à solicitação.');
    var allowed = u.role === 'admin' ? { 'Recebida': ['Em análise', 'Cancelada'], 'Em análise': ['Encaminhada', 'Cancelada'] } : { 'Recebida': ['Cancelada'] };
    if (!(allowed[old] && allowed[old].indexOf(status) >= 0)) throw falha_('Transição não permitida (atual: ' + old + '). Clique em Atualizar.');
    var h = JSON.parse(row[8] || '[]');
    h.push({ from: old, status: status, date: primeDate_(new Date()), actor: u.email, name: u.name });
    sh.getRange(i + 2, 8, 1, 2).setValues([[status, JSON.stringify(h)]]);
    primeAudit_(u.email, 'ANDAMENTO', { id: id, from: old, status: status });
    return true;
  });
}

/* ---------- cadastro de faturamento (só ADM) ---------- */
function replaceClients_(u, rows) {
  if (u.role !== 'admin') throw falha_('Permissão administrativa necessária.', 'adm');
  if (!Array.isArray(rows) || !rows.length || rows.length > 60000) throw falha_('Cadastro vazio ou acima de 60 mil linhas.');
  var seen = {}, cleaned = [];
  rows.forEach(function (r) {
    var v = [r && r.name, r && r.region, r && r.district].map(function (x) {
      if (typeof x !== 'string' || !x.trim() || x.length > 250) throw falha_('Cadastro contém linha incompleta ou inválida.');
      x = x.trim();
      return /^[=+\-@]/.test(x) ? "'" + x : x;
    });
    var k = v.join('|');
    if (!seen[k]) { seen[k] = 1; cleaned.push(v); }
  });
  return primeLocked_(function () {
    var ss = primeSS_(), old = ss.getSheetByName('Faturamento'), temp = ss.insertSheet('Import_' + Utilities.getUuid().slice(0, 8));
    var oldName = 'Backup_Faturamento_' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyyMMdd_HHmm');
    try {
      if (temp.getMaxColumns() > 3) temp.deleteColumns(4, temp.getMaxColumns() - 3);
      if (temp.getMaxRows() < cleaned.length + 1) temp.insertRowsAfter(temp.getMaxRows(), cleaned.length + 1 - temp.getMaxRows());
      temp.getRange(1, 1, cleaned.length + 1, 3).setNumberFormat('@');
      temp.getRange(1, 1, 1, 3).setValues([['CLIENTE', 'REGIONAL', 'DISTRITAL']]);
      for (var i = 0; i < cleaned.length; i += 2000) { var x = cleaned.slice(i, i + 2000); temp.getRange(i + 2, 1, x.length, 3).setValues(x); }
      SpreadsheetApp.flush();
      if (temp.getLastRow() !== cleaned.length + 1) throw falha_('Falha na conferência da gravação; cadastro anterior mantido.');
      // mantém só os 2 backups mais recentes
      ss.getSheets().filter(function (s) { return /^Backup_/.test(s.getName()); }).slice(0, -1).forEach(function (s) { ss.deleteSheet(s); });
      old.setName(oldName);
      try { temp.setName('Faturamento'); } catch (e) { old.setName('Faturamento'); throw e; }
      old.hideSheet();
      primeLimparCacheFaturamento_();
      primeAudit_(u.email, 'FATURAMENTO', { rows: cleaned.length, backup: oldName });
      return cleaned.length;
    } catch (e) {
      if (temp.getName() !== 'Faturamento') ss.deleteSheet(temp);
      throw e;
    }
  });
}
