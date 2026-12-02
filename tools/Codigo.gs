/**
 * DASHS LEITE ALTA — servidor de login e liberação (Google Apps Script)
 *
 * Fica "dentro" da planilha "Acessos Dashs Leite" (Extensões > Apps Script).
 * Aba "Acessos", linha 1 = cabeçalho, uma pessoa por linha:
 *   A: email | B: nome | C: perfil | D: dashs | E: ativo | F: carteira
 *   C: Gestor  -> vê tudo.
 *      Técnico -> sem Painel; CRIA e Integra só os clientes dele (F); Cashback completo.
 *      Distrital -> sem Painel; CRIA, Integra e Cashback só os clientes dele (F).
 *   D: "todos" ou a lista separada por vírgula: painel, cria, integra, cashback
 *      (restringe ainda mais; nunca libera além do perfil).
 *   E: SIM libera; qualquer outra coisa bloqueia na hora (mesmo quem já entrou).
 *   F: carteira: nome do técnico ou do distrital (lista suspensa). Gestor deixa vazio.
 *   As listas suspensas são criadas pela função configurarPlanilha (rodar uma vez).
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   DASH_KEYS_<dash> = chaves de cada dash (gravadas pela função configurarChaves, enviada à parte)
 *   SEGREDO   = gerado sozinho na primeira execução (não mexer)
 *
 * Implantar: Implantar > Nova implantação > App da Web
 *   Executar como: Eu  |  Quem pode acessar: Qualquer pessoa
 * A URL /exec gerada vai no auth.js (APPS_SCRIPT_URL).
 */

var DIAS_SESSAO = 7;          // depois disso, pede código de novo
var MIN_CODIGO = 10;          // validade do código enviado por e-mail
var MAX_TENTATIVAS = 5;       // erros de código antes de bloquear por 15 min

// Rode esta função uma vez no editor (botão Executar) para autorizar o e-mail e a planilha.
function autorizar() { abaAcessos_(); MailApp.getRemainingDailyQuota(); }

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    switch (p.action) {
      case 'request_code': return json_(pedirCodigo_(p.email));
      case 'verify_code':  return json_(conferirCodigo_(p.email, p.code));
      case 'verify':       return json_({ ok: !!sessaoValida_(p.email, p.token, p.expires) });
      case 'dash_keys':    return json_(chavesDashs_(p.email, p.token, p.expires));
      default:             return json_({ ok: false, error: 'ação desconhecida' });
    }
  } catch (err) {
    return json_({ ok: false, error: 'erro no servidor' });
  }
}

/* ---------- planilha ---------- */
function pessoa_(email) {
  email = norm_(email);
  if (!email) return null;
  var linhas = abaAcessos_().getDataRange().getValues();
  for (var i = 1; i < linhas.length; i++) {
    var r = linhas[i];
    if (norm_(r[0]) === email) {
      return {
        email: email,
        nome: String(r[1] || ''),
        perfil: String(r[2] || ''),
        dashs: String(r[3] || '').toLowerCase().replace(/\s/g, ''),
        ativo: String(r[4] || '').trim().toUpperCase() === 'SIM',
        carteira: String(r[5] || '').trim()
      };
    }
  }
  return null;
}

/* ---------- login por código ---------- */
function pedirCodigo_(email) {
  var u = pessoa_(email);
  // Mesma resposta para e-mail não cadastrado: não revela quem está na lista.
  if (!u || !u.ativo) return { ok: false, error: 'E-mail sem acesso. Fale com o Rafael.' };
  var cache = CacheService.getScriptCache();
  if (cache.get('bloq:' + u.email)) return { ok: false, error: 'Muitas tentativas. Aguarde 15 minutos.' };
  var codigo = String(Math.floor(100000 + Math.random() * 900000));
  cache.put('cod:' + u.email, codigo, MIN_CODIGO * 60);
  cache.remove('tent:' + u.email);
  MailApp.sendEmail({
    to: u.email,
    subject: 'Código de acesso · Dashs Leite Alta',
    body: 'Seu código: ' + codigo + '\n\nVale por ' + MIN_CODIGO + ' minutos. Se não foi você, ignore este e-mail.'
  });
  return { ok: true };
}

