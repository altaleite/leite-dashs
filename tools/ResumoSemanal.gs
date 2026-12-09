/**
 * RESUMO SEMANAL POR E-MAIL (pedido do Fael, 09/12/2026) — arquivo "ResumoSemanal" no Apps Script do login.
 *
 * Toda segunda às 7h cada pessoa ativa da aba Acessos recebe um e-mail com a própria carteira:
 *   Técnico / Distrital: vendas do ano e do mês x meta 2027 (ou x ano anterior), por produto,
 *                        posição no ranking e os clientes sem compra há mais de 90 dias.
 *   Gestor, Gestor de pasta, Coordenador(a): ranking dos técnicos e distritais e total de alertas.
 *   Administrativo com carteira: igual ao técnico. Regional: não recebe (ainda não há versão).
 * Mesma regra dos dashs: ninguém recebe cliente de outra carteira (o escopo vem do escopo_ do Codigo).
 *
 * Dados: data/metas/resumo.bin do site (gerado pelo tools/gerar.py junto com o dash Metas),
 * aberto com a chave RESUMO_KEY das propriedades do script. O e-mail só é tão novo quanto a
 * última base de vendas publicada, e diz "vendas até DD/MM/AAAA".
 *
 * Como usar:
 *   1. enviarResumoTeste      -> manda só para você (dono do script) 3 exemplos: gestor, um técnico e um distrital.
 *   2. instalarGatilhoResumo  -> liga o envio toda segunda às 7h (só depois do ok no teste).
 *   3. removerGatilhoResumo   -> desliga.
 * Não precisa de implantação nova: gatilho e e-mail rodam direto no script.
 */
var RESUMO_URL = 'https://altaleite.github.io/leite-dashs/data/metas/resumo.bin';
var DASH_METAS_URL = 'https://altaleite.github.io/leite-dashs/dash.html?d=metas';
var MESES_R = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function enviarResumoSemanal() {
  var R = lerResumo_();
  var linhas = abaAcessos_().getDataRange().getValues().slice(1), n = 0, pulou = [];
  linhas.forEach(function (r) {
    if (!r[0]) return;
    var u = pessoa_(r[0]);
    if (!u || !u.ativo) return;
    if (u.dashs !== 'todos' && u.dashs.split(',').indexOf('metas') < 0) return;
    var m = montarEmail_(R, u);
    if (!m) { pulou.push(u.email); return; }
    MailApp.sendEmail({ to: u.email, subject: m.assunto, htmlBody: m.html, name: 'Dashs Leite Alta' });
    n++;
  });
  registrar_('sistema', 'resumo semanal: ' + n + ' e-mails (vendas até ' + R.corte + ')');
  Logger.log(n + ' e-mails enviados. Sem resumo para: ' + (pulou.join(', ') || 'ninguém'));
}

function enviarResumoTeste() {
  var R = lerResumo_(), eu = Session.getEffectiveUser().getEmail();
  var esc = Object.keys(R.escopos);
  var tec = esc.filter(function (k) { return k.indexOf('T:') === 0 && R.escopos[k].total.real > 0; })[0];
  var dis = esc.filter(function (k) { return k !== 'todos' && k.indexOf('T:') !== 0 && R.escopos[k].total.real > 0; })[0];
  [{ perfil: 'Gestor', carteira: '' }, { perfil: 'Técnico', carteira: tec.slice(2) }, { perfil: 'Distrital', carteira: dis }].forEach(function (x) {
    var u = { email: eu, nome: 'Teste', perfil: x.perfil, dashs: 'todos', ativo: true, carteira: x.carteira };
    var m = montarEmail_(R, u);
    MailApp.sendEmail({ to: eu, subject: '[TESTE] ' + m.assunto, htmlBody: m.html, name: 'Dashs Leite Alta' });
  });
  Logger.log('3 e-mails de teste enviados para ' + eu + ' (vendas até ' + R.corte + ')');
}

function instalarGatilhoResumo() {
  removerGatilhoResumo();
  ScriptApp.newTrigger('enviarResumoSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
  Logger.log('Resumo semanal ligado: toda segunda às 7h.');
}

function removerGatilhoResumo() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'enviarResumoSemanal') ScriptApp.deleteTrigger(t);
  });
}

