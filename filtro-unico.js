/* Filtro único no Alta CRIA e no Alta Integra (pedido do Fael em 08/12/2026).
 * Um filtro só, no topo, valendo para todas as abas. Antes, Clientes cadastrados, Prospectos,
 * Budget e Novos clientes escondiam o filtro do topo e tinham filtros próprios (Técnico, Gerente
 * distrital, Regional). Agora:
 *  - O filtro do topo aparece nessas abas (Regional, Estado, Distrital, Técnico, Cliente e, no
 *    Integra, Categoria). Ano, Mês e Produto continuam só onde fazem sentido, como já era no
 *    Painel clientes.
 *  - Clientes cadastrados e Prospectos: saem os filtros Técnico, Gerente distrital e Regional de
 *    dentro da aba; vale o do topo. Ficam a busca por nome, os atalhos (VIP, ficha incompleta,
 *    Ativos/Saídas) e o Ordenar por.
 *  - Budget: sai o "Todos os técnicos" de dentro da aba; o budget (quadros, tabelas e lista de
 *    clientes) passa a seguir o filtro do topo, como as outras abas. Fica a busca por nome.
 *  - Novos clientes: a lista de prospecção segue o Distrital e a Regional do topo (no Integra
 *    saem os filtros próprios; no CRIA o filtro do topo aparecia mas não valia aqui). Saídas
 *    também seguem o topo. A busca por nome continua.
 *  - As listas Distrital e Regional do topo passam a trazer também quem só aparece na base de
 *    vendas (para a prospecção), não só quem tem cliente no programa.
 * Nada muda nos dados, nas carteiras ou em quem vê o quê: o filtro só esconde, nunca mostra a
 * mais. Aplicado pelo portal ao abrir (versão completa e de carteira), sem regerar os .bin.
 * Cada troca procura um trecho exato do código; se não achar, não mexe e avisa no console. */
