/**
 * MOLDURA DOS E-MAILS com a logo da Alta (pedido do Fael, 23/12/2026)
 * -------------------------------------------------------------------
 * O MESMO arquivo vai no Apps Script do login dos Dashs e no do Alta Prime. Todo e-mail deles passa por aqui.
 * Os e-mails do Alta CRIA (duas logos) usam hub/apps-script/EmailCria.gs, no repositório cadastro-alta-cria.
 * A logo vai dentro do e-mail (cid): o Outlook mostra sem pedir para "baixar imagens".
 */
var LOGO_ALTA_CID = 'logoalta';
var LOGO_ALTA_B64 = 'iVBORw0KGgoAAAANSUhEUgAABLAAAACwCAMAAAAosGfuAAABgFBMVEX////+/v/+/v79/f79/f38/f78/P37/P37+/z6+/36+/z6+/v5+vz5+vv4+fv4+Pr3+Pv3+Pr29/nz9fjx9Pjw8/fv8vfu8f'
  + 'bu8Pbt7/Xs7/Xs7/Tr7vXr7vTq7vTp7fPl6vLi5+/c4u3Z4OvY3urX3urW3erV3OnT2ujO1uXG0OLCzOC+yd26xdu3w9q2wtm0wdixvteuu9Wsu9WsutSrutWot9KistCer82drcybrMyZqsuXqcqW'
  + 'qMqWqMmVqMmVp8mTpsiTpceSpMeQo8aPosaOocaOocWNocWLn8SInMKEmcB9k7x2jblyirdwiLZthrVrhbRpg7JmgLFfe65dea1deKxadqtZdapXdKpWc6lUcahTcahQbqZJaKNHZqFFZaBEZKBCYp'
  + '8/YJ08XZw5W5o4Wpo3WZk0V5gwU5YvUpUtUZQsUJQrT5MqTpMpTpIoTZInTJEmS5EmS5AlSpAiSI8eRIwcQ4wbQosaQYoZQIoZQIkYP4kXP4kWPogVPYjpWq/lAAAT+0lEQVR42u2d+X/TxrbAR8pF'
  + 'CF3sNKEUuH00ZLkkoQk09LLzunL7CiTsS6EkUEiahH0JwVGlmX/9aSRZXiTbSuLY0Hy/P5SizWN/7C9njo7OCAUA8Ikg+AgAAGEBACAsAEBYAAAICwAAYQEAwgIAQFgAAAgLABAWAADCAgBAWACAsA'
  + 'AAEBYAAMICAIQFAICwAAAQFgAgLAAAhAUAgLAAAGEBACAsAACEBQAICwAAYQEAICwAQFgAAAgLABAWAADCAgBAWACAsAAAEBYAAMICAIQFAICwAAAQFgAgLAAAhAUAgLAAAGEBACAsAACEBQAICwAA'
  + 'YQEAICwAQFjtQkp1XSrZ7Y/BV/d+ml7vOW7wn4ffPFAeXyOAbSEs6akfxCnld9lYUq4OCvFYeusYeHBs6c5kr/gdYQFsD2EFhjgnegNjed01lquuiT3GaeXmHHYYXD2dHhHC6kFYANtDWKGvClah68'
  + 'aS3qhRML9cyTU39bSt1u6f3CuE7dhEWADbQ1iBr86Lgmma3TaWq26LHaYjruYMseSjX4LgShRs00RYANtDWImvum4sXx0RTiCscem3Pnjt1tlRoYMrS48cYQFsC2FV+arLxvLUrAiCJbPHeNhSPlK9'
  + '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';

function escAlta_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
// Faixa com a logo, título e conteúdo. O azul é da própria imagem: no fundo preto o Outlook muda as cores do HTML,
// mas não mexe na imagem, então a faixa fica igual nos dois modos (Fael, 23/12/2026).
function molduraAlta_(titulo, corpo) {
  // Tabela e largura no atributo: o Outlook do Windows ignora max-width e padding em div.
  return '<table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0" style="max-width:100%;margin:0 auto;border-collapse:collapse;font-family:Lato,Arial,sans-serif;font-size:15px;line-height:1.5;color:#14213d">' +
    '<tr><td style="padding:0"><img src="cid:' + LOGO_ALTA_CID + '" width="600" alt="Alta" style="display:block;border:0;max-width:100%;height:auto"></td></tr>' +
    '<tr><td style="padding:20px 26px 0;font-size:20px;line-height:1.3;font-weight:bold;color:#153D88">' + escAlta_(titulo) + '</td></tr>' +
    '<tr><td style="padding:14px 26px 24px">' + corpo + '</td></tr></table>';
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
