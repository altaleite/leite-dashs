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
 * Operação única (sem chave/segredo compartilhado):
 *  - nivel { email, token, expires } -> { ok, email, nome, prime: 'admin' | 'usuario' | '', admins }
 *    Sessão do próprio usuário (portal e servidor do Prime). "admins" (e-mail e nome dos
 *    administradores Prime ativos) só vai para quem tem Prime: o servidor do Prime usa essa lista
 *    como destinatários dos e-mails de encomenda.
 */
function primeRota_(x) {
  if (x.op === 'nivel') {
    var u = sessaoValida_(x.email, x.token, x.expires);
    if (!u) return { ok: false };
    var lista = primeLista_(), eu = lista.filter(function (p) { return p.email === u.email; }), nivel = eu.length ? eu[0].prime : '';
    var r = { ok: true, email: u.email, nome: u.nome, prime: nivel };
    if (nivel) r.admins = lista.filter(function (p) { return p.prime === 'admin'; }).map(function (p) { return { email: p.email, nome: p.nome }; });
    return r;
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
    if (email && ativo && n) out.push({ email: email, nome: String(cN >= 0 ? v[i][cN] || '' : ''), prime: n });
  }
  return out;
}


// Conferência no editor (botão Executar): quem tem Prime hoje.
function conferirPrime() {
  primeLista_().forEach(function (p) { Logger.log(p.prime + '  ' + p.email + '  ' + p.nome); });
}