(function (g) {
  function trocar(html, de, para, log) {
    if (html.indexOf(de) < 0) { log.push(de.slice(0, 50)); return html; }
    return html.split(de).join(para);
  }

  var SEM_DATA = "['fAno','fMesIni','fMesFim','fCategoria','fLinha']";

  // Executada dentro do dash, sobre o campo que já representa "Envio de dados".
  function tipoEnvio(cliente) {
    var texto = String((cliente && cliente.software) || '').trim().replace(/\s+/g, ' ');
    var chave = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!chave || /^(na|naoinformado|seminformacao)$/.test(chave)) return 'Não informado';
    if (chave.indexOf('ideagri') >= 0) return 'Ideagri';
    if (chave.indexOf('excel') >= 0) return 'Excel';
    if (/^(dcu|dcunlimited|dc305|dairycomp.*)$/.test(chave)) return 'DairyComp';
    if (chave === 'mydc') return 'MyDC';
    if (chave === 'appaltacriacampo') return 'App Alta CRIA Campo';
    return texto;
  }

  function aplicarEnvio(html, log) {
    var pendentes = [];
    var filtros = /\bfunction (applyFilters|buildFilterOptions|anPassFilters)\([^)]*\)\s*\{/g;
    var encontrados = new Set();
    html.replace(filtros, function (_, nome) { encontrados.add(nome); return _; });
    if (encontrados.size !== 3) {
      log.push('funções do filtro de tipo de envio');
      return html;
    }
    var out = trocar(html, '<button class="fclear" id="fClear"',
      '<div class="fgroup"><label for="fEnvio">Tipo de envio</label><select id="fEnvio"><option value="">Todos</option></select></div>\n  <button class="fclear" id="fClear"', pendentes);
    out = trocar(out, "'fRegional','fEstado','fDistrital','fTecnico','fCliente'].forEach(id=>",
      "'fRegional','fEstado','fDistrital','fTecnico','fCliente','fEnvio'].forEach(id=>", pendentes);
    out = trocar(out, "if(exc!=='tecnico'&&f.tecnico&&c.tecnico!==f.tecnico)return false;",
      "if(exc!=='envio'&&f.envio&&tipoEnvio(c.clientRef||c)!==f.envio)return false;\n    if(exc!=='tecnico'&&f.tecnico&&c.tecnico!==f.tecnico)return false;", pendentes);
    out = trocar(out, "const cl=state.clients.length?state.clients:state.records;",
      "const cl=state.clients.length?state.clients:state.records;\n" +
      "  const envios=uniq(cl.concat(state.saidas||[],state.cand||[]).filter(c=>cPass(c,'envio')).map(c=>tipoEnvio(c.clientRef||c)));\n" +
      "  if(f.envio&&!envios.includes(f.envio))envios.push(f.envio);\n" +
      "  envios.sort((a,b)=>a==='Não informado'?1:b==='Não informado'?-1:a.localeCompare(b,'pt-BR'));\n" +
      "  const envioSel=document.getElementById('fEnvio');\n" +
      "  envioSel.replaceChildren(new Option('Todos',''),...envios.map(v=>new Option(v,v)));\n" +
      "  envioSel.value=f.envio||'';", pendentes);
    // As tabelas de clientes e as vendas têm o mesmo filtro geográfico, mas vendas
    // guardam o cadastro da fazenda em clientRef.
    [["(!f.tecnico||c.tecnico===f.tecnico)", "f", "c"],
     ["(!fF.tecnico||c.tecnico===fF.tecnico)", "fF", "c"],
     ["(!f.tecnico||r.tecnico===f.tecnico)", "f", "r.clientRef||r"]].forEach(function (p) {
      out = trocar(out, p[0], "(!" + p[1] + ".envio||tipoEnvio(" + p[2] + ")===" + p[1] + ".envio)&&" + p[0], pendentes);
    });
    if (pendentes.length) {
      log.push.apply(log, pendentes);
      return html;
    }
    out = out.replace(/\bfunction applyFilters\(/, tipoEnvio.toString() + '\nfunction applyFilters(');
    out = out.replace('__soGeo=!f.estado', '__soGeo=!f.envio&&!f.estado');
    out = out.replace("if(f.cliente&&!rows.some(c=>c.nome===f.cliente))",
      "if(f.cliente&&!rows.some(c=>c.nome===f.cliente)&&(!f.envio||state.clients.some(c=>c.cliente===f.cliente&&tipoEnvio(c)===f.envio)))");
    out = out.replace("hidden=n00-list.length;",
      "if(state.filters.envio)list=list.filter(o=>{const cad=clFindOwner(o.k);return cad&&tipoEnvio(cad.c)===state.filters.envio;});\n  hidden=n00-list.length;");
    out = out.replace("if(f.tecnico)bits.push('Técnico: '+f.tecnico);",
      "if(f.tecnico)bits.push('Técnico: '+f.tecnico);\n  if(f.envio)bits.push('Tipo de envio: '+f.envio);");
    out = out.replace(/(const LBL=\{categoria:'Categoria')/, "$1,envio:'Tipo de envio'");
    out = out.replace("Filtre pelo topo (Regional, Estado, Distrital, Técnico, Cliente)",
      "Filtre pelo topo (Regional, Estado, Distrital, Técnico, Cliente, Tipo de envio)");
    return out;
  }

  function comum(html, id, log) {
    /* 1) O filtro do topo aparece nas abas que o escondiam */
    html = trocar(html, "clientes:'all',cliint:'all',budget:'all',detalhes:'all',",
      "clientes:" + SEM_DATA + ",cliint:" + SEM_DATA + ",budget:" + SEM_DATA + ",detalhes:'all',", log);
    // Novos clientes (prospecção): valem só Distrital e Regional (a base de vendas não tem técnico nem cadastro)
    if (id === 'integra') html = trocar(html, "detalhes:'all',analise:'all',", "detalhes:'all',analise:['fAno','fMesIni','fMesFim','fCategoria','fLinha','fCatCliente','fEstado','fTecnico','fCliente'],", log);

    /* 2) Clientes cadastrados e Prospectos: valem os filtros do topo; saem os da aba */
    html = trocar(html, "function ciPass(r,exc){\n  const c=r.c;const ciSt=CIX.st;\n",
      "function ciPass(r,exc){\n  const c=r.c;const ciSt=CIX.st;\n  if(!anPassFilters(c))return false;\n", log);
    html = trocar(html,
      "$('Filt').innerHTML=ciSel(P+'Tec','Técnico',ciOpts(pool,'tecnico','tec'),ciSt.tec)+ciSel(P+'Dist','Gerente distrital',ciOpts(pool,'distrital','dist'),ciSt.dist)+ciSel(P+'Reg','Regional',ciOpts(pool,'regional','reg'),ciSt.reg)\n    +",
      "ciSt.tec=ciSt.dist=ciSt.reg=ciSt.uf='';\n  $('Filt').innerHTML='<span class=\"hint\" style=\"align-self:center\">Filtre pelo topo (Regional, Estado, Distrital, Técnico, Cliente)</span>'\n    +", log);
    // contagens dos atalhos (Ativos/Saídas/VIP) também seguem o filtro do topo
    html = trocar(html,
      "const lab={int:'Ativos ('+state.clients.length+')',out:'Saídas ('+state.saidas.length+')',cand:'Prospectos ('+state.cand.length+')'};",
      "const __n=a=>(a||[]).filter(anPassFilters).length;const lab={int:'Ativos ('+__n(state.clients)+')',out:'Saídas ('+__n(state.saidas)+')',cand:'Prospectos ('+__n(state.cand)+')'};", log);

    // Integra: quadro "Cadastro incompleto" também segue o filtro do topo
    if (id === 'integra') html = trocar(html, "const rows=(state.clients||[]).map(c=>{const f=[];if(!(+c.vacasLact>0))",
      "const rows=(state.clients||[]).filter(anPassFilters).map(c=>{const f=[];if(!(+c.vacasLact>0))", log);

    // atalhos VIP e Ficha incompleta também contam só quem passa no filtro do topo
    html = trocar(html, "const nInc=state.clients.filter(c=>clMissing(c).length).length;",
      "const nInc=state.clients.filter(c=>anPassFilters(c)&&clMissing(c).length).length;", log);
    if (id === 'cria') html = trocar(html, "data-vipf=\"1\">★ VIP (${state.clients.filter(c=>c.vip==='SIM').length})",
      "data-vipf=\"1\">★ VIP (${state.clients.filter(c=>anPassFilters(c)&&c.vip==='SIM').length})", log);

    /* 3) Budget segue o filtro do topo; sai o "Todos os técnicos" */
    html = trocar(html, "const W=bdWin(),by=W.by,cl=state.clients;", "const W=bdWin(),by=W.by,cl=state.clients.filter(anPassFilters);", log);
    html = trocar(html, "['Clientes ativos',fmtNum(state.clients.length),", "['Clientes ativos',fmtNum(R.cs.length),", log);
    html = trocar(html, "'base: '+R.W.lab+' · '+pl(state.clients.length,'cliente ativo','clientes ativos')",
      "'base: '+R.W.lab+' · '+pl(R.cs.length,'cliente ativo','clientes ativos')", log);
    html = trocar(html, "const q=clSn(bdUI.q),tec=bdUI.tec;", "const q=clSn(bdUI.q),tec='';", log);
    html = trocar(html, '<select id="bdTec">', '<select id="bdTec" style="display:none">', log);

    /* 4) Novos clientes: prospecção segue Distrital e Regional do topo; Saídas também */
    var geo = "const __fD=state.filters.distrital||'',__fR=state.filters.regional||'';" +
      "if(__fD)list=list.filter(o=>(anGeo(o.k)[0]||'')===__fD);if(__fR)list=list.filter(o=>(anGeo(o.k)[1]||'')===__fR);";
    if (id === 'integra') {
      html = trocar(html,
        "  if(anSt.dist&&!optD.includes(anSt.dist))anSt.dist='';\n  if(anSt.reg&&!optR.includes(anSt.reg))anSt.reg='';\n  if(anSt.dist)list=list.filter(o=>gD(o)===anSt.dist);\n  if(anSt.reg)list=list.filter(o=>gR(o)===anSt.reg);\n",
        "  anSt.dist=anSt.reg='';" + geo + "\n", log);
      html = trocar(html,
        "c+=so('anDist','Gerente distrital',r.optD||[],anSt.dist||'')+so('anReg','Regional',r.optR||[],anSt.reg||'');",
        "void so;", log);
      html = trocar(html, 'Use os filtros de <b>Gerente distrital</b> e <b>Regional</b> (um limita as opções do outro).',
        'Use os filtros de <b>Distrital</b> e <b>Regional</b> do topo.', log);
    } else {
      html = trocar(html,
        "if(anSt.tipo!=='TODOS')list=list.filter(o=>{const g=GEO.N[o.k];const t=g?g[4]:1;return anSt.tipo==='PF'?t===0:t===1;});\n  hidden=n00-list.length;",
        "if(anSt.tipo!=='TODOS')list=list.filter(o=>{const g=GEO.N[o.k];const t=g?g[4]:1;return anSt.tipo==='PF'?t===0:t===1;});\n  " + geo + "\n  hidden=n00-list.length;", log);
    }
    html = trocar(html, "r=anTableClients(state.saidas,O,", "r=anTableClients(state.saidas.filter(anPassFilters),O,", log);

    /* 6) Cashback: cliente escolhido no topo aparece mesmo sem cash (com R$ 0), e a carteira
     *    nunca fica com a lista de um filtro anterior quando o filtro não acha nada */
    html = trocar(html, "const rows=Object.values(C).filter(c=>c.bY!==0||c.eY!==0);",
      "const rows=Object.values(C).filter(c=>c.bY!==0||c.eY!==0||(f.cliente&&c.nome===f.cliente));\n" +
      "  if(f.cliente&&!rows.some(c=>c.nome===f.cliente)){const cad=(state.clients||[]).find(c=>c.cliente===f.cliente)||{};" +
      "rows.push({nome:f.cliente,cad,tecnico:cad.tecnico||'—',distrital:cad.distrital||'—',estado:cad.estado||'—',bY:0,eY:0,ePd:0,bulls:{},hist:{},semVenda:true});}", log);
    html = trocar(html, "const act=rows.filter(c=>c.cash>0);",
      "const act=rows.filter(c=>c.cash>0||(f.cliente&&c.nome===f.cliente));", log);
    html = trocar(html,
      "<p>Importe a base de vendas ou ajuste os filtros.</p></div>';document.getElementById('cashCalc').innerHTML='';return;}",
      "<p>Importe a base de vendas ou ajuste os filtros.</p></div>';document.getElementById('cashCalc').innerHTML='';" +
      "try{cashList=[];cashSt.sel='';document.getElementById('cashTbl').innerHTML='<tbody><tr><td colspan=\"2\" class=\"cc-empty\">Nenhum cliente com esses filtros.</td></tr></tbody>';" +
      "document.getElementById('cashListSub').textContent='0 clientes';document.getElementById('cashFlt').innerHTML='';}catch(e){}return;}", log);

    /* 5) Distrital e Regional do topo trazem também quem só está na base de vendas (prospecção) */
    html = trocar(html,
      "fill('fRegional',uniq(cl.filter(c=>cPass(c,'regional')).map(c=>c.regional)));",
      "const __geo=(i,o,v)=>{try{if(typeof GEO==='undefined'||!GEO.N)return [];const s=new Set();Object.values(GEO.N).forEach(g=>{if(!g||g[i]<0)return;const a=(i?GEO.R:GEO.D)[g[i]],b=g[o]>=0?(o?GEO.R:GEO.D)[g[o]]:'';if(a&&(!v||b===v))s.add(a);});return [...s];}catch(e){return [];}};\n" +
      "  const __soGeo=!f.estado&&!f.tecnico&&!f.cliente&&!f.catcliente&&!f.categoria&&!f.linha;\n" +
      "  fill('fRegional',uniq(cl.filter(c=>cPass(c,'regional')).map(c=>c.regional).concat(__soGeo?__geo(1,0,f.distrital):[])));", log);
    html = trocar(html,
      "fill('fDistrital',uniq(cl.filter(c=>cPass(c,'distrital')).map(c=>c.distrital)));",
      "fill('fDistrital',uniq(cl.filter(c=>cPass(c,'distrital')).map(c=>c.distrital).concat(__soGeo?__geo(0,1,f.regional):[])));", log);
    return html;
  }

  function aplicar(html, id) {
    if (id !== 'cria' && id !== 'integra') return html;
    var log = [];
    var out = comum(html, id, log);
    if (id === 'cria') out = aplicarEnvio(out, log);
    if (log.length) console.warn('FiltroUnico (' + id + '): trechos não encontrados', log);
    return out;
  }

  g.FiltroUnico = { aplicar: aplicar };
})(typeof window !== 'undefined' ? window : globalThis);
