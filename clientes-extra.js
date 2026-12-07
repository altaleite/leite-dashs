/* Melhorias pedidas pelo Fael em 07/12/2026, aplicadas pelo portal na hora de abrir o dash
 * (valem para a versão completa e para as de carteira, sem regerar os .bin):
 *  - Alta Integra › Novos clientes: campo "Buscar cliente" (digitar o nome e procurar).
 *  - Colostro e AltaLYTE › Clientes: filtro "Ano da última compra" nos Clientes inativos e coluna
 *    "Unid. últ. compra" (unidades vendidas na data da última compra) ao lado de "Última compra"
 *    nas tabelas Top clientes, Clientes inativos e Clientes em risco.
 * Cada troca procura um trecho exato do código do dash. Se um trecho não existir (dash regerado
 * com outro código), aquela troca não é feita e o resto do dash segue igual. */
(function (g) {
  function trocar(html, de, para, log) {
    if (html.indexOf(de) < 0) { log.push(de.slice(0, 40)); return html; }
    return html.split(de).join(para);
  }
  // Troca só dentro do trecho [ini, fim) do código (para não mexer em HTML estático igual).
  function trocarEntre(html, ini, fim, de, para, log) {
    var a = html.indexOf(ini); if (a < 0) { log.push(ini.slice(0, 40)); return html; }
    var b = html.indexOf(fim, a); if (b < 0) { log.push(fim.slice(0, 40)); return html; }
    var meio = html.slice(a, b);
    if (meio.indexOf(de) < 0) { log.push(de.slice(0, 40)); return html; }
    return html.slice(0, a) + meio.split(de).join(para) + html.slice(b);
  }

  /* ───────────── Alta Integra: buscar cliente por nome em Novos clientes ───────────── */
  function integra(html, log) {
    html = trocar(html, "const anSt={sub:'entradas',", "const anSt={q:'',sub:'entradas',", log);
    // Com nome digitado: procura em todos os clientes com faturamento no ano/produto, sem os
    // filtros de marcar (sêmen de leite, institutos, revendas, perfil, tipo) e sem o limite do
    // Nº de clientes. Distrital e Regional continuam valendo.
    html = trocar(html, 'let hidden=0;const n00=list.length;',
      'let hidden=0;const n00=list.length;const __q=clSn(anSt.q||"");' +
      'if(__q){const __t=__q.split(" ");list=list.filter(o=>{const n=clSn(o.nome);return __t.every(t=>n.indexOf(t)>=0);});}', log);
    html = trocar(html, 'if(anSt.hideInst)list', 'if(!__q&&anSt.hideInst)list', log);
    html = trocar(html, 'if(anSt.hideRev)list', 'if(!__q&&anSt.hideRev)list', log);
    html = trocar(html, 'if(anSt.semenLeite){', 'if(!__q&&anSt.semenLeite){', log);
    html = trocar(html, "if(anSt.perfil!=='TODOS')list", "if(!__q&&anSt.perfil!=='TODOS')list", log);
    html = trocar(html, "if(anSt.tipo!=='TODOS')list", "if(!__q&&anSt.tipo!=='TODOS')list", log);
    html = trocar(html, 'const top=list.slice(0,Math.max(1,anSt.n|0));', 'const top=list.slice(0,__q?300:Math.max(1,anSt.n|0));', log);
    // Quem já está no Alta Integra não entra na lista: avisa quando o nome buscado é de um cliente atual.
    html = trocar(html, 'return {html:h,aoa,n:top.length,total:list.length,hidden,optD,optR};',
      'let jaCli=[];if(__q){const __t=__q.split(" ");(state.clients||[]).forEach(c=>{const ns=[c.cliente,c.nome2,c.nome3].filter(x=>!clBlank(x));' +
      'if(ns.some(x=>{const n=clSn(x);return __t.every(t=>n.indexOf(t)>=0);}))jaCli.push(String(c.cliente||ns[0]));});}' +
      'return {html:h,aoa,n:top.length,total:list.length,hidden,optD,optR,jaCli};', log);
    html = trocar(html, 'else{\n    c+=`<label>Produto',
      'else{\n    c+=`<label title="Digite parte do nome (sem acento tudo bem). Com nome digitado, a busca ignora os filtros de marcar e o Nº de clientes; ano, produto, distrital e regional continuam valendo.">🔎 Buscar cliente <input type="search" id="anQ" placeholder="Digite o nome" value="${clEsc(anSt.q||\'\')}" style="width:220px"></label>`;\n    c+=`<label>Produto', log);
    html = trocar(html, "if(document.getElementById('anN'))document",
      "if(document.getElementById('anQ'))document.getElementById('anQ').oninput=e=>{anSt.q=e.target.value;clearTimeout(window.__anQt);" +
      "window.__anQt=setTimeout(()=>{renderAnalise();const q=document.getElementById('anQ');if(q){q.focus();const n=q.value.length;try{q.setSelectionRange(n,n);}catch(x){}}},300);};\n  " +
      "if(document.getElementById('anN'))document", log);
    html = trocar(html, 'host.innerHTML=r.n?r.html:\'<div class="empty" style="padding:30px"><h3>Nenhum cliente aqui ainda</h3>\'',
      'const __ja=(anSt.sub===\'entradas\'&&anSt.q&&r.jaCli&&r.jaCli.length)?\'<div class="note" style="margin:0 0 10px">Já é cliente do Alta Integra (por isso não aparece aqui): <b>\'+r.jaCli.slice(0,5).map(clEsc).join(\'</b>, <b>\')+\'</b>\'+(r.jaCli.length>5?\' e mais \'+(r.jaCli.length-5):\'\')+\'. Veja na aba Clientes cadastrados.</div>\':\'\';\n  ' +
      'host.innerHTML=__ja+(r.n?r.html:\'<div class="empty" style="padding:30px"><h3>\'+(anSt.q?\'Nenhum cliente com esse nome neste ano e produto\':\'Nenhum cliente aqui ainda\')+\'</h3>\'+(anSt.q?\'<div>Confira a grafia, troque o Ano ou o Produto, ou limpe Distrital e Regional.</div>\':\'\')', log);
    // fecha o parêntese aberto acima, no fim da mesma linha
    html = trocar(html, "'<div>Quando você usar \"Tirar do projeto\" na aba Clientes, o cliente aparece nesta lista.</div>':'')+'</div>';",
      "'<div>Quando você usar \"Tirar do projeto\" na aba Clientes, o cliente aparece nesta lista.</div>':'')+'</div>');", log);
    return html;
  }

  /* ───────────── Colostro e AltaLYTE: aba Clientes ───────────── */
  // Funções de apoio, postas no começo do dash. Usam DB, getFiltros e NUM do próprio dash.
  var APOIO = '<script>\n' +
    // unidades vendidas (op V) do cliente na data, com os mesmos filtros de produto/distrital/UF/regional
    'var __uIdx={k:null,m:null};\n' +
    'function __uUlt(cli,data){if(!cli||!data)return null;var f=getFiltros(),k=[f.prod,f.dist,f.uf,f.reg].join("|");\n' +
    ' if(__uIdx.k!==k){var m={};DB.rows.forEach(function(r){if(r.op!=="V")return;\n' +
    '  if(f.prod&&f.prod!=="todos"&&r.prod!==f.prod)return;if(f.dist!=="todos"&&r.dist!==f.dist)return;\n' +
    '  if(f.uf!=="todos"&&r.uf!==f.uf)return;if(f.reg!=="todos"&&r.reg!==f.reg)return;\n' +
    '  var kk=r.cli+"|"+r.data,o=m[kk]||(m[kk]={q:0,p:{}});o.q+=r.qtd||0;o.p[r.prod]=(o.p[r.prod]||0)+(r.qtd||0);});__uIdx={k:k,m:m};}\n' +
    ' return __uIdx.m[cli+"|"+data]||null;}\n' +
    'function __uUltTd(cli,data){var o=__uUlt(cli,data);if(!o)return \'<td data-sort="0">—</td>\';\n' +
    ' var t=Object.keys(o.p).filter(function(p){return o.p[p];}).map(function(p){return p+": "+NUM(o.p[p]);}).join(" · ");\n' +
    ' return \'<td data-sort="\'+o.q+\'" title="\'+String(t).replace(/"/g,"&quot;")+\'" style="font-weight:600">\'+NUM(o.q)+\'</td>\';}\n' +
    // filtro "Ano da última compra" dos inativos (o select é criado ao lado do título do quadro)
    'var __inatAnoSel="";\n' +
    'function __inatAno(lista){var anos={};lista.forEach(function(c){if(c.data)anos[c.data.slice(0,4)]=(anos[c.data.slice(0,4)]||0)+1;});\n' +
    ' var tb=document.getElementById("tbl-inativos");\n' +
    ' if(tb){var s=document.getElementById("sel-inat-ano");\n' +
    '  if(!s){var card=tb.closest(".card"),tit=card&&(card.querySelector("#tbl-inativos-title")||card.querySelector(".card-title-text"));\n' +
    '   s=document.createElement("select");s.id="sel-inat-ano";s.title="Mostra só os inativos cuja última compra foi no ano escolhido";\n' +
    '   s.style.cssText="margin-left:10px;font:inherit;font-size:12px;font-weight:400;padding:2px 6px;border:1px solid #C9D6EA;border-radius:6px;background:#fff;color:#24324A";\n' +
    '   s.onchange=function(){__inatAnoSel=s.value;renderClientes();};\n' +
    '   var lb=document.createElement("label");lb.style.cssText="font-size:12px;font-weight:600;color:#6B7A99;margin-left:12px;white-space:nowrap";\n' +
    '   lb.appendChild(document.createTextNode("Ano da última compra"));lb.appendChild(s);\n' +
    '   if(tit&&tit.parentNode)tit.parentNode.insertBefore(lb,tit.nextSibling);else tb.parentNode.insertBefore(lb,tb);}\n' +
    '  var ks=Object.keys(anos).sort().reverse();if(__inatAnoSel&&!anos[__inatAnoSel])__inatAnoSel="";\n' +
    '  s.innerHTML=\'<option value="">Todos os anos</option>\'+ks.map(function(a){return \'<option value="\'+a+\'"\'+(a===__inatAnoSel?" selected":"")+">"+a+" ("+NUM(anos[a])+")</option>";}).join("");}\n' +
    ' return __inatAnoSel?lista.filter(function(c){return c.data&&c.data.slice(0,4)===__inatAnoSel;}):lista;}\n' +
    '<\/script>';

  // Põe 'numero' logo depois do 'data' (Última compra) na lista de tipos da ordenação da tabela.
  function tiposOrdenacao(html, tabela, log) {
    var re = new RegExp("ativarOrdenacaoTabela\\('" + tabela + "',\\[([^\\]]*)\\]\\)");
    var m = html.match(re);
    if (!m || m[1].indexOf("'data'") < 0) { log.push('ordenação ' + tabela); return html; }
    return html.replace(re, function (t, l) {
      return "ativarOrdenacaoTabela('" + tabela + "',[" + l.replace("'data'", "'data','numero'") + "])";
    });
  }

  function apoio(html) {
    var i = html.search(/<script[\s>]/i);
    return i < 0 ? html : html.slice(0, i) + APOIO + html.slice(i);
  }

  function colostro(html, log) {
    var ini = 'function renderClientes(){', fim = '// Ordenação comum das tabelas';
    var TH = '<th>Última compra</th>', TH2 = '<th>Última compra</th><th>Unid. últ. compra</th>';
    html = trocarEntre(html, ini, fim, TH, TH2, log);
    // Top clientes (última compra no período filtrado)
    html = trocarEntre(html, ini, fim, '\'<td style="font-weight:600">\'+uc+\'</td></tr>\';',
      '\'<td style="font-weight:600">\'+uc+\'</td>\'+__uUltTd(c.nome,ultimaNoFiltro[c.nome])+\'</tr>\';', log);
    // Inativos e Em risco (mesmo trecho nas duas tabelas)
    html = trocarEntre(html, ini, fim, '\'<td style="font-weight:600">\'+uc+\'</td>\'+\n        \'<td style="color:\'+corDias',
      '\'<td style="font-weight:600">\'+uc+\'</td>\'+__uUltTd(c.nome,c.data)+\n        \'<td style="color:\'+corDias', log);
    // Filtro de ano nos inativos (só na tabela; o quadro de segmentação continua com todos)
    html = trocarEntre(html, ini, fim, 'inativos.slice(0,100).map(', '__inatAno(inativos).slice(0,100).map(', log);
    html = trocarEntre(html, ini, fim, "lblInativo.textContent='('+NUM(inativos.length)+' clientes",
      "lblInativo.textContent='('+NUM(__inatAno(inativos).length)+' clientes'+(__inatAnoSel?' com última compra em '+__inatAnoSel:'')+'", log);
    ['tbl-clientes', 'tbl-inativos', 'tbl-perdidos'].forEach(function (t) { html = tiposOrdenacao(html, t, log); });
    return apoio(html);
  }

  function altalyte(html, log) {
    var ini = 'function renderClientes(){', fim = "ativarOrdenacaoTabela('tbl-perdidos'";
    html = trocarEntre(html, ini, fim, '<th>Última compra</th>', '<th>Última compra</th><th>Unid. últ. compra</th>', log);
    html = trocarEntre(html, ini, fim, "'\">'+dtFmt+'</td></tr>';", "'\">'+dtFmt+'</td>'+__uUltTd(c.nome,dt)+'</tr>';", log);
    html = trocarEntre(html, ini, fim, 'style="color:#5A6B8C;font-weight:600">\'+dt+\'</td>\'+',
      'style="color:#5A6B8C;font-weight:600">\'+dt+\'</td>\'+__uUltTd(c.nome,c.data)+', log);
    html = trocarEntre(html, ini, fim, 'style="color:#C62828;font-weight:600">\'+dataFmt+\'</td></tr>\';',
      'style="color:#C62828;font-weight:600">\'+dataFmt+\'</td>\'+__uUltTd(c.nome,c.data)+\'</tr>\';', log);
    html = trocarEntre(html, ini, fim, '(inativosDet.length>0?inativosDet.map(', '(__inatAno(inativosDet).length>0?__inatAno(inativosDet).map(', log);
    html = trocarEntre(html, ini, fim, "'Clientes inativos ('+NUM(inativosDet.length)+') — sem comprar há 4+ meses'",
      "'Clientes inativos ('+NUM(__inatAno(inativosDet).length)+') — sem comprar há 4+ meses'+(__inatAnoSel?', última compra em '+__inatAnoSel:'')", log);
    html = trocarEntre(html, ini, fim, 'colspan="10" style="text-align:center;color:#6B7A99;padding:16px">Nenhum cliente inativo',
      'colspan="11" style="text-align:center;color:#6B7A99;padding:16px">Nenhum cliente inativo', log);
    ['tbl-clientes', 'tbl-inativos', 'tbl-perdidos'].forEach(function (t) { html = tiposOrdenacao(html, t, log); });
    return apoio(html);
  }

  function aplicar(html, id) {
    var log = [], f = id === 'integra' ? integra : id === 'colostro' ? colostro : id === 'altalyte' ? altalyte : null;
    if (!f) return html;
    var out = f(html, log);
    if (log.length) console.warn('ClientesExtra (' + id + '): trechos não encontrados', log);
    return out;
  }

  g.ClientesExtra = { aplicar: aplicar };
})(typeof window !== 'undefined' ? window : globalThis);