function conferirCodigo_(email, codigo) {
  var u = pessoa_(email);
  if (!u || !u.ativo) return { ok: false, error: 'E-mail sem acesso.' };
  var cache = CacheService.getScriptCache();
  if (cache.get('bloq:' + u.email)) return { ok: false, error: 'Muitas tentativas. Aguarde 15 minutos.' };
  var certo = cache.get('cod:' + u.email);
  if (!certo || String(codigo).trim() !== certo) {
    var t = Number(cache.get('tent:' + u.email) || 0) + 1;
    cache.put('tent:' + u.email, String(t), 900);
    if (t >= MAX_TENTATIVAS) { cache.put('bloq:' + u.email, '1', 900); cache.remove('cod:' + u.email); }
    return { ok: false, error: 'Código incorreto ou vencido.' };
  }
  cache.remove('cod:' + u.email);
  var expires = Date.now() + DIAS_SESSAO * 864e5;
  registrar_(u.email, 'login');
  return { ok: true, email: u.email, token: assinar_(u.email, expires), expires: expires };
}

/* ---------- sessão ---------- */
function sessaoValida_(email, token, expires) {
  var u = pessoa_(email);
  if (!u || !u.ativo) return null;
  if (!(Number(expires) > Date.now())) return null;
  if (String(token) !== assinar_(u.email, Number(expires))) return null;
  return u;
}

// Qual versão de cada dash a pessoa recebe (null = não recebe).
function escopo_(u, dash) {
  var p = u.perfil.toLowerCase();
  if (p.indexOf('gestor') === 0 || p.indexOf('gerente') === 0) return 'todos';
  if (p.indexOf('t') === 0) {            // Técnico
    if (dash === 'painel') return null;
    if (dash === 'cashback') return 'todos';   // Cashback completo, mesmo sem carteira
    return u.carteira ? 'T:' + u.carteira : null;
  }
  if (!u.carteira) return null;
  if (p.indexOf('distrital') === 0 || p.indexOf('regional') === 0) {   // Regional = carteira da regional
    if (dash === 'painel') return null;
    return u.carteira;
  }
  return null;
}

function chavesDashs_(email, token, expires) {
  var u = sessaoValida_(email, token, expires);
  if (!u) return { ok: false, error: 'Sessão inválida. Entre novamente.' };
  var todas = chaves_();
  var ids = u.dashs === 'todos' ? Object.keys(todas) : u.dashs.split(',');
  var dashs = {}, recorte = false;
  ids.forEach(function (id) {
    var esc = escopo_(u, id);
    var e = esc && todas[id] && todas[id][esc];
    if (e) { dashs[id] = { k: e.k, f: e.f, carteira: esc !== 'todos' }; if (esc !== 'todos') recorte = true; }
  });
  registrar_(u.email, 'abriu: ' + Object.keys(dashs).join(',') + (recorte ? ' [' + u.carteira + ']' : ''));
  return { ok: true, perfil: u.perfil, carteira: recorte ? u.carteira : '', nome: u.nome, dashs: dashs };
}

// Chaves guardadas uma propriedade por dash (DASH_KEYS_painel, DASH_KEYS_cria...).
function chaves_() {
  var props = PropertiesService.getScriptProperties().getProperties(), out = {};
  Object.keys(props).forEach(function (k) {
    if (k.indexOf('DASH_KEYS_') === 0) out[k.slice(10)] = JSON.parse(props[k]);
  });
  return out;
}

/* ---------- planilha padronizada (rodar uma vez, e de novo se a lista mudar) ---------- */
var PERFIS = ['Gestor', 'Técnico', 'Distrital', 'Regional'];
var TECNICOS = ['Alexandre Scarpa', 'Alice Nasser Arantes', 'Ana Luiza Resende', 'Bianca Ribeiro de Souza', 'Fábio Nogueira Fogaça', 'Gustavo Sousa Gonçalves', 'Itamar Aguiar', 'Paula Marques Tiveron', 'Rafael Azevedo', 'Rayce Aparecida Ferreira', 'Ricardo Bertola Barra', 'Timótheo Silveira'];
var OPCOES_DASHS = ['todos', 'cria,integra,cashback', 'cria,integra', 'cria', 'integra', 'cashback',
  'painel'];
var DISTRITAIS = ['ANDRE NAVARRO LOBATO', 'CLEONIR PROVENCI', "DARCI ANTONIO D'ANUNCIO", 'FRANCISCO HERMANO QUEIROZ CAVALCANTI', 'GLAUCO BARREIROS FREIRE', 'JORGE CARLOS DA SILVA DUARTE', 'JUSSARA FERNANDA MARTINS', 'LUIZ HENRIQUE LOPES COUTO', 'MARCO ANTONIO LOPES DE OLIVEIRA', 'MARCOS FLORIANO LONGAS', 'RODRIGO DA CUNHA RODRIGUES', 'RODRIGO DE PAULA LONGO DA CUNHA', 'RODRIGO GIRARDI FRIGONI', 'RODRIGO TAVEIRA PEIXOTO', 'SUSIANDRA KLOSTER MUNHOZ', 'TIAGO MOREIRA CARRARA', 'TIMOTHEO SOUZA SILVEIRA', 'WESLEY BEZERRA BANDEIRA'];

