/** ALTA PRIME — gravação das encomendas e fila de notificações por e-mail.
 * A encomenda é gravada ANTES de qualquer e-mail: se o envio falhar, nada se perde.
 * Destinatários = administradores Prime ativos no cadastro central dos Dashs Leite (sem lista aqui).
 * Fila: PENDENTE -> ENVIANDO -> ENVIADO | VERIFICAR (erro ou resultado incerto: NÃO reenvia sozinho).
 * Gatilho: primeEnviarPendentes a cada 5 minutos (instalado por configurarPrime).
 */
var PRIME_QUEUE_SHEET = 'Prime_Encomendas';
var PRIME_QUEUE_HEADER = ['ID', 'Recebida em', 'Solicitação JSON', 'Notificação', 'Tentativa em', 'Enviada em', 'Erro', 'Andamento', 'Histórico JSON'];

function primeSheet_() {
  var ss = primeSS_(), sh = ss.getSheetByName(PRIME_QUEUE_SHEET);
  if (!sh) { sh = ss.insertSheet(PRIME_QUEUE_SHEET); sh.appendRow(PRIME_QUEUE_HEADER); sh.setFrozenRows(1); }
  return sh;
}
function primeLocked_(fn) { var lock = LockService.getScriptLock(); lock.waitLock(30000); try { return fn(); } finally { lock.releaseLock(); } }

function primeValidar_(r) {
  var required = ['id', 'bull', 'code', 'type', 'owner', 'ownerEmail', 'client', 'billing', 'region', 'district'];
  required.forEach(function (k) { if (typeof r[k] !== 'string' || !r[k].trim() || r[k].length > 250) throw falha_('Preencha corretamente: ' + ({ client: 'cliente / fazenda', billing: 'nome de faturamento', region: 'regional', district: 'distrital' }[k] || k) + '.'); });
  if (!/^AP-[A-Z0-9]{6,16}$/.test(r.id) || !/^(011|511)[A-Z]{2}\d{5}$/.test(r.code)) throw falha_('Identificadores inválidos.');
  if (['Convencional', 'Sexado'].indexOf(r.type) < 0 || (r.type === 'Sexado') !== (r.code.indexOf('511') === 0)) throw falha_('Tipo e código incompatíveis.');
  if (!Number.isSafeInteger(r.qty) || r.qty <= 0 || r.qty > 1000000) throw falha_('Quantidade de doses inválida.');
  if (typeof r.price !== 'number' || !isFinite(r.price) || r.price <= 0 || r.price > 100000) throw falha_('Preço por dose inválido.');
  if (typeof r.commission !== 'number' || !isFinite(r.commission) || r.commission < 0 || r.commission > 100) throw falha_('Comissão inválida (0 a 100%).');
  if (r.notes != null && (typeof r.notes !== 'string' || r.notes.length > 2000)) throw falha_('Observação muito longa.');
  var clean = {};
  required.concat(['qty', 'price', 'commission', 'notes']).forEach(function (k) { clean[k] = r[k] == null ? '' : r[k]; });
  return clean;
}

function primeRegistrarEncomenda_(request) {
  var r = primeValidar_(request);
  var recorded = primeLocked_(function () {
    var sh = primeSheet_(), last = sh.getLastRow();
    var ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().map(function (x) { return x[0]; }) : [];
    var pos = ids.indexOf(r.id);
    if (pos >= 0) {   // mesmo protocolo de novo (duplo clique, rede lenta): devolve o que já foi gravado
      var saved = JSON.parse(sh.getRange(pos + 2, 3).getValue());
      if (JSON.stringify(saved) !== JSON.stringify(r)) throw falha_('Protocolo já utilizado com conteúdo diferente. Abra a encomenda de novo.');
      return { id: r.id, notification: sh.getRange(pos + 2, 4).getValue(), duplicate: true };
    }
    var st = primeReadState_().state, b = st.bulls.filter(function (x) { return x.code === '011' + r.code.slice(3); })[0];
    if (!b || !b.selected || !(b.config[r.type] && b.config[r.type].order)) throw falha_('Encomenda não disponível. Clique em Atualizar.');
    var ok = primeClientRows_().some(function (x) { return x[0] === r.billing && x[1] === r.region && x[2] === r.district; });
    if (!ok) throw falha_('Selecione um nome de faturamento da lista (com regional e distrital cadastrados).');
    sh.appendRow([r.id, new Date(), JSON.stringify(r), 'PENDENTE', '', '', '', 'Recebida', '[]']);
    SpreadsheetApp.flush();
    return { id: r.id, notification: 'PENDENTE', duplicate: false };
  });
  if (recorded.notification === 'PENDENTE' && !recorded.duplicate) { try { primeEnviarPendentes(); } catch (e) { console.error('Envio adiado: ' + e); } }
  return primeLocked_(function () {
    var sh = primeSheet_(), ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (x) { return x[0]; });
    return { id: r.id, notification: sh.getRange(ids.indexOf(r.id) + 2, 4).getValue(), duplicate: recorded.duplicate };
  });
}

function primeEhTeste_(r) { return /^\s*\[?TESTE\]?/i.test(r.client || '') || /^\s*\[TESTE\]/i.test(r.notes || ''); }

