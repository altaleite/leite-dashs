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
    'var m=document.body.innerText.match(/base (?:Power BI )?at[ée] (\\d{2}\\/\\d{2}\\/\\d{4})/i);' +
    'if(m)[].forEach.call(document.querySelectorAll(".sobre-corte"),function(e){e.textContent=m[1]})}catch(e){}},800)})<\/script>';

  function itens(id, corte, soCarteira, mes) {
    var ate = 'até <span class="sobre-corte">' + (corte || 'a data mostrada no topo do dash') + '</span>';
    var l = [
      '<b>Fonte:</b> Power BI da empresa (faturamento líquido, com devoluções) de jan/2025 a 30/11/2026, a mesma base do Painel Executivo e do Cashback. ' +
        'Dezembro/2026 vem da base única do Power BI, ' + ate + '. 2024 fica fora.',
      '<b>Mês parcial:</b> o filtro abre sempre até o último mês com venda na base, mesmo em andamento (ex.: JAN–DEZ com a base até 18/12). No mês parcial, a comparação com 2025 usa dezembro/2025 só até o mesmo dia da última venda de 2026 (ex.: 01 a 18/12 nos dois anos), nunca o mês de 2025 fechado contra o de 2026 parcial. O dia de corte aparece no topo do dash.',
      soCarteira ? '<b>Totais:</b> os totais e percentuais "da carteira" somam só as vendas desta carteira, dentro e fora do programa.' :
      '<b>Totais do departamento:</b> "Produtos do departamento Leite" e "Participação no departamento Leite" usam o total corporativo do Leite no Power BI, ' +
        'com Direct Sales e exportação. "Faturamento da empresa" é o total corporativo de todos os departamentos.',
      soCarteira ? '' : '<b>Informado à mão (sem cliente):</b> out e nov/26 da assinatura do Alta Cow Watch, do MyDC e do Dairy Comp não vieram no Power BI. ' +
        'O Fael informou os valores (R$ 511.117,93). Eles entram no total do departamento Leite (jan–nov/26 R$ 90,83 mi, igual ao Painel e ao deck), ' +
        'mas não têm cliente: ficam fora das vendas por cliente, das carteiras e de "Produtos do departamento Leite" do programa.' +
        (mes ? ' Dezembro/26 também foi informado à mão (valor da Naiara) e entra do mesmo jeito.' : ''),
      '<b>Genex:</b> só as compras de sêmen (leite e corte) entram; colostro, serviços e materiais vendidos à Genex ficam fora, também do budget.',
      '<b>Classificação:</b> segue o cadastro do Power BI. Simental Leiteiro, Hércules Porangaba e Herói Bompasto contam como corte.',
      soCarteira ? '<b>Carteira:</b> esta versão só tem os clientes e as vendas da sua carteira. Nada de outra carteira entra, nem somado.' :
        '<b>Carteira:</b> distrital e regional recebem uma versão só com os clientes e as vendas da própria carteira, sem nada de outra, nem somado.'
    ].filter(Boolean);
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

  // Colostro e AltaLYTE: com o mês corrente parcial (ex.: dezembro até 04/12), o ano anterior entra só até o
  // mesmo dia (até 04/12/2025), com dado real, sem proporção. Era assim desde o PR #70 (07/12/2026), mas a
  // regeração do PR #74 voltou a comparar com o mês inteiro de 2025 (Colostro −1% em vez de +3%). O portal
  // aplica a regra na hora de abrir, em todas as versões (completa, distritais e regionais). Se o HTML de
  // origem já trouxer a regra, nada muda; se não achar o trecho do código, não mexe e avisa no console.
  var PARCIAL_JS =
    'function __npParcial(f,anoOv){if(anoOv===undefined||anoOv!==f.ano-1)return null;' +
    'var u=(typeof DB!=="undefined"&&DB&&DB.ultima_data)||"",m=/^(\\d{4})-(\\d{2})-(\\d{2})/.exec(u);if(!m)return null;' +
    'var A=+m[1],M=+m[2],D=+m[3];if(f.ano!==A||!(f.de<=M&&f.ate>=M))return null;' +
    'if(D>=new Date(A,M,0).getDate())return null;' +
    'return{mes:M,dia:D,rot:(D<10?"0":"")+D+"/"+(M<10?"0":"")+M};}\n' +
    'function __npAnt(rows,f,anoOv){var p=__npParcial(f,anoOv);if(!p)return rows;' +
    'return rows.filter(function(r){if(r.mes!==p.mes)return true;var d=r.data?+String(r.data).slice(8,10):0;return !d||d<=p.dia;});}\n';

  function compararParcial(html, id) {
    if (html.indexOf('__npParcial') >= 0 || /vs \d{4} \(at[ée]/.test(html)) return html;
    var trocas = [
      ['function filtrar(f,anoOv,op){',
        PARCIAL_JS + 'function filtrar(f,anoOv,op){return __npAnt(__npFiltrar(f,anoOv,op),f,anoOv);}\nfunction __npFiltrar(f,anoOv,op){'],
      ['function delta(a,b,ano){',
        'function delta(a,b,ano){var __r=__npDelta(a,b,ano);try{var __p=__npParcial(getFiltros(),ano-1);' +
        'if(__p&&__r.txt!=="--")__r.txt+=" (até "+__p.rot+")";}catch(e){}return __r;}\nfunction __npDelta(a,b,ano){']
    ];
    if (html.indexOf('function filtrarLiquido(f,anoOv){') >= 0) trocas.push(['function filtrarLiquido(f,anoOv){',
      'function filtrarLiquido(f,anoOv){return __npAnt(__npFiltrarLiq(f,anoOv),f,anoOv);}\nfunction __npFiltrarLiq(f,anoOv){']);
    var falta = trocas.filter(function (t) { return html.indexOf(t[0]) < 0; });
    if (falta.length) { console.warn('NotasDados (' + id + '): comparação do mês parcial não aplicada', falta.map(function (t) { return t[0]; })); return html; }
    trocas.forEach(function (t) { html = html.replace(t[0], function () { return t[1]; }); });
    // aviso no quadro "Sobre estes dados"
    var m = html.match(/"ultima_data":"(\d{4})-(\d{2})-(\d{2})"/);
    if (m) {
      var li = '<li><b>Comparação com ' + (+m[1] - 1) + ':</b> com o mês ' + m[2] + '/' + m[1] + ' parcial, o ano anterior entra só até o mesmo dia (até ' +
        m[3] + '/' + m[2] + '/' + (+m[1] - 1) + '), com dado real, sem proporção. Os cartões mostram «vs ' + (+m[1] - 1) + ' (até ' + m[3] + '/' + m[2] + ')». ' +
        'Escolhendo só meses fechados, a comparação é com os mesmos meses inteiros do ano anterior.</li>';
      html = html.replace(/(<details class="sobre-dados"><summary>[^<]*<\/summary><ul>[\s\S]*?)(<\/ul><\/details>)/, function (x, a, b) { return a + li + b; });
    }
    return html;
  }

  // Leite jan–nov/26 = R$ 90,83 mi em todos os dashs (decisão do Fael, 17/12/2026). Out e nov/26 da assinatura do
  // Alta Cow Watch, do MyDC e do Dairy Comp (R$ 511.117,93, tools/conferencia/manual.json) não vieram no Power BI e não
  // têm cliente. O Painel já soma; aqui entram só no total corporativo (EMP_TOTAL e EMP_LEITE_DEP, recalculados em
  // refreshEmpSeries a cada recompute), nunca nas vendas por cliente. Se o trecho não existir, não mexe e avisa.
  var MANUAL_2026 = { 9: 259148.10, 10: 251969.83 }; // índice do mês (9 = out, 10 = nov)
  // Mês novo (dez/26 em diante): o valor NÃO fica neste arquivo, que é público. Vai dentro do dash cifrado, em
  // EMP_MANUAL_MES (tools/ssrs/assinaturas_mes.py), e sai das versões de carteira (tools/recortar.py).
  function manualMes(html) {
    var m = /var EMP_MANUAL_MES=(\{[^}]*\});/.exec(html);
    return m ? JSON.parse(m[1]) : {};
  }
  function manualLeite(html, id) {
    if (html.indexOf('__npManualEmp') >= 0) return html;
    // versão só com a carteira (distrital/regional, tools/recortar.py): o valor é da empresa inteira, não entra
    if (html.indexOf('var SO_CARTEIRA=') >= 0) return html;
    var a = 'function refreshEmpSeries(){';
    if (html.split(a).length !== 2) { console.warn('NotasDados (' + id + '): total informado à mão não aplicado'); return html; }
    var MES = manualMes(html), M26 = Object.assign({}, MANUAL_2026, MES), soma = Object.keys(M26).reduce(function (s, k) { return s + M26[k]; }, 0);
    html = html.replace(a, function () {
      return 'function __npManualEmp(){var M=' + JSON.stringify(M26) + ';[EMP_TOTAL,EMP_LEITE_DEP].forEach(function(o){' +
        'if(!o["2026"])o["2026"]=Array(12).fill(0);for(var k in M)o["2026"][+k]+=M[k];});}\n' +
        'function refreshEmpSeries(){__npRefreshEmp();__npManualEmp();}\nfunction __npRefreshEmp(){';
    });
    var t = '<tr style="font-weight:800"><td>Total departamento Leite</td>';
    if (html.split(t).length === 2) html = html.replace(t, function () {
      return '<tr><td>Informado à mão (sem cliente): assinatura Alta Cow Watch, MyDC e Dairy Comp, ' + (MES[11] != null ? 'out, nov e dez/26' : 'out e nov/26') + '</td><td>Leite</td>' +
        '${ys.map(y=>`<td class="num">${y==2026?money(' + soma.toFixed(2) + '):"—"}</td>`).join("")}</tr>' + t;
    });
    return html;
  }

  function aplicar(html, id) {
    if (id === 'cria' || id === 'integra' || id === 'cashback') html = manualLeite(html, id);
    if (id === 'altalyte') return compararParcial(html, id);
    if (id === 'colostro') return compararParcial(corrigirColostro(html), id);
    if (!NOMES[id] || /class="sobre-dados"/.test(html)) return html;
    var m = html.match(/base (?:Power BI )?at[ée] (\d{2}\/\d{2}\/\d{4})/i);
    var box = '<!--SOBRE-DADOS-->' + CSS + '<details class="sobre-dados"><summary>ⓘ Sobre estes dados: fonte, escopo e data de corte</summary><ul>' +
      itens(id, m && m[1], html.indexOf('var SO_CARTEIRA=') >= 0, Object.keys(manualMes(html)).length > 0).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></details>' + COPIA_DATA + '<!--/SOBRE-DADOS-->';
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
