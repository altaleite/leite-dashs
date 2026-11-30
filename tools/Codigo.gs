/**
 * DASHS LEITE ALTA — servidor de login e liberação (Google Apps Script)
 *
 * Fica "dentro" da planilha "Acessos Dashs Leite" (Extensões > Apps Script).
 * Aba "Acessos", linha 1 = cabeçalho, uma pessoa por linha:
 *   A: email | B: nome | C: perfil (Gestor / Técnico) | D: dashs | E: ativo
 *   D aceita "todos" ou a lista separada por vírgula: painel, cria, integra, cashback
 *   E: SIM libera; qualquer outra coisa bloqueia na hora (mesmo quem já entrou).
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   DASH_KEYS = conteúdo do arquivo chaves.json (enviado pelo Claude, nunca vai ao GitHub)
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
        ativo: String(r[4] || '').trim().toUpperCase() === 'SIM'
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

function chavesDashs_(email, token, expires) {
  var u = sessaoValida_(email, token, expires);
  if (!u) return { ok: false, error: 'Sessão inválida. Entre novamente.' };
  var todas = JSON.parse(PropertiesService.getScriptProperties().getProperty('DASH_KEYS') || '{}');
  var ids = u.dashs === 'todos' ? Object.keys(todas) : u.dashs.split(',');
  var dashs = {};
  ids.forEach(function (id) { if (todas[id]) dashs[id] = todas[id]; });
  registrar_(u.email, 'abriu: ' + Object.keys(dashs).join(','));
  return { ok: true, perfil: u.perfil, nome: u.nome, dashs: dashs };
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
