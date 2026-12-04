/**
 * AJUSTES DOS DASHS — botão "Salvar alteração" (pedido do Fael, 04/12/2026)
 *
 * O que alguém com permissão muda à mão num dash (phasing do Budget 2027 no Painel,
 * % de budget, regras do cashback, VIP...) fica gravado AQUI, no servidor, e passa a valer
 * para todo mundo que abre aquele dash. Ninguém precisa copiar nada nem mandar no chat.
 *
 * Vai como um ARQUIVO NOVO ("Ajustes") no mesmo Apps Script do login dos Dashs Leite.
 * Usa as funções do Código.gs (sessaoValida_, escopo_, papel_, registrar_) e é chamado
 * pelo doPost do Gestao.gs (acao: 'ajustes').
 *
 * Quem pode o quê:
 *  - LER: quem tem o dash liberado (mesma regra do dash_keys). Ajuste que tem nome de
 *    cliente (junção de clientes do Cashback) só vai para quem recebe a versão completa.
 *  - SALVAR: Gestor, Gerente e Coordenador(a) (papel 'total').
 *
 * Onde fica: aba "Ajustes dos dashs" da planilha de acessos (criada sozinha), colunas
 *   dash | chave | parte | valor (JSON) | atualizado | por
 * Valor grande é quebrado em várias linhas (parte 0, 1, 2...), porque a célula aceita
 * no máximo 50 mil caracteres. Cada gravação também entra na aba "Ajustes (histórico)".
 */

// Chaves que cada dash pode salvar. cliente: 1 = tem nome de cliente (só versão completa).
var AJUSTES_DASHS = {
  painel:   { phasing_2027: {} },
  cria:     { budget: {}, cash_params: {}, cash_tabelas: {}, vip: {} },
  integra:  { budget: {}, cash_params: {}, cash_tabelas: {} },
  cashback: { budget: {}, cash_params: {}, cash_tabelas: {}, cash_merge: { cliente: 1 } }
};
var AJUSTES_EDITA = { total: 1 };          // Gestor, Gerente, Coordenador(a)
var AJUSTES_ABA = 'Ajustes dos dashs';
var AJUSTES_HIST = 'Ajustes (histórico)';
var AJUSTES_PARTE = 45000;                 // caracteres por célula
var AJUSTES_MAX = 4000000;                 // limite de segurança por chave (4 mi de caracteres)

function ajustesRotear_(x) {
  var u = sessaoValida_(x.email, x.token, x.expires);
  if (!u) return { ok: false, error: 'Sessão inválida. Entre novamente.' };
  var dash = String(x.dash || '');
  var conf = AJUSTES_DASHS[dash];
  if (!conf) return { ok: false, error: 'Este dash não tem ajustes salvos.' };
  var liberado = u.dashs === 'todos' || u.dashs.split(',').indexOf(dash) >= 0;
  var esc = liberado ? escopo_(u, dash) : null;
  if (!esc) return { ok: false, error: 'Seu usuário não tem acesso a este dash.' };
  var pode = !!AJUSTES_EDITA[papel_(u)];

  if (x.op === 'ler') return ajustesLer_(dash, conf, esc === 'todos', pode);
  if (x.op === 'salvar') {
    if (!pode) return { ok: false, error: 'Só gestor, gerente ou coordenação pode salvar alterações.' };
    var l = LockService.getScriptLock();
    l.waitLock(25000);
    try { return ajustesSalvar_(u, dash, conf, x.valores || {}); }
    finally { l.releaseLock(); }
  }
  return { ok: false, error: 'Operação desconhecida.' };
}

function ajustesAba_(nome, cab) {
  var ss = SpreadsheetApp.getActive();
  var a = ss.getSheetByName(nome);
  if (!a) { a = ss.insertSheet(nome); a.appendRow(cab); a.setFrozenRows(1); }
  return a;
}

function ajustesLinhas_() {
  var a = ajustesAba_(AJUSTES_ABA, ['dash', 'chave', 'parte', 'valor (JSON)', 'atualizado', 'por']);
  var v = a.getDataRange().getValues();
  return { aba: a, linhas: v.slice(1) };
}

