/**
 * PAINEL DE ACESSOS — quem entra nos Dashs Leite, quanto e o quê (Fael, 08/12/2026).
 * Arquivo NOVO ("Acessos") no mesmo Apps Script do login (usa sessaoValida_, papel_,
 * registrar_, abaAcessos_, json_, R_ e limpa_ dos outros arquivos).
 *
 * 1) registrarUso_: o portal avisa quando a pessoa abre um dash (dash.html) ou uma tela
 *    da Gestão do Leite (navegacao.js). Vira uma linha na aba Registro: "dash: cria",
 *    "tela: equipe". Antes de 08/12/2026 a aba só tinha "login" e "abriu: ..." (entrada no portal).
 * 2) acessosRota_: a tela gestao/acessos.html lê a aba Registro + a aba Acessos.
 *    Só Gestor/Gerente e Coordenador(a) (papel 'total'). Gestor de pasta não vê.
 *
 * Ganchos nos outros arquivos (1 linha cada):
 *  - Codigo.gs, doGet:      case 'uso': return json_(registrarUso_(p.email, p.token, p.expires, p.d));
 *  - Gestao.gs, gestaoRotear_: if (mod === 'acessos') return acessosRota_(rota, met, corpo, x);
 */

var ACESSOS_DIAS_MAX = 400;   // quanto do histórico vai para a tela

function registrarUso_(email, token, expires, d) {
  var u = sessaoValida_(email, token, expires);
  if (!u) return { ok: false };
  d = String(d || '').toLowerCase().trim();
  if (!/^(g:)?[a-z0-9_-]{1,30}$/.test(d)) return { ok: false };
  registrar_(u.email, d.indexOf('g:') === 0 ? 'tela: ' + d.slice(2) : 'dash: ' + d);
  return { ok: true };
}

function acessosRota_(rota, met, x, pedido) {
  var u = sessaoValida_(pedido.email, pedido.token, pedido.expires);
  if (!u) return R_({ error: 'Entre no portal de novo.' }, 401);
  if (papel_(u) !== 'total') return R_({ error: 'O painel de acessos é só da gerência e coordenação.' }, 403);
  if (rota === '/api/admin/acessos' && met === 'GET') return R_(acessosDados_());
  return R_({ error: 'Não encontrado.' }, 404);
}

// Tipo de cada linha do Registro:
//  L = login (código por e-mail) · P = entrou no portal · D = abriu um dash
//  T = abriu uma tela da Gestão · E = salvou/alterou algo na Gestão · A = salvou alteração num dash
function acessosTipo_(t) {
  t = String(t || '');
  if (t === 'login') return ['L', ''];
  if (t.indexOf('abriu:') === 0) return ['P', ''];
  if (t.indexOf('dash: ') === 0) return ['D', t.slice(6).trim()];
  if (t.indexOf('tela: ') === 0) return ['T', t.slice(6).trim()];
  var m = t.match(/^gestão (\w+):/);
  if (m) return ['E', m[1]];
  if (t.indexOf('avaliação:') === 0) return ['E', 'avaliacao'];
  m = t.match(/^salvou ajuste: (\w+)/);
  if (m) return ['A', m[1]];   // botão "Salvar alteração" dentro de um dash
  return ['O', t.slice(0, 40)];
}

function acessosDados_() {
  var ss = SpreadsheetApp.getActive();
  var desde = Date.now() - ACESSOS_DIAS_MAX * 864e5;
  var eventos = [], emails = {};
  var reg = ss.getSheetByName('Registro');
  if (reg && reg.getLastRow() > 0) {
    reg.getRange(1, 1, reg.getLastRow(), 3).getValues().forEach(function (r) {
      var quando = r[0] instanceof Date ? r[0].getTime() : NaN;
      if (!(quando >= desde)) return;
      var em = String(r[1] || '').trim().toLowerCase();
      if (!em) return;
      var tp = acessosTipo_(r[2]);
      eventos.push([quando, em, tp[0], tp[1]]);
      emails[em] = 1;
    });
  }
  var pessoas = [], vistos = {};
  abaAcessos_().getDataRange().getValues().slice(1).forEach(function (r) {
    var em = String(r[0] || '').trim().toLowerCase();
    if (!em || vistos[em]) return;
    vistos[em] = 1;
    var p = { email: em, nome: String(r[1] || ''), perfil: String(r[2] || ''), ativo: String(r[4] || '').trim().toUpperCase() === 'SIM', carteira: String(r[5] || '').trim() };
    p.papel = papel_(p);
    pessoas.push(p);
  });
  // E-mails que aparecem no Registro mas saíram da planilha de acessos
  Object.keys(emails).forEach(function (em) {
    if (!vistos[em]) pessoas.push({ email: em, nome: '', perfil: '(fora da planilha)', ativo: false, carteira: '', papel: '' });
  });
  return { agora: Date.now(), pessoas: pessoas, eventos: eventos, fuso: Session.getScriptTimeZone() };
}