function configurarPlanilha() {
  var aba = abaAcessos_();
  aba.setName('Acessos');
  var cab = ['email', 'nome', 'perfil', 'dashs', 'ativo', 'carteira'];
  aba.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold')
    .setBackground('#153D88').setFontColor('#ffffff');
  aba.setFrozenRows(1);
  var n = Math.max(aba.getMaxRows() - 1, 300);
  if (aba.getMaxRows() < n + 1) aba.insertRowsAfter(aba.getMaxRows(), n + 1 - aba.getMaxRows());
  function lista(col, valores, ajuda) {
    var regra = SpreadsheetApp.newDataValidation().requireValueInList(valores, true)
      .setAllowInvalid(false).setHelpText(ajuda).build();
    aba.getRange(2, col, n, 1).setDataValidation(regra);
  }
  lista(3, PERFIS, 'Gestor vê tudo. Técnico e Distrital: sem Painel e só a própria carteira (técnico vê o Cashback completo).');
  lista(4, OPCOES_DASHS, 'Quais dashs a pessoa vê.');
  lista(5, ['SIM', 'NÃO'], 'SIM libera o acesso; NÃO bloqueia na hora.');
  lista(6, TECNICOS.concat(DISTRITAIS), 'Técnico: escolha o nome do técnico. Distrital: o nome do distrital. Gestor: deixe vazio.');
  // destaca linha de Distrital sem carteira
  var faixa = aba.getRange(2, 1, n, 6);
  var regras = [];
  regras.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND(OR($C2="Distrital",$C2="Técnico"),$F2="")').setBackground('#FDE2E1').setRanges([faixa]).build());
  regras.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=$E2="NÃO"').setFontColor('#9AA3B2').setRanges([faixa]).build());
  aba.setConditionalFormatRules(regras);
  aba.autoResizeColumns(1, 6);
}

/* ---------- utilidades ---------- */
function assinar_(email, expires) {
  var props = PropertiesService.getScriptProperties();
  var segredo = props.getProperty('SEGREDO');
  if (!segredo) { segredo = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SEGREDO', segredo); }
  var sig = Utilities.computeHmacSha256Signature(email + '|' + expires, segredo);
  return Utilities.base64EncodeWebSafe(sig).replace(/=+$/, '');
}

// Aba "Registro" (criada sozinha): quem entrou e quando.
function registrar_(email, oque) {
  try {
    var ss = SpreadsheetApp.getActive();
    var aba = ss.getSheetByName('Registro') || ss.insertSheet('Registro');
    aba.appendRow([new Date(), email, oque]);
  } catch (e) {}
}

// Aba "Acessos" ou, se não existir, a primeira aba da planilha.
function abaAcessos_() {
  var ss = SpreadsheetApp.getActive();
  return ss.getSheetByName('Acessos') || ss.getSheets()[0];
}

function norm_(s) { return String(s || '').trim().toLowerCase(); }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}


/* ---------- conferência: rode e veja o registro (Ver > Registros) ---------- */
function conferir() {
  var ch = chaves_();
  Logger.log('Chaves: ' + Object.keys(ch).map(function (d) { return d + ' (' + Object.keys(ch[d]).length + ' versões)'; }).join(', '));
  var linhas = abaAcessos_().getDataRange().getValues().slice(1);
  linhas.forEach(function (r) {
    if (!r[0]) return;
    var u = pessoa_(r[0]);
    var ids = u.dashs === 'todos' ? Object.keys(ch) : u.dashs.split(',');
    var vê = ids.map(function (id) { var e = escopo_(u, id); return e && ch[id] && ch[id][e] ? id + (e === 'todos' ? '' : '*') : null; })
      .filter(Boolean);
    Logger.log((u.ativo ? 'ATIVO   ' : 'BLOQUEADO') + ' ' + u.email + ' | ' + u.perfil + ' | ' + (u.carteira || '-') + ' -> ' + (vê.join(', ') || 'NADA'));
  });
  Logger.log('* = só a carteira');
}
