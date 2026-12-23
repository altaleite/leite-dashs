/**
 * Técnicos dos programas para a atualização dos dashs (pedido do Fael, 23/12/2026).
 *
 * O tools/atualizar.sh chama POST {action:'hub_tecnicos', ts, prova} (tools/tecnicos_hub.py) e recebe do Hub só
 * código, cliente, situação e técnico dos clientes do CRIA e do Integra. Assim a base publicada sai com o mesmo
 * técnico do Hub, sem lista à parte. Só leitura.
 *
 * Quem pode chamar: só quem tem o chaves.json inteiro. A prova é o HMAC de 'hub_tecnicos|<ts>' com o mesmo segredo da
 * troca de chaves (trocaSegredo_, TrocaChaves.gs), aceita por 15 minutos. Nenhuma chave trafega e não há propriedade
 * nova para configurar.
 */
function hubTecnicos_(ts, prova) {
  if (!(Math.abs(Date.now() - Number(ts)) < TROCA_VALE_MS)) return { ok: false, error: 'pedido vencido' };
  if (!trocaIgual_(prova, trocaHex_(trocaHmac_('hub_tecnicos|' + ts, trocaSegredo_())))) return { ok: false, error: 'não confere' };
  var so = function (c) { return { id: c.id, cliente: c.cliente, status: c.status, tecnico: String(c.tecnico || '').trim() }; };
  return { ok: true, em: new Date().toISOString(), cria: hubLer_().map(so), integra: hubLerIntegra_().map(so) };
}

function hubLerIntegra_() {
  var sh = SpreadsheetApp.openById(HUB_PLANILHA_ID).getSheetByName('Integra');
  if (!sh || sh.getLastRow() < 2) return [];
  var v = sh.getDataRange().getDisplayValues(), h = v[0], out = [];
  for (var i = 1; i < v.length; i++) {
    var c = {};
    h.forEach(function (k, j) { c[k] = v[i][j]; });
    c.id = String(c.id || '').trim();
    if (c.id && c.cliente) out.push(c);
  }
  return out;
}
