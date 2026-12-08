/* Quadro "Sobre estes dados" (fonte, escopo, corte) nos dashs Alta CRIA e Alta Integra.
 * O quadro sumiu dos HTMLs de origem na troca para o Power BI (02/12/2026): ficou só o
 * marcador de fim <!--/SOBRE-DADOS-->. Em vez de regerar os .bin, o portal põe o quadro
 * na hora de abrir (vale para a versão completa e para as de carteira, e continua valendo
 * nas atualizações mensais). Se o HTML já trouxer o quadro, nada muda.
 * A data de corte é a do próprio dash: o cabeçalho "base Power BI até dd/mm/aaaa" é montado
 * pelo dash ao abrir, então um script pequeno copia a data para o quadro depois do load. */
(function (g) {
  var NOMES = { cria: 'Alta CRIA', integra: 'Alta Integra' };
  var CSS = '<style>.sobre-dados{margin:8px 0 14px;border:1px solid #C9D6EA;border-left:4px solid #153D88;border-radius:8px;background:#F4F7FC;' +
    'font:13px/1.45 Lato,system-ui,sans-serif;color:#24324A}.sobre-dados summary{cursor:pointer;padding:8px 12px;font-weight:700;color:#153D88}' +
    '.sobre-dados ul{margin:0 0 10px;padding:0 14px 0 32px}.sobre-dados li{margin:3px 0}@media print{.sobre-dados{display:none}}</style>';

  var COPIA_DATA = '<script>window.addEventListener("load",function(){setTimeout(function(){try{' +
    'var m=document.body.innerText.match(/base Power BI at[ée] (\\d{2}\\/\\d{2}\\/\\d{4})/i);' +
    'if(m)[].forEach.call(document.querySelectorAll(".sobre-corte"),function(e){e.textContent=m[1]})}catch(e){}},800)})<\/script>';

  function itens(id, corte) {
    var ate = 'até <span class="sobre-corte">' + (corte || 'a data mostrada no topo do dash') + '</span>';
    var l = [
      '<b>Fonte:</b> Power BI da empresa (faturamento líquido, com devoluções), jan/2025 ' + ate +
        '. É a mesma base e o mesmo corte do Painel Executivo e do Cashback. 2024 fica fora.',
      '<b>Totais do departamento:</b> "Produtos do departamento Leite" e "Participação no departamento Leite" usam o total corporativo do Leite no Power BI, ' +
        'com Direct Sales e exportação. "Faturamento da empresa" é o total corporativo de todos os departamentos.',
      '<b>Diferença para o Painel Executivo:</b> out e nov/26 da assinatura do Alta Cow Watch, do MyDC e do Dairy Comp não vieram no Power BI e foram ' +
        'informados à mão (R$ 0,51 mi, sem cliente). O Painel e o deck somam esse valor (Leite jan–nov/26 R$ 90,83 mi); este dash mostra só o Power BI (R$ 90,32 mi).',
      '<b>Genex:</b> só as compras de sêmen (leite e corte) entram; colostro, serviços e materiais vendidos à Genex ficam fora, também do budget.',
      '<b>Classificação:</b> segue o cadastro do Power BI. Simental Leiteiro, Hércules Porangaba e Herói Bompasto contam como corte.',
      '<b>Carteira:</b> técnico, distrital e regional veem só os clientes da própria carteira; os totais do departamento continuam os da Alta.'
    ];
    if (id === 'cria') l.splice(1, 0, '<b>Quem é cliente Alta CRIA:</b> o cadastro vem do Alta CRIA Hub, ao vivo. Cliente novo entra só pelo formulário, com aprovação em Novos no Hub. Este dash é só leitura.');
    return l;
  }

  // Colostro: uma nota de 2022 (NF 486223, −R$ 2.024, quantidade negativa) veio do sistema sem
  // operação e aparecia como "⚠ 1 operação não classificada" no topo. É devolução: vira "D".
  // Só mexe nessa nota; quando a base de origem vier corrigida, não acha nada e não muda nada.
  function corrigirColostro(html) {
    var antes = html;
    html = html.replace(/\{"op":"O"(,"ano":2022,"mes":9,"data":"2022-09-28","prod":"Pacote 470g","fat":-2024[^}]*"nf":"486223")/,
      function (m, resto) { return '{"op":"D"' + resto; });
    if (html !== antes) html = html.replace(/"ops_nao_classificadas":1(?=\D)/, '"ops_nao_classificadas":0');
    return html;
  }

  // Colostro e AltaLYTE: meta = Budget do Painel Executivo (decisão do Fael, 07/12/2026). Desde 07/12 a meta
  // vai gravada no próprio dash na hora de gerar (tools/painel/metas_do_painel.js + tools/metas_colyte.py),
  // sempre lida do Painel: mudou o Budget no Painel, as metas de Colostro e AltaLYTE mudam juntas.

  function aplicar(html, id) {
    if (id === 'colostro') return corrigirColostro(html);
    if (!NOMES[id] || /class="sobre-dados"/.test(html)) return html;
    var m = html.match(/base Power BI at[ée] (\d{2}\/\d{2}\/\d{4})/i);
    var box = '<!--SOBRE-DADOS-->' + CSS + '<details class="sobre-dados"><summary>ⓘ Sobre estes dados: fonte, escopo e data de corte</summary><ul>' +
      itens(id, m && m[1]).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></details>' + COPIA_DATA + '<!--/SOBRE-DADOS-->';
    // lugar certo: onde estava o quadro (marcador de fim que sobrou), senão logo após a introdução da Visão geral
    if (html.indexOf('<!--/SOBRE-DADOS-->') >= 0) return html.replace('<!--/SOBRE-DADOS-->', function () { return box; });
    var a = html.search(/<section class="page[^"]*" data-page="geral">/);
    if (a < 0) return html;
    var ti = html.indexOf('</p>', html.indexOf('class="tab-intro"', a));
    if (ti < 0) return html;
    return html.slice(0, ti + 4) + box + html.slice(ti + 4);
  }

  g.NotasDados = { aplicar: aplicar };
})(window);
