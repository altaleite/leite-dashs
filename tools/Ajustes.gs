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
 *    Técnico (15/12/2026): só o cadastro do Alta Integra, só os clientes da carteira dele
 *    (ficha, logo, stakeholding); ver ajustesSalvarCadCarteira_.
 *  - Cadastro de clientes do Alta Integra (08/12/2026): quem tem a versão completa recebe tudo;
 *    quem tem versão de carteira (técnico, distrital, regional) recebe só os clientes da carteira.
 *
 * Onde fica: aba "Ajustes dos dashs" da planilha de acessos (criada sozinha), colunas
 *   dash | chave | parte | valor (JSON) | atualizado | por
 * Valor grande é quebrado em várias linhas (parte 0, 1, 2...), porque a célula aceita
 * no máximo 50 mil caracteres. Cada gravação também entra na aba "Ajustes (histórico)".
 */

// Chaves que cada dash pode salvar. cliente: 1 = tem nome de cliente (só versão completa).
// carteira: 1 = com nome de cliente, mas quem tem versão de carteira recebe a parte da carteira dele.
var AJUSTES_DASHS = {
  painel:   { phasing_2027: {} },
  altalyte: {}, // leitura exclusiva de metas do produto
  colostro: {}, // leitura exclusiva de metas do produto
  cria:     { budget: {}, cash_params: {}, cash_tabelas: {}, vip: {} },
  integra:  { budget: {}, cash_params: {}, cash_tabelas: {}, cadastro: { cliente: 1, carteira: 1 } },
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
  if (dash === 'altalyte' || dash === 'colostro') {
    if (x.op !== 'ler') return {ok:false,error:'Metas do produto: somente leitura.'};
    return ajustesMetasProduto_(dash);
  }
  var pode = !!AJUSTES_EDITA[papel_(u)];
  // Técnico edita o cadastro do Alta Integra só dos clientes da própria carteira (Fael, 15/12/2026)
  var podeCad = !pode && dash === 'integra' && papel_(u) === 'tecnico' && esc !== 'todos';

  if (x.op === 'ler') { var rl = ajustesLer_(dash, conf, esc, pode); rl.podeCadastro = pode || podeCad; return rl; }
  // Carga única do cadastro do Integra para o Hub (17/12/2026): só gestão, só com a aba Integra do Hub vazia.
  if (x.op === 'hub_carga') {
    if (dash !== 'integra' || !pode || esc !== 'todos') return { ok: false, error: 'Só a gestão leva o cadastro do Integra para o Hub.' };
    var lc = LockService.getScriptLock(); lc.waitLock(25000);
    try { return integraCargaHub_(u, x.clientes); } finally { lc.releaseLock(); }
  }
  if (x.op === 'salvar') {
    var vs = x.valores || {};
    var soCad = Object.keys(vs).length === 1 && Object.prototype.hasOwnProperty.call(vs, 'cadastro');
    if (!pode && !(podeCad && soCad)) return { ok: false, error: 'Só gestor, gerente ou coordenação pode salvar alterações.' };
    var l = LockService.getScriptLock();
    l.waitLock(25000);
    try { return pode ? ajustesSalvar_(u, dash, conf, vs) : ajustesSalvarCadCarteira_(u, conf, esc, vs.cadastro); }
    finally { l.releaseLock(); }
  }
  return { ok: false, error: 'Operação desconhecida.' };
}

