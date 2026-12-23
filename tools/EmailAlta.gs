/**
 * MOLDURA DOS E-MAILS com a logo da Alta (pedido do Fael, 23/12/2026)
 * -------------------------------------------------------------------
 * O MESMO arquivo vai no Apps Script do login dos Dashs e no do Alta Prime. Todo e-mail deles passa por aqui.
 * Os e-mails do Alta CRIA (duas logos) usam hub/apps-script/EmailCria.gs, no repositório cadastro-alta-cria.
 * A logo vai dentro do e-mail (cid): o Outlook mostra sem pedir para "baixar imagens".
 */
var LOGO_ALTA_CID = 'logoalta';
var LOGO_ALTA_B64 = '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';
var LOGO_ALTA_FAIXA = '<div style="background:#ffffff;padding:14px 20px;border:1px solid #e3e8f0;border-bottom:0;border-radius:10px 10px 0 0"><img src="cid:' + LOGO_ALTA_CID + '" width="165" height="40" alt="Alta" style="display:block;border:0;width:165px;height:40px"></div>';

function escAlta_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function molduraAlta_(titulo, corpo) {
  return '<div style="font-family:Lato,Arial,sans-serif;color:#14213d;max-width:600px;font-size:15px;line-height:1.5">' + LOGO_ALTA_FAIXA +
    '<div style="background:#153D88;color:#ffffff;padding:14px 20px;font-size:19px;font-weight:bold">' + escAlta_(titulo) + '</div>' +
    '<div style="border:1px solid #e3e8f0;border-top:0;padding:16px 20px;border-radius:0 0 10px 10px">' + corpo + '</div></div>';
}
function textoAlta_(t) {
  return String(t || '').split(/\n{2,}/).map(function (p) {
    return '<p style="margin:0 0 14px;overflow-wrap:anywhere">' + escAlta_(p).replace(/https?:\/\/[^\s<]+/g, function (u) { return '<a href="' + u + '" style="color:#153D88;font-weight:bold">' + u + '</a>'; }).replace(/\n/g, '<br>') + '</p>';
  }).join('');
}
/* o: os campos do MailApp + titulo e corpo (HTML) ou body (texto). O texto simples continua indo junto. */
function enviarEmailAlta_(o) {
  var m = { inlineImages: {} };
  Object.keys(o).forEach(function (k) { if (k !== 'titulo' && k !== 'corpo') m[k] = o[k]; });
  m.htmlBody = o.htmlBody || molduraAlta_(o.titulo || o.subject, o.corpo || textoAlta_(o.body));
  m.inlineImages[LOGO_ALTA_CID] = Utilities.newBlob(Utilities.base64Decode(LOGO_ALTA_B64), 'image/png', 'logo-alta.png');
  MailApp.sendEmail(m);
}
