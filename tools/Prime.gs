/**
 * ALTA PRIME — permissão central (14/12/2026). Arquivo NOVO no Apps Script do login dos Dashs Leite.
 * Usa sessaoValida_ e json_ do Código. Atende pelo doPost do Gestao.gs (acao 'prime').
 *
 * Quem entra no Alta Prime e quem administra é decidido SÓ aqui, na aba Acessos,
 * coluna "prime" (cabeçalho na linha 1):
 *    Admin   -> usa o Prime e administra (fila, touros, saldos, bases) e recebe os e-mails de encomenda.
 *    Usuário -> usa o Prime (catálogo e as próprias encomendas).
 *    vazio   -> sem acesso ao Prime (ser Gestor, Técnico etc. NÃO dá acesso ao Prime).
 * Vale só com ativo = SIM. Mudou na planilha, vale em até 1 minuto no Prime.
 *
 * Operações:
 *  - nivel  { email, token, expires }  -> { ok, email, nome, prime: 'admin' | 'usuario' | '' }
 *           (sessão do próprio usuário; usada pelo portal e pelo servidor do Prime)
 *  - admins { chave }                  -> { ok, admins: [{ email, nome }] }  (só o servidor do Prime,
 *           com a chave PRIME_SERVICE_KEY igual nos dois projetos)
 */
function primeRota_(x) {
  if (x.op === 'nivel') {
    var u = sessaoValida_(x.email, x.token, x.expires);
    if (!u) return { ok: false };
    return { ok: true, email: u.email, nome: u.nome, prime: primeNivelDe_(u.email) };
  }
  if (x.op === 'admins') {
    var key = PropertiesService.getScriptProperties().getProperty('PRIME_SERVICE_KEY');
    if (!key || typeof x.chave !== 'string' || !primeIgual_(x.chave, key)) return { ok: false };
    return { ok: true, admins: primeLista_().filter(function (p) { return p.prime === 'admin'; }).map(function (p) { return { email: p.email, nome: p.nome }; }) };
  }
  return { ok: false };
}

function primeNivelTexto_(v) {
  var s = String(v || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/^adm/.test(s)) return 'admin';
  if (/^(usuari|sim$)/.test(s)) return 'usuario';
  return '';
}

// Lê a aba Acessos pelo cabeçalho (coluna "prime"), sem depender da posição.
function primeLista_() {
  var v = abaAcessos_().getDataRange().getValues(), h = v[0].map(function (x) { return String(x).trim().toLowerCase(); });
  var cE = h.indexOf('email'), cN = h.indexOf('nome'), cA = h.indexOf('ativo'), cP = h.indexOf('prime');
  if (cE < 0 || cA < 0 || cP < 0) return [];
  var out = [];
  for (var i = 1; i < v.length; i++) {
    var email = norm_(v[i][cE]), ativo = String(v[i][cA] || '').trim().toUpperCase() === 'SIM', n = primeNivelTexto_(v[i][cP]);
    if (email && ativo && n) out.push({ email: email, nome: String(cN >= 0 ? v[i][cN] : '' || ''), prime: n });
  }
  return out;
}

function primeNivelDe_(email) {
  var p = primeLista_().filter(function (x) { return x.email === norm_(email); });
  return p.length ? p[0].prime : '';
}

function primeIgual_(a, b) {
  if (a.length !== b.length) return false;
  var d = 0;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Conferência no editor (botão Executar): quem tem Prime hoje.
function conferirPrime() {
  primeLista_().forEach(function (p) { Logger.log(p.prime + '  ' + p.email + '  ' + p.nome); });
  Logger.log('Chave do servidor Prime configurada: ' + !!PropertiesService.getScriptProperties().getProperty('PRIME_SERVICE_KEY'));
}
