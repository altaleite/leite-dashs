/**
 * TROCA DAS CHAVES DOS DASHS (Fael, 23/12/2026) — arquivo "TrocaChaves" no Apps Script do login.
 *
 * Toda vez que alguém sai da equipe, as chaves de todos os dashs são trocadas: tools/trocar_chaves.py, no computador
 * de quem publica, recifra os arquivos do site e depois avisa este servidor, que passa a entregar as chaves novas.
 *
 * Nenhuma chave viaja nem é colada em lugar nenhum. Os dois lados já têm as chaves atuais (aqui, DASH_KEYS_*; lá, o
 * chaves.json) e calculam as novas com a mesma conta, a partir de um segredo feito com TODAS as chaves de carteira
 * juntas. Ninguém tem todas no navegador: cada pessoa recebe só as dela. O pedido leva só o número da troca (lote) e
 * vem assinado com esse segredo, então só quem tem o chaves.json inteiro consegue trocar.
 *
 * Se o próprio chaves.json vazar, esta conta não protege: aí é tools/atualizar.sh --rotacionar (chaves sorteadas).
 *
 * Chamada: POST {action:'trocar_chaves', pedido:<texto JSON>, prova:<HMAC do texto>}
 *   pedido = {op:'ativar'|'desfazer', lote:<32 hex>, em:<ms>, tirar:[escopos que saem], hub:<id do arquivo do Hub>}
 * 'desfazer' volta às chaves de antes da última troca (os arquivos antigos ficam no site até a limpeza).
 */
var TROCA_VALE_MS = 15 * 60e3;
var TROCA_SITE_DADOS = 'https://altaleite.github.io/leite-dashs/data/';

function trocaHmac_(texto, segredo) {
  return Utilities.computeHmacSha256Signature(texto, segredo, Utilities.Charset.UTF_8);
}
function trocaHex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }

// Segredo comum com o tools/trocar_chaves.py (função segredo). Entram só as chaves de carteira: as "todos" vão para
// o navegador de muita gente e ficam de fora. A ordem é a dos textos, igual nos dois lados.
function trocaSegredo_(mapas) {
  mapas = mapas || chaves_();
  var linhas = {};
  Object.keys(mapas).forEach(function (d) {
    var geral = mapas[d].todos && mapas[d].todos.f;
    Object.keys(mapas[d]).forEach(function (esc) {
      var e = mapas[d][esc];
      if (esc !== 'todos' && e.f !== geral) linhas[d + '|' + e.f + '|' + e.k] = 1;
    });
  });
  var l = Object.keys(linhas).sort();
  if (l.length < 20) throw new Error('chaves de carteira de menos para o segredo');
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, l.join('\n'), Utilities.Charset.UTF_8));
}
// Chave e nome de arquivo novos de uma versão, a partir do nome antigo.
function trocaNova_(segredo, lote, dash, f) {
  var fim = lote + '|' + dash + '|' + f;
  return { k: Utilities.base64Encode(trocaHmac_('k|' + fim, segredo)), f: trocaHex_(trocaHmac_('f|' + fim, segredo)).slice(0, 16) };
}
function trocaIgual_(a, b) {
  a = String(a || ''); b = String(b || '');
  var dif = a.length ^ b.length;
  for (var i = 0; i < b.length; i++) dif |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i);
  return dif === 0;
}

function trocaChaves_(pedido, prova) {
  var x;
  try { x = JSON.parse(pedido); } catch (e) { return { ok: false, error: 'pedido inválido' }; }
  if (!x || !/^[0-9a-f]{32}$/.test(x.lote) || !(Math.abs(Date.now() - Number(x.em)) < TROCA_VALE_MS)) return { ok: false, error: 'pedido inválido' };
  var trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try {
    var props = PropertiesService.getScriptProperties();
    var base = x.op === 'desfazer' ? trocaAntes_(props) : chaves_();
    var segredo = trocaSegredo_(base);
    if (!trocaIgual_(prova, trocaHex_(trocaHmac_(String(pedido), segredo)))) return { ok: false, error: 'não confere' };
    if (x.op === 'ativar') return trocaAtivar_(props, base, segredo, x);
    if (x.op === 'desfazer') return trocaDesfazer_(props, base, x);
    return { ok: false, error: 'operação desconhecida' };
  } finally { trava.releaseLock(); }
}

function trocaAntes_(props) {
  var p = props.getProperties(), out = {};
  Object.keys(p).forEach(function (k) { if (k.indexOf('TROCA_ANTES_') === 0) out[k.slice(12)] = JSON.parse(p[k]); });
  return out;
}

function trocaAtivar_(props, atuais, segredo, x) {
  var gravar = {}, tirar = Array.isArray(x.tirar) ? x.tirar : [], n = 0;
  Object.keys(atuais).forEach(function (d) {
    var novo = {};
    Object.keys(atuais[d]).forEach(function (esc) {
      if (esc !== 'todos' && tirar.indexOf(esc) >= 0) return;
      novo[esc] = trocaNova_(segredo, x.lote, d, atuais[d][esc].f); n++;
    });
    gravar['DASH_KEYS_' + d] = JSON.stringify(novo);
    gravar['TROCA_ANTES_' + d] = JSON.stringify(atuais[d]);
  });
  gravar.TROCA_LOTE = x.lote;
  // Base de clientes do Hub: o Hub lê daqui (planilha privada da Gestão), porque é outro projeto (baseAltaFonte_).
  if (/^[0-9a-f]{16}$/.test(x.hub || '')) {
    var h = trocaNova_(segredo, x.lote, 'hub', x.hub);
    kvPut_('servidor', 'base_alta_antes', kvGet_('servidor', 'base_alta') || {});
    kvPut_('servidor', 'base_alta', { url: TROCA_SITE_DADOS + 'hub/' + h.f + '.bin', k: h.k });
    SpreadsheetApp.flush();
  }
  props.setProperties(gravar);   // de uma vez só: ninguém pega metade das chaves
  registrar_('sistema', 'troca de chaves ' + x.lote.slice(0, 8) + ': ' + n + ' versões' + (tirar.length ? ', saiu ' + tirar.length : ''));
  return { ok: true, versoes: n };
}

function trocaDesfazer_(props, antes, x) {
  if (props.getProperty('TROCA_LOTE') !== x.lote) return { ok: false, error: 'esta não é a última troca' };
  var gravar = { TROCA_LOTE: '' };
  Object.keys(antes).forEach(function (d) { gravar['DASH_KEYS_' + d] = JSON.stringify(antes[d]); });
  if (x.hub) { kvPut_('servidor', 'base_alta', kvGet_('servidor', 'base_alta_antes') || {}); SpreadsheetApp.flush(); }
  props.setProperties(gravar);
  registrar_('sistema', 'troca de chaves ' + x.lote.slice(0, 8) + ' desfeita');
  return { ok: true, desfeita: true };
}
