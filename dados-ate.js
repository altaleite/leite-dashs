/* "Dados até dd/mm/aaaa" na barra do topo, embaixo do nome do dash (22/12/2026, pedido do Fael: mesmo lugar em todos).
 * A data nunca é escrita aqui: é lida do texto que o próprio dash mostra, então acompanha cada atualização mensal.
 * Dash novo: pôr em TEXTO a frase em que ele diz até quando vão os dados. Se a frase não for achada, a linha
 * não aparece e o console avisa (melhor sem data do que com data errada). */
(function (g) {
  var D = '(\\d{2}\\/\\d{2}\\/\\d{4})';
  var TEXTO = {
    painel: 'vendas at[ée] ' + D,
    cria: 'base (?:Power BI )?at[ée] ' + D,
    integra: 'base (?:Power BI )?at[ée] ' + D,
    cashback: 'base (?:Power BI )?at[ée] ' + D,
    colostro: '[ÚúUu]ltima venda:? ' + D,
    altalyte: '[ÚúUu]ltima venda:? ' + D,
    neonatos: 'Vendas at[ée] ' + D,
    share: 'Jan[–-](\\w{3}) (20\\d{2}) ?×',   // a ASBIA é mensal: vale o último dia do mês ("Jan–Out 2026 × …")
    intel: 'Power BI \\(jan\\/\\d{2} a ' + D + '\\)',
    metas: 'vendas at[ée] ' + D,
    margem: 'notas fiscais de \\d{2}\\/\\d{2}\\/\\d{4} a ' + D
  };

  var MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  function achar(id, texto) {
    var m = TEXTO[id] && new RegExp(TEXTO[id], 'i').exec(String(texto || '').replace(/\s+/g, ' '));
    if (!m || !m[2]) return m ? m[1] : '';
    var mes = MES.indexOf(m[1].toLowerCase()) + 1; if (!mes) return '';
    return new Date(+m[2], mes, 0).getDate() + '/' + (mes < 10 ? '0' : '') + mes + '/' + m[2];
  }

  // texto da página sem os <script> e <style> (a base inteira do dash está neles)
  function procurar(id, doc) {
    var w = doc.createTreeWalker(doc.body, 5, { acceptNode: function (n) {
      return n.nodeType === 1 ? (/^(SCRIPT|STYLE|TEMPLATE)$/i.test(n.tagName) ? 2 : 3) : 1; } });
    var junto = '', n;
    while ((n = w.nextNode())) {
      junto = (junto + n.data).slice(-4000);
      if (/\d{2}\/\d{4}|×/.test(n.data) || junto.length > 3000) { var d = achar(id, junto); if (d) return d; }
      if (junto.length > 3000) junto = junto.slice(-300);
    }
    return achar(id, junto);
  }

  // Painel: o acumulado vai até o último mês fechado, e o quadro do mês em andamento tem a própria data (27/12/2026)
  function emAndamento(id, fr) {
    if (id !== 'painel') return '';
    try {
      var s = fr.contentDocument.querySelector('.sobre-dados');
      var m = s && new RegExp('realizado at[ée] ' + D + ', e aparece no quadro').exec(s.textContent);
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }

  function escrever(data, parcial) {
    var onde = document.querySelector('#topo .onde'); if (!onde || !data) return;
    var e = document.getElementById('topoDados');
    if (!e) { e = document.createElement('i'); e.id = 'topoDados'; onde.appendChild(e); }
    e.textContent = parcial && parcial !== data ? 'Meses fechados até ' + data + ' · mês em andamento até ' + parcial : 'Dados até ' + data; e.title = 'Último dia com dados neste dash';
  }

  // alguns dashs só escrevem a frase depois de montar a primeira tela: tenta por até 15 s
  function montar(id, fr) {
    var t = 0;
    (function vez() {
      var d = ''; try { d = procurar(id, fr.contentDocument); } catch (e) {}
      if (d) return escrever(d, emAndamento(id, fr));
      if (++t < 15) return setTimeout(vez, 1000);
      console.warn('Dados até: frase com a data não achada no dash ' + id);
    })();
  }

  g.DadosAte = { TEXTO: TEXTO, achar: achar, procurar: procurar, escrever: escrever, montar: montar };
})(window);