/* ---------- leitura do arquivo cifrado ---------- */
function lerResumo_() {
  var k = PropertiesService.getScriptProperties().getProperty('RESUMO_KEY');
  if (!k) throw new Error('Falta a chave RESUMO_KEY (rode o arquivo de chaves do dash Metas).');
  var chave = Utilities.base64Decode(k);
  var b = UrlFetchApp.fetch(RESUMO_URL + '?t=' + Date.now()).getContent();
  var nonce = b.slice(0, 16), tag = b.slice(16, 48), ct = b.slice(48);
  var conf = Utilities.computeHmacSha256Signature(nonce.concat(ct), chave);
  for (var i = 0; i < 32; i++) if (conf[i] !== tag[i]) throw new Error('resumo.bin não confere com a chave');
  var pt = [], bloco = 0;
  for (var p = 0; p < ct.length; p += 32, bloco++) {
    var cont = [(bloco >>> 24) & 255, (bloco >>> 16) & 255, (bloco >>> 8) & 255, bloco & 255].map(function (x) { return x << 24 >> 24; });
    var ks = Utilities.computeHmacSha256Signature(nonce.concat(cont), chave);
    for (var j = 0; j < 32 && p + j < ct.length; j++) pt.push(((ct[p + j] ^ ks[j]) & 255) << 24 >> 24);
  }
  var txt = Utilities.ungzip(Utilities.newBlob(pt, 'application/x-gzip')).getDataAsString('UTF-8');
  return JSON.parse(txt);
}

/* ---------- e-mail ---------- */
function brlR_(v) {
  if (v == null) return '–';
  var a = Math.abs(v);
  if (a >= 1e6) return 'R$ ' + (v / 1e6).toFixed(2).replace('.', ',') + ' mi';
  if (a >= 1e3) return 'R$ ' + (v / 1e3).toFixed(1).replace('.', ',') + ' mil';
  return 'R$ ' + Math.round(v);
}
function pctR_(v, sinal) {
  if (v == null || !isFinite(v)) return '–';
  var s = (v * 100).toFixed(1).replace('.', ',') + '%';
  return sinal && v > 0 ? '+' + s : s;
}
function corR_(v, alvo) { return v == null ? '#14213d' : (v >= (alvo || 0) ? '#1e8e4f' : '#c0392b'); }