// A autorização do dash foi verificada em ajustesRotear_. Não envia a configuração das demais linhas.
function ajustesMetasProduto_(dash) {
  var a = ajustesLer_('painel', AJUSTES_DASHS.painel, 'todos', false);
  var p = a.valores.phasing_2027 || {};
  var v = {pcts:{}};
  var ids = dash === 'altalyte' ? ['alta_lyte'] : ['colostro','sos_beef'];
  ids.forEach(function(id){if(p.pcts && Array.isArray(p.pcts[id]))v.pcts[id]=p.pcts[id].slice();});
  if(dash === 'altalyte' && p.annual && p.annual.alta_lyte)
    v.annual = {alta_lyte:{units:p.annual.alta_lyte.units,price:p.annual.alta_lyte.price}};
  // Retorna somente a referência corporativa do produto autorizado.
  var ref=p.ref2026;
  if(ref&&ref.products&&ref.products[dash]&&typeof ref.source==='string'){
    v.ref2026={source:ref.source.slice(0,180),products:{}};
    v.ref2026.products[dash]=ref.products[dash];
  }
  return {ok:true,dash:dash,pode:false,valores:{phasing_2027:v},ultimo:a.ultimo,metas:true};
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

function ajustesLer_(dash, conf, esc, pode) {
  var completo = esc === 'todos';
  var L = ajustesLinhas_().linhas, junta = {}, info = {};
  L.forEach(function (r) {
    if (String(r[0]) !== dash) return;
    var ch = String(r[1]);
    if (!conf[ch] || (conf[ch].cliente && !completo && !conf[ch].carteira)) return;
    (junta[ch] = junta[ch] || [])[Number(r[2]) || 0] = String(r[3]);
    var em = r[4] instanceof Date ? r[4].getTime() : 0;
    if (!info[ch] || em > info[ch].em) info[ch] = { em: em, por: String(r[5] || '') };
  });
  var valores = {}, ultimo = null;
  Object.keys(junta).forEach(function (ch) {
    try { valores[ch] = JSON.parse(junta[ch].join('')); } catch (e) { return; }
    if (conf[ch].carteira && !completo) valores[ch] = ajustesDaCarteira_(valores[ch], esc);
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

/* ---------- cadastro do Integra: só os clientes da carteira ----------
 * Mesma regra do tools/recortar.py: técnico pela coluna tecnico (nome oficial), distrital pela
 * coluna distrital, regional pela coluna regional. Vale a carteira de antes OU de depois da
 * alteração (assim o cliente que saiu da carteira também some da versão dela). */
var AJ_TECNICOS = {
  'Alexandre Scarpa': ['Alexandre Scarpa'],
  'Alice Nasser Arantes': ['Alice Nasser', 'Alice Arantes', 'Alice Nasser Arantes'],
  'Ana Luiza Resende': ['Ana Luiza Resende'],
  'Bianca Ribeiro de Souza': ['Bianca Souza', 'Bianca Ribeiro de Souza'],
  'Fábio Nogueira Fogaça': ['Fábio Fogaça', 'Fabio Fogaca', 'Fábio Nogueira Fogaça'],
  'Gustavo Sousa Gonçalves': ['Gustavo Gonçalves', 'Gustavo Sousa Gonçalves'],
  'Itamar Aguiar': ['Itamar Aguiar'],
  'Paula Marques Tiveron': ['Paula Tiveron', 'Paula Marques Tiveron'],
  'Rafael Azevedo': ['Rafael Azevedo'],
  'Rayce Aparecida Ferreira': ['Rayce Ferreira', 'Rayce Aparecida Ferreira'],
  'Ricardo Bertola Barra': ['Ricardo Bertola', 'Ricardo Bertola Barra'],
  'Timótheo Silveira': ['Timotheo Silveira', 'Timótheo Silveira']
};
var AJ_DIST_ALIAS = { 'TIMOTHEO SILVEIRA': 'TIMOTHEO SOUZA SILVEIRA' };

function ajNorm_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}
function ajTec_(s) {
  var n = ajNorm_(s);
  for (var k in AJ_TECNICOS) if (AJ_TECNICOS[k].concat([k]).some(function (v) { return ajNorm_(v) === n; })) return ajNorm_(k);
  return '';
}
function ajDist_(s) { var n = ajNorm_(s); return AJ_DIST_ALIAS[n] || n; }

function ajNaCarteira_(esc) {
  var tec = String(esc).indexOf('T:') === 0, alvo = tec ? ajTec_(String(esc).slice(2)) : ajNorm_(esc);
  if (!alvo) return null;
  return function (x) {
    if (!x) return false;
    if (tec) return ajTec_(x.tecnico) === alvo;
    return ajDist_(x.distrital) === ajDist_(alvo) || ajNorm_(x.regional) === alvo;
  };
}

function ajustesDaCarteira_(cad, esc) {
  if (!cad || !cad.c) return cad;
  var daCarteira = ajNaCarteira_(esc);
  if (!daCarteira) return { v: cad.v, c: {} };
  var c = {};
  Object.keys(cad.c).forEach(function (k) {
    var e = cad.c[k];
    if (e && (daCarteira(e.r) || daCarteira(e.antes))) c[k] = e;
  });
  return { v: cad.v, c: c };
}

/* ---------- técnico salvando o cadastro do Integra (Fael, 15/12/2026) ----------
 * O técnico muda a ficha, a logo e o stakeholding dos clientes da carteira dele. O servidor junta
 * só as fichas da carteira dele com o que já está salvo (as dos outros ficam como estão).
 * Cada ficha só entra se: antes e depois são da carteira dele (não passa cliente para outro técnico),
 * só clientes do programa (tirar do projeto, saídas e prospectos seguem com a gestão)
 * e nada é apagado. */
function ajustesSalvarCadCarteira_(u, conf, esc, cad) {
  var daCarteira = ajNaCarteira_(esc);
  if (!daCarteira || !cad || !cad.c || typeof cad.c !== 'object') return { ok: false, error: 'Nada para salvar.' };
  var atual = ajustesLer_('integra', conf, 'todos', true).valores.cadastro || { v: 1, c: {} };
  var c = {}, aceitos = 0, ignorados = [];
  Object.keys(atual.c || {}).forEach(function (k) { c[k] = atual.c[k]; });
  Object.keys(cad.c).forEach(function (k) {
    var e = cad.c[k], s = c[k];
    if (s && JSON.stringify(s) === JSON.stringify(e)) return;   // não mudou
    var ok = e && e.r && e.onde === 'int' && daCarteira(e.r) && daCarteira(e.antes) &&
      (!s || ((daCarteira(s.r) || daCarteira(s.antes)) && s.onde === 'int'));
    if (!ok) { ignorados.push(String((e && e.r && e.r.cliente) || k)); return; }
    c[k] = { onde: e.onde, r: e.r, antes: (s && s.antes) || e.antes };
    aceitos++;
  });
  if (!aceitos) return ignorados.length ? { ok: false, error: 'Estes clientes não são da sua carteira (ou mudaram de lugar): ' + ignorados.slice(0, 5).join(', ') + '.' }
    : { ok: true, salvo: [], em: Date.now(), por: u.nome || u.email, nada: true };
  var r = ajustesSalvar_(u, 'integra', conf, { cadastro: { v: atual.v || 1, c: c } });
  if (r.ok && ignorados.length) r.ignorados = ignorados;
  return r;
}

/* ---------- conferência: rode no editor e veja o registro (Ver > Registros) ---------- */
function conferirAjustes() {
  var L = ajustesLinhas_().linhas, porDash = {};
  L.forEach(function (r) { var k = r[0] + ' > ' + r[1]; porDash[k] = (porDash[k] || 0) + String(r[3]).length; });
  Logger.log(Object.keys(porDash).length ? Object.keys(porDash).map(function (k) { return k + ': ' + porDash[k] + ' caracteres'; }).join('\n') : 'Nenhum ajuste salvo ainda.');
}

/* ---------- carga do cadastro do Integra para o Alta CRIA Hub (prioridade 4 da auditoria, Fael 17/12/2026) ----------
 * Roda uma vez: o dash Integra, aberto por alguém da gestão com o Hub ainda sem clientes do Integra, manda a lista
 * que ele mostra (publicado + cadastro salvo aqui). Grava na planilha do Hub (aba Integra e IntegraFotos), com as
 * mesmas colunas do servidor do Hub. Depois disso o cadastro do Integra é editado só no Hub. */
var INTEGRA_COLS = ['id', 'cliente', 'categoria', 'municipio', 'estado', 'regional', 'distrital', 'tecnico', 'tecnicoEmail', 'status',
  'vacasLact', 'vacasProj', 'contato1', 'tel1', 'cargo1', 'contato2', 'tel2', 'cargo2', 'compraContato', 'compraTel',
  'refAlta', 'refTel', 'altaCria', 'advGenetica', 'software', 'monitoramento', 'obs', 'logo', 'stake', 'dados',
  'saidaEm', 'motivoSaida', 'atualizadoEm', 'atualizadoPor'];
var INTEGRA_FOTOS_COLS = ['clienteId', 'pessoaId', 'foto', 'atualizadoEm'];
function integraAba_(ss, nome, cols) {
  var sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
  }
  return sh;
}
function integraCargaHub_(u, lista) {
  if (!Array.isArray(lista) || !lista.length) return { ok: false, error: 'lista vazia' };
  var ss = SpreadsheetApp.openById(HUB_PLANILHA_ID);
  var sh = integraAba_(ss, 'Integra', INTEGRA_COLS), shf = integraAba_(ss, 'IntegraFotos', INTEGRA_FOTOS_COLS);
  if (sh.getLastRow() > 1) return { ok: false, error: 'O Hub já tem clientes do Integra: a carga não roda de novo.' };
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  var STATUS = { int: 'ativo', cand: 'prospecto', out: 'saida' };
  var CAMPOS = {}; INTEGRA_COLS.forEach(function (k) { CAMPOS[k] = 1; });
  var quando = Utilities.formatDate(new Date(), 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
  var linhas = [], fotos = [], vistos = {}, n = 0;
  lista.forEach(function (e) {
    var r = e && e.r; if (!r || !r.cliente || !STATUS[e.onde]) return;
    var k = ajNorm_(r.cliente); if (vistos[k]) return; vistos[k] = 1;
    var id = 'INT-' + (++n), o = { id: id, status: STATUS[e.onde], atualizadoEm: quando, atualizadoPor: u.email + ' (carga do dash)' }, dados = {};
    Object.keys(r).forEach(function (c) {
      if (c === 'stake' || c === 'logo') return;
      if (CAMPOS[c]) o[c] = r[c] == null ? '' : String(r[c]); else if (r[c] != null && typeof r[c] !== 'object') dados[c] = r[c];
    });
    o.logo = String(r.logo || '').length <= 48000 ? String(r.logo || '') : '';
    var st = Array.isArray(r.stake) ? r.stake : [];
    o.stake = JSON.stringify(st.map(function (p) {
      var q = {}; Object.keys(p || {}).forEach(function (c) { if (c !== 'foto' && c !== 'fotoOrig') q[c] = p[c]; });
      if (p && p.foto && String(p.foto).length <= 48000 && p.id) fotos.push([id, String(p.id), String(p.foto), quando]);
      return q;
    }));
    if (o.stake.length > 48000) o.stake = '[]';   // não cabe na célula (não acontece sem as fotos)
    o.dados = JSON.stringify(dados);
    linhas.push(head.map(function (c) { return o[c] == null ? '' : String(o[c]); }));
  });
  if (linhas.length) sh.getRange(2, 1, linhas.length, head.length).setNumberFormat('@').setValues(linhas);
  if (fotos.length) shf.getRange(shf.getLastRow() + 1, 1, fotos.length, 4).setNumberFormat('@').setValues(fotos);
  registrar_(u.email, 'levou o cadastro do Integra para o Hub: ' + linhas.length + ' clientes, ' + fotos.length + ' fotos');
  return { ok: true, clientes: linhas.length, fotos: fotos.length };
}