// Gatilho (5 min) e chamada logo após gravar. Busca os ADMs no central a cada rodada.
function primeEnviarPendentes() {
  var admins = primeAdmins_(), to = admins.map(function (a) { return a.email.toLowerCase(); });
  to = to.filter(function (x, i) { return to.indexOf(x) === i; });
  if (!to.length) throw Error('Nenhum administrador Prime ativo no cadastro central.');
  var props = PropertiesService.getScriptProperties(), url = props.getProperty('PRIME_URL') || '';
  primeLocked_(function () {   // limpa marcas de envio com mais de 60 dias
    var all = props.getProperties(), lim = Date.now() - 60 * 864e5;
    Object.keys(all).forEach(function (k) { if (k.indexOf('envio:') === 0 && Number(all[k]) < lim) props.deleteProperty(k); });
  });
  for (var i = 0; i < 20; i++) {
    if (MailApp.getRemainingDailyQuota() < 1) return;
    var job = primeLocked_(function () {
      var sh = primeSheet_(), n = sh.getLastRow();
      if (n < 2) return null;
      var rows = sh.getRange(2, 1, n - 1, 7).getValues(), idx = -1;
      for (var k = 0; k < rows.length; k++) {
        if (rows[k][3] !== 'PENDENTE') continue;
        // Segunda trava: a leitura da planilha pode vir atrasada em execuções simultâneas.
        // A marca por protocolo garante um único e-mail por encomenda (primeReenviar apaga a marca).
        if (props.getProperty('envio:' + rows[k][0])) continue;
        idx = k; break;
      }
      if (idx < 0) return null;
      props.setProperty('envio:' + rows[idx][0], String(Date.now()));
      sh.getRange(idx + 2, 4, 1, 2).setValues([['ENVIANDO', new Date()]]);
      SpreadsheetApp.flush();
      return { row: idx + 2, id: rows[idx][0], date: rows[idx][1], data: JSON.parse(rows[idx][2]) };
    });
    if (!job) return;
    var r = job.data, brl = function (v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
    var teste = primeEhTeste_(r);
    var body = [(teste ? '*** MENSAGEM DE TESTE (homologação) — desconsiderar ***\n' : '') + 'Nova encomenda Alta Prime', '',
      'Protocolo: ' + r.id, 'Touro: ' + r.bull + ' · ' + r.code, 'Tipo: ' + r.type, 'Doses: ' + r.qty,
      'Preço por dose: ' + brl(r.price), 'Comissão: ' + String(r.commission).replace('.', ',') + '%', 'Valor total: ' + brl(r.qty * r.price),
      'Solicitante: ' + r.owner + ' (' + r.ownerEmail + ')', 'Cliente / propriedade: ' + r.client, 'Faturamento: ' + r.billing,
      'Regional: ' + r.region, 'Distrital: ' + r.district, 'Observações: ' + (r.notes || '—'),
      'Recebida em: ' + Utilities.formatDate(new Date(job.date), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss'), '',
      'Encomenda = solicitação de novas doses; não reserva estoque e não é pedido oficial.',
      url ? 'Acompanhe no Alta Prime: ' + url : 'Acompanhe no Alta Prime.'].join('\n');
    var error = '';
    try {
      enviarEmailAlta_({ to: to.join(','), titulo: 'Nova encomenda Alta Prime', subject: (teste ? '[TESTE] ' : '') + 'Alta Prime | Nova encomenda ' + r.id + ' · ' + r.bull + ' · ' + r.qty + ' doses', body: body, name: 'Alta Prime', replyTo: r.ownerEmail });
    } catch (e) { error = String(e).slice(0, 400); }
    primeLocked_(function () {
      var sh = primeSheet_();
      if (sh.getRange(job.row, 1).getValue() !== job.id) throw Error('Fila modificada durante o envio.');
      sh.getRange(job.row, 4).setValue(error ? 'VERIFICAR' : 'ENVIADO');
      if (!error) sh.getRange(job.row, 6).setValue(new Date());
      sh.getRange(job.row, 7).setValue(error ? 'Falha de envio; conferir antes de reenviar: ' + error : "'Para: " + to.join(', '));
    });
  }
}

function primeInstalarNotificacoes() {
  primeLocked_(function () { primeSheet_(); });
  var tem = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'primeEnviarPendentes'; });
  if (!tem) ScriptApp.newTrigger('primeEnviarPendentes').timeBased().everyMinutes(5).create();
}

// ADM: depois de conferir na caixa de enviados que o e-mail NÃO saiu, volta a encomenda para a fila.
// Uso no editor: primeReenviar('AP-XXXXXXXX')
function primeReenviar(id) {
  primeLocked_(function () {
    var sh = primeSheet_(), ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (x) { return x[0]; }), i = ids.indexOf(id);
    if (i < 0) throw Error('Não encontrada.');
    var st = sh.getRange(i + 2, 4).getValue();
    if (st !== 'VERIFICAR' && st !== 'ENVIANDO') throw Error('Situação atual: ' + st);
    sh.getRange(i + 2, 4).setValue('PENDENTE');
    PropertiesService.getScriptProperties().deleteProperty('envio:' + id);
  });
  primeEnviarPendentes();
}