function montarEmail_(R, u) {
  var esc = escopo_(u, 'metas');
  if (!esc) return null;
  var d = R.escopos[esc];
  if (!d) return null;
  var temMeta = R.ano === R.ano_meta, mesNome = MESES_R[R.mes - 1];
  var velho = (new Date() - parseData_(R.corte)) / 864e5 > 10;
  var td = 'padding:6px 8px;border-bottom:1px solid #eef1f6;text-align:right;white-space:nowrap';
  var th = 'padding:6px 8px;background:#eef2f8;text-align:right;font-weight:700;white-space:nowrap';
  var h = '<div style="font-family:Lato,Arial,sans-serif;color:#14213d;max-width:680px">' +
    '<div style="background:#153D88;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0">' +
    '<div style="font-size:20px;font-weight:900">Resumo semanal' + (esc === 'todos' ? ' · Leite' : ' · ' + esc.replace(/^T:/, '')) + '</div>' +
    '<div style="opacity:.85;font-size:13px">Vendas até ' + R.corte + '</div></div><div style="border:1px solid #e3e8f0;border-top:0;padding:16px 20px;border-radius:0 0 10px 10px">';
  if (velho) h += '<p style="background:#fff4c2;padding:8px 10px;border-radius:6px;font-size:13px">A base de vendas não foi atualizada desde ' + R.corte + '. Os números são os mesmos da última semana.</p>';
  if (esc === 'todos') {
    ['Técnico', 'Distrital'].forEach(function (t) {
      var l = (d.ranking[t] || []).filter(function (x) { return x.valor != null; });
      if (!l.length) return;
      var tv = l[0].tipo_valor === 'meta' ? '% da meta' : 'crescimento sobre ' + (R.ano - 1);
      h += '<h3 style="color:#153D88;margin:14px 0 6px">' + t + 's: ranking por ' + tv + '</h3><table style="border-collapse:collapse;width:100%;font-size:13px"><tr><th style="' + th + ';text-align:left">' + t + '</th><th style="' + th + '">' + (l[0].tipo_valor === 'meta' ? '% da meta' : 'vs ' + (R.ano - 1)) + '</th><th style="' + th + ';white-space:normal">% da meta ' + R.ano_meta + ' em clientes sem compra há +90 dias</th></tr>';
      l.forEach(function (x, i) {
        if (i >= 3 && i < l.length - 3) return;
        if (i === 3 && l.length > 6) h += '<tr><td colspan="3" style="' + td + ';text-align:center;color:#5b6b82">…</td></tr>';
        var al = d.alerta[t + '|' + x.nome] || { meta: 0, meta_ano: 0 };
        h += '<tr><td style="' + td + ';text-align:left">' + (i + 1) + 'º ' + x.nome + '</td><td style="' + td + ';color:' + corR_(x.valor, x.tipo_valor === 'meta' ? 1 : 0) + ';font-weight:700">' + pctR_(x.valor, x.tipo_valor !== 'meta') + '</td><td style="' + td + ';color:#5b6b82">' + pctR_(al.meta_ano ? al.meta / al.meta_ano : null) + '</td></tr>';
      });
      h += '</table>';
    });
  } else {
    var t = d.total;
    var kpi = function (tit, v, s, cor) {
      return '<td style="padding:10px 12px;border:1px solid #e3e8f0;border-radius:8px;vertical-align:top"><div style="font-size:11px;color:#5b6b82;font-weight:700;text-transform:uppercase">' + tit + '</div><div style="font-size:20px;font-weight:900;color:' + (cor || '#14213d') + '">' + v + '</div><div style="font-size:12px;color:#5b6b82">' + s + '</div></td>';
    };
    h += '<table style="border-collapse:separate;border-spacing:8px;width:100%"><tr>';
    h += kpi(R.ano + ' até ' + mesNome, brlR_(t.real), (R.ano - 1) + ': ' + brlR_(t.ant) + ' (' + pctR_(t.ant ? t.real / t.ant - 1 : null, true) + ')');
    if (temMeta) h += kpi('% da meta até ' + mesNome, pctR_(t.meta_ac ? t.real / t.meta_ac : null), 'meta acumulada ' + brlR_(t.meta_ac), corR_(t.meta_ac ? t.real / t.meta_ac : null, 1));
    else h += kpi('Meta ' + R.ano_meta, brlR_(t.meta_ano), 'já definida por cliente');
    if (d.posicao) h += kpi('Sua posição', d.posicao.pos + 'º de ' + d.posicao.de, d.posicao.tipo_valor === 'meta' ? '% da meta' : 'crescimento sobre ' + (R.ano - 1));
    h += '</tr></table>';
    h += '<h3 style="color:#153D88;margin:14px 0 6px">Por produto</h3><table style="border-collapse:collapse;width:100%;font-size:13px"><tr><th style="' + th + ';text-align:left">Produto</th><th style="' + th + '">' + mesNome + '</th><th style="' + th + '">' + R.ano + ' até ' + mesNome + '</th><th style="' + th + '">' + (temMeta ? '% da meta' : 'vs ' + (R.ano - 1)) + '</th><th style="' + th + '">Meta ' + R.ano_meta + '</th></tr>';
    d.linhas.forEach(function (l) {
      if (!l.real && !l.ant && !l.meta_ano) return;
      var v = temMeta ? (l.meta_ac ? l.real / l.meta_ac : null) : (l.ant ? l.real / l.ant - 1 : null);
      h += '<tr><td style="' + td + ';text-align:left">' + l.nome + '</td><td style="' + td + '">' + brlR_(l.mes_real) + '</td><td style="' + td + '">' + brlR_(l.real) + '</td><td style="' + td + ';font-weight:700;color:' + corR_(v, temMeta ? 1 : 0) + '">' + pctR_(v, !temMeta) + '</td><td style="' + td + '">' + brlR_(l.meta_ano) + '</td></tr>';
    });
    h += '</table>';
    if (d.alertas.length) {
      h += '<h3 style="color:#153D88;margin:14px 0 6px">Clientes sem compra há mais de 90 dias</h3><p style="font-size:13px;margin:0 0 6px">' + d.n_alertas + ' clientes, com ' + brlR_(d.meta_alerta) + ' da meta ' + R.ano_meta + ' (' + pctR_(t.meta_ano ? d.meta_alerta / t.meta_ano : null) + '). Os maiores:</p><table style="border-collapse:collapse;width:100%;font-size:13px"><tr><th style="' + th + ';text-align:left">Cliente</th><th style="' + th + '">Última compra</th><th style="' + th + '">Meta ' + R.ano_meta + '</th></tr>';
      d.alertas.forEach(function (a) {
        h += '<tr><td style="' + td + ';text-align:left">' + a.cliente + '</td><td style="' + td + '">' + a.ultima + ' (' + a.dias + ' dias)</td><td style="' + td + '">' + brlR_(a.meta) + '</td></tr>';
      });
      h += '</table>' + (d.n_alertas > d.alertas.length ? '<p style="font-size:12px;color:#5b6b82">Lista completa no dash Metas.</p>' : '');
    }
  }
  h += '<p style="margin:18px 0 6px"><a href="' + DASH_METAS_URL + '" style="background:#153D88;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700">Abrir o dash Metas 2027</a></p>' +
    '<p style="font-size:11px;color:#5b6b82">Meta de cada cliente = Budget 2027 do produto dividido com o mesmo percentual sobre o que ele comprou no período base. Sêmen: Power BI; Colostro e Alta LYTE: relatório do sistema, sem doações. E-mail automático dos Dashs Leite Alta.</p></div></div>';
  return { assunto: 'Resumo semanal Leite · vendas até ' + R.corte, html: h };
}

function parseData_(s) { var p = s.split('/'); return new Date(+p[2], +p[1] - 1, +p[0]); }
