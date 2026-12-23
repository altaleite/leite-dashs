/* Cashback oculto dentro dos dashs (Fael, 23/12/2026). A data da virada e como reativar ficam em dashs.js (CASHBACK_ATE).
 * Tira do HTML, na hora de abrir: a aba Cashback do CRIA e do Integra e as menções ao dash Cashback nos textos do
 * CRIA, do Integra e do Painel Executivo. Os arquivos publicados não mudam. Antes da virada não faz nada.
 * Cada troca procura um trecho exato; se não achar, avisa no console (camadas.js mostra a faixa amarela). */
(function (g) {
  function aba(html, id) {
    var fora = [
      // lista das abas e a ordem de cálculo (sem isto a aba oculta ainda seria calculada)
      /\n {2}\['cashback','Cashback','[^'\n]*'\],/,
      /\n {2}\['cashback',(?:'Cashback',)?F=>renderCashback\(\)\],/,
      /<button class="tab" data-tab="cashback"[^>]*>Cashback<\/button>/
    ];
    fora.forEach(function (t) {
      if (!t.test(html)) { console.warn('SemCashback (' + id + '): trecho não encontrado: ' + t.source.slice(0, 60)); return; }
      html = html.replace(t, '');
    });
    // a página da aba sai inteira (o PDF e as buscas do dash percorrem todas as páginas)
    var a = html.indexOf('<section class="page" data-page="cashback">'), b = a < 0 ? -1 : html.indexOf('</section>', a);
    if (b < 0) console.warn('SemCashback (' + id + '): página da aba não encontrada');
    else html = html.slice(0, a) + html.slice(b + 10);
    return html;
  }
  // Textos: só frases inteiras conhecidas (há touros chamados CASHBACK, que não podem mudar).
  var TEXTOS = [
    [/a mesma base do Painel Executivo e do Cashback/g, 'a mesma base do Painel Executivo'],
    [/Alta CRIA, (Alta )?Integra e Cashback/g, 'Alta CRIA e $1Integra'],
    [/CRIA, Integra e Cashback/g, 'CRIA e Integra']
  ];
  function aplicar(html, id) {
    if (!g.LeiteDashs || !LeiteDashs.cashOculto || !LeiteDashs.cashOculto()) return html;
    if (id === 'cria' || id === 'integra') html = aba(html, id);
    // quadro de conferência do Painel: sai a linha do dash Cashback
    if (id === 'painel') html = html.replace(/, ?\{"dash": ?"Cashback"[^{}]*\}/g, '');
    TEXTOS.forEach(function (t) { html = html.replace(t[0], t[1]); });
    return html;
  }
  g.SemCashback = { aplicar: aplicar };
})(typeof window !== 'undefined' ? window : globalThis);
