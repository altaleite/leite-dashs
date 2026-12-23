/**
 * CONFERÊNCIA DO CÓDIGO (23/12/2026)
 * ----------------------------------
 * Este arquivo é IGUAL em todos os servidores do Alta Leite (login dos Dashs, Hub, formulário, Alta Prime e
 * envio dos lembretes). Com ele, o servidor diz qual código está rodando: uma impressão digital (hash) de cada
 * função e de cada variável do projeto. Todo dia o GitHub compara com o repositório e acusa a diferença:
 * leite-dashs, tools/conferir_codigo.js (como funciona e o que não cobre: tools/CONFERENCIA_CODIGO.md).
 *
 * Só saem nomes e hashes, nunca o conteúdo. Os nomes abaixo têm dado privado (no GitHub ficam vazios ou
 * de exemplo): deles sai só "privada", sem hash. Vale para variável e para campo de variável (ex.: CONFIG.ALERTAS).
 * Variável ou campo novo com e-mail, id ou chave entra nesta lista.
 */
var CONFERENCIA_PRIVADAS_ = ['SEED_EQUIPE', 'AVISO_NOVOS_EXCLUIR', 'ACESSO_TODOS', 'ACESSO_DONO', 'BASE_ALTA_FONTE', 'FILA_ID', 'ALERTAS', 'ALERTAS_ERRO'];

function conferencia_() {
  var g = globalThis, out = {};
  Object.keys(g).sort().forEach(function (nome) {
    var v = g[nome], t = null;
    if (CONFERENCIA_PRIVADAS_.indexOf(nome) >= 0) { out[nome] = 'privada'; return; }
    try {
      t = typeof v === 'function' ? String(v) : JSON.stringify(v, function (k, x) { return CONFERENCIA_PRIVADAS_.indexOf(k) >= 0 ? 'privada' : typeof x === 'function' || x instanceof RegExp ? String(x) : x; });
    } catch (e) { return; }
    if (t === undefined || t === null || t.indexOf('[native code]') >= 0) return; // coisas do próprio Google
    out[nome] = conferenciaHash_(t);
  });
  return out;
}
function conferenciaHash_(t) {
  var b5 = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t.replace(/\r/g, ''), Utilities.Charset.UTF_8);
  return Array.prototype.slice.call(b5, 0, 5).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
// Um hash só, do projeto inteiro.
function conferenciaResumo_() { return conferenciaHash_(JSON.stringify(conferencia_())); }
// Resposta do endereço do servidor com ?conferencia=1. Chame antes de qualquer outra coisa no doGet.
function conferenciaResposta_(mais) {
  var r = { ok: true, codigo: conferencia_() };
  Object.keys(mais || {}).forEach(function (k) { r[k] = mais[k]; });
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