function ajustesLer_(dash, conf, completo, pode) {
  var L = ajustesLinhas_().linhas, junta = {}, info = {};
  L.forEach(function (r) {
    if (String(r[0]) !== dash) return;
    var ch = String(r[1]);
    if (!conf[ch] || (conf[ch].cliente && !completo)) return;
    (junta[ch] = junta[ch] || [])[Number(r[2]) || 0] = String(r[3]);
    var em = r[4] instanceof Date ? r[4].getTime() : 0;
    if (!info[ch] || em > info[ch].em) info[ch] = { em: em, por: String(r[5] || '') };
  });
  var valores = {}, ultimo = null;
  Object.keys(junta).forEach(function (ch) {
    try { valores[ch] = JSON.parse(junta[ch].join('')); } catch (e) { return; }
    if (!ultimo || info[ch].em > ultimo.em) ultimo = info[ch];
  });
  return { ok: true, dash: dash, valores: valores, info: info, ultimo: ultimo, pode: pode };
}

// valores = { chave: valor }; valor null apaga (o dash volta ao publicado).
function ajustesSalvar_(u, dash, conf, valores) {
  var chaves = Object.keys(valores).filter(function (ch) { return conf[ch]; });
  if (!chaves.length) return { ok: false, error: 'Nada para salvar.' };
  var novos = [], quando = new Date(), quem = u.nome || u.email, hist = [];
  for (var i = 0; i < chaves.length; i++) {
    var ch = chaves[i], v = valores[ch];
    if (v === null || v === undefined) { hist.push([quando, quem, dash, ch, 0, '(apagado: volta ao publicado)']); continue; }
    var t = JSON.stringify(v);
    if (t.length > AJUSTES_MAX) return { ok: false, error: 'A alteração de "' + ch + '" é grande demais para salvar.' };
    for (var p = 0, n = 0; p < t.length; p += AJUSTES_PARTE, n++) novos.push([dash, ch, n, t.slice(p, p + AJUSTES_PARTE), quando, quem]);
    hist.push([quando, quem, dash, ch, t.length, t.length > AJUSTES_PARTE ? t.slice(0, AJUSTES_PARTE) + '…(cortado no histórico)' : t]);
  }
  var x = ajustesLinhas_(), aba = x.aba;
  var ficam = x.linhas.filter(function (r) { return !(String(r[0]) === dash && chaves.indexOf(String(r[1])) >= 0); });
  var todas = ficam.concat(novos);
  var ult = aba.getLastRow();
  if (ult > 1) aba.getRange(2, 1, ult - 1, 6).clearContent();
  if (todas.length) {
    aba.getRange(2, 3, todas.length, 1).setNumberFormat('0');
    aba.getRange(2, 4, todas.length, 1).setNumberFormat('@');
    aba.getRange(2, 1, todas.length, 6).setValues(todas);
  }
  var h = ajustesAba_(AJUSTES_HIST, ['quando', 'quem', 'dash', 'chave', 'tamanho', 'valor (JSON)']);
  var hl = h.getLastRow() + 1;
  h.getRange(hl, 6, hist.length, 1).setNumberFormat('@');
  h.getRange(hl, 1, hist.length, 6).setValues(hist);
  registrar_(u.email, 'salvou ajuste: ' + dash + ' (' + chaves.join(', ') + ')');
  return { ok: true, salvo: chaves, em: quando.getTime(), por: quem };
}

/* ---------- conferência: rode no editor e veja o registro (Ver > Registros) ---------- */
function conferirAjustes() {
  var L = ajustesLinhas_().linhas, porDash = {};
  L.forEach(function (r) { var k = r[0] + ' > ' + r[1]; porDash[k] = (porDash[k] || 0) + String(r[3]).length; });
  Logger.log(Object.keys(porDash).length ? Object.keys(porDash).map(function (k) { return k + ': ' + porDash[k] + ' caracteres'; }).join('\n') : 'Nenhum ajuste salvo ainda.');
}
