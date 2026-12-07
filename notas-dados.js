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
        'com Direct Sales e exportação: é o mesmo total do Painel Executivo. "Faturamento da empresa" é o total corporativo de todos os departamentos.',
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

  // Colostro: meta = Budget 2026 do Painel Executivo (decisão do Fael, 07/12/2026), mês a mês e por
  // produto (R$ e kg; kg = unidades do Budget × 0,47 / 4,7 / 0,235 kg). Antes o dash tinha meta
  // própria (R$ 15,12 mi jan–nov) e mostrava 97% enquanto o Painel mostrava 101%.
  // Jan–nov = R$ 14.489.626,71; ano = R$ 15.466.956,42. Se o Budget do Painel mudar, trocar aqui.
  var META_COLOSTRO_2026 = {"1":{"fat_pacote":336122.38,"kg_pacote":699.19,"fat_balde":270035.84,"kg_balde":546.04,"fat_sos":12090.73,"kg_sos":15.36,"fat_total":618248.95,"kg_total":1260.59},"2":{"fat_pacote":750379.36,"kg_pacote":1560.91,"fat_balde":525304.1,"kg_balde":1062.22,"fat_sos":32241.96,"kg_sos":40.95,"fat_total":1307925.42,"kg_total":2664.08},"3":{"fat_pacote":494647.45,"kg_pacote":1028.95,"fat_balde":400834.45,"kg_balde":810.53,"fat_sos":49706.36,"kg_sos":63.14,"fat_total":945188.26,"kg_total":1902.62},"4":{"fat_pacote":709363.81,"kg_pacote":1475.59,"fat_balde":715173.06,"kg_balde":1446.16,"fat_sos":87321.98,"kg_sos":110.91,"fat_total":1511858.85,"kg_total":3032.66},"5":{"fat_pacote":768221.12,"kg_pacote":1598.02,"fat_balde":426150.31,"kg_balde":861.72,"fat_sos":32241.96,"kg_sos":40.95,"fat_total":1226613.39,"kg_total":2500.69},"6":{"fat_pacote":905213.03,"kg_pacote":1882.99,"fat_balde":738379.25,"kg_balde":1493.08,"fat_sos":115869.55,"kg_sos":147.18,"fat_total":1759461.83,"kg_total":3523.25},"7":{"fat_pacote":579549.62,"kg_pacote":1205.56,"fat_balde":483111.0,"kg_balde":976.9,"fat_sos":258103.63,"kg_sos":327.84,"fat_total":1320764.25,"kg_total":2510.3},"8":{"fat_pacote":817748.02,"kg_pacote":1535.25,"fat_balde":681913.84,"kg_balde":1244.51,"fat_sos":364314.69,"kg_sos":417.64,"fat_total":1863976.55,"kg_total":3197.4},"9":{"fat_pacote":490938.28,"kg_pacote":921.7,"fat_balde":407957.18,"kg_balde":744.53,"fat_sos":273295.27,"kg_sos":313.3,"fat_total":1172190.73,"kg_total":1979.53},"10":{"fat_pacote":654487.88,"kg_pacote":1228.75,"fat_balde":544935.51,"kg_balde":994.52,"fat_sos":182275.85,"kg_sos":208.96,"fat_total":1381699.24,"kg_total":2432.23},"11":{"fat_pacote":654487.88,"kg_pacote":1228.75,"fat_balde":544935.51,"kg_balde":994.52,"fat_sos":182275.85,"kg_sos":208.96,"fat_total":1381699.24,"kg_total":2432.23},"12":{"fat_pacote":490648.8,"kg_pacote":921.15,"fat_balde":413912.77,"kg_balde":755.4,"fat_sos":72768.14,"kg_sos":83.42,"fat_total":977329.71,"kg_total":1759.97}};

  function trocarMetasColostro(html) {
    var a = html.indexOf('"metas":{', html.indexOf('var DB = {'));
    if (a < 0) return html;
    var i = a + 8, n = 0;
    for (; i < html.length; i++) {
      var c = html.charAt(i);
      if (c === '{') n++; else if (c === '}') { n--; if (n === 0) break; }
    }
    if (n !== 0) return html;
    return html.slice(0, a) + '"metas":' + JSON.stringify(META_COLOSTRO_2026) + html.slice(i + 1);
  }

  function aplicar(html, id) {
    if (id === 'colostro') return trocarMetasColostro(corrigirColostro(html));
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
