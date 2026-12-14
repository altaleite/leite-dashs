/* Teste de regressão sem dados reais ou credenciais.
   Uso: node tools/testar_budget_produtos.js (a partir da raiz do repositório).
   Simula o DOM e o Apps Script. Não substitui homologação autenticada. */
async function run(front,server,loginServer) {
  const assert=(ok,msg)=>{if(!ok)throw new Error(msg)};
  const close=(a,b)=>Math.abs(a-b)<0.00001;
  const sum=(m,k)=>Object.values(m).reduce((a,b)=>a+b[k],0);
  const pct=[.05,.06,.07,.08,.09,.10,.11,.12,.08,.08,.08,.08];
  assert(close(pct.reduce((a,b)=>a+b,0),1),"Fixture soma 100%");
  const months=fn=>Object.fromEntries(Array.from({length:12},(_,i)=>[i+1,fn(i)]));
  const ly=months(i=>({fat_total:200+i,uni_total:10,pm_meta:(200+i)/10}));
  const col=months(i=>({fat_pacote:120.13+i,kg_pacote:22.16,fat_balde:300.11,kg_balde:49.57,fat_sos:17.99,kg_sos:4.12,fat_total:438.23+i,kg_total:75.85}));
  const ref={source:"Painel de teste (dados fictícios)",products:{altalyte:ly,colostro:col}};
  const cfg={pcts:{alta_lyte:pct,colostro:pct,sos_beef:pct,eu_conv:pct},annual:{alta_lyte:{units:1200,price:23}},ref2026:ref};
  const d={ok:true,ultimo:{em:1700000000000},valores:{phasing_2027:cfg}};
  const fakeConsole={warn(){}};
  let calls=[],role="distrital",connectionDown=false;
  const endpoint=(req)=>{
    calls.push(req.dash);
    if(req.dash==="painel")return d;
    if(role==="gestor")return {ok:true,valores:{phasing_2027:{pcts:{alta_lyte:pct},annual:cfg.annual}}};
    if(role==="offline")return {ok:false,error:"sem serviço"};
    return new Function(server+"\n"+
      "ajustesLer_=()=>("+JSON.stringify(d)+");"+
      "sessaoValida_=()=>({dashs:'altalyte',carteira:'X'});"+
      "escopo_=()=> 'X'; papel_=()=> 'distrital';"+
      "return ajustesRotear_("+JSON.stringify(req)+");")();
  };
  const win={addEventListener(){},LeiteAuth:{getSession(){return{}},APPS_SCRIPT_URL:"test"}};
  const a=new Function("window","console","LeiteAuth","fetch","setTimeout",front+";return window.Ajustes;")(
    win,fakeConsole,win.LeiteAuth,async (url,opt)=>{
      if(connectionDown)throw new Error("sem rede");
      return {json:async()=>endpoint(JSON.parse(opt.body))};
    },()=>{}
  );
  const legacy="function getFiltros(){return filters;} function metaAcum(campo,de,ate){var f=getFiltros();if(f.dist!=='todos'||f.reg!=='todos'||f.uf!=='todos')return 0;var tot=0;for(var m=de;m<=ate;m++){if(DB.metas[m]&&DB.metas[m][campo])tot+=DB.metas[m][campo];}return tot;}function render(){var f=getFiltros();return f.ano===2026?metaAcum('fat_total',1,12):0;}";
  const html=(db)=>'<html><head></head><body><div class="tabs"><div data-tab="painel" class="tab active">Painel Executivo</div></div><div class="content"><section id="tab-painel" class="sec active"></section></div><script>var DB = '+JSON.stringify(db)+';\n'+legacy+'</script></body></html>';
  const extract=(out)=>JSON.parse(out.match(/var DB = (.*?);\nfunction/)[1]);
  const lyDB={rows:[{op:"V",ano:2026,mes:1,fat:20,qtd:1,metas_2027:{fat_total:99}}],metas:ly,metas_2027:ly,ultima_data:"2026-01-15"};
  const projected=await a.buscar("altalyte",false);
  const q=projected.valores.phasing_2027;
  assert(Object.keys(q.pcts).join()==="alta_lyte","Só phasing autorizado");
  assert(Object.keys(q.ref2026.products).join()==="altalyte","Só comparativo autorizado");
  assert(!projected.pode&&calls.join()==="altalyte","Distrital sem leitura do Painel");
  const out=a.aplicar(html(lyDB),"altalyte",projected,false),db=extract(out);
  assert(close(sum(db.metas_2027,"uni_total"),1200)&&close(sum(db.metas_2027,"fat_total"),27600),"Meta anual");
  assert(JSON.stringify(db.metas)===JSON.stringify(ly)&&JSON.stringify(db.rows)===JSON.stringify(lyDB.rows),"Preservação da base");
  assert(Object.values(db.metas_2027).every(x=>close(x.pm_meta,23)),"Preço médio");
  assert(Object.keys(db.metas_2027).length===12,"Doze meses");
  const js=out.match(/<script>\(function budgetProdutoDentro[\s\S]*?<\/script>/)[0].slice(8,-9);
  function render(script,DB){
    const made=[], navNodes=[];
    const node=()=>({classList:{add(){},remove(){}},dataset:{},addEventListener(){},setAttribute(){},after(n){navNodes.push(n)},appendChild(n){navNodes.push(n)},querySelector(){return null},innerHTML:""});
    const nav=node(),content=node(),doc={readyState:"complete",getElementById(){return null},querySelector(x){return x===".tabs"?nav:x===".content"?content:null},querySelectorAll(){return []},createElement(){const n=node();made.push(n);return n}};
    new Function("document","DB","window","rfns","tabAtiva","console",script+"\nrfns.budget2027();")(doc,DB,{scrollTo(){}},{},"painel",fakeConsole);
    assert(made[0].dataset.tab==="budget2027"&&made[1].id==="tab-budget2027","Aba montada");
    return made[1].innerHTML;
  }
  const h=render(js,db);
  assert(h.includes("27.600,00")&&h.includes("Q4")&&h.includes(ref.source),"Metas e comparativo renderizados");
  const native=months(()=>({fat_total:777,uni_total:20}));
  assert(!render(js,{...db,real_forecast_2026:native}).includes(ref.source),"Série nativa tem prioridade");
  const colProjected={ok:true,valores:{phasing_2027:{pcts:{colostro:pct,sos_beef:pct},ref2026:{source:ref.source,products:{colostro:col}}}}};
  const cOut=a.aplicar(html({rows:[],metas:col,metas_2027:col,ultima_data:"2026-01-15"}),"colostro",colProjected,true),cDB=extract(cOut);
  for(const k of ["fat_pacote","kg_pacote","fat_balde","kg_balde","fat_sos","kg_sos"])assert(close(sum(cDB.metas_2027,k),sum(col,k)),"Total preservado "+k);
  const ch=render(cOut.match(/<script>\(function budgetProdutoDentro[\s\S]*?<\/script>/)[0].slice(8,-9),cDB);
  assert(ch.includes("Colostro 470 g")&&ch.includes("SOS Beef")&&ch.includes("Realizado nacional não exibido"),"Seletores e escopo de carteira");
  const missing=a.aplicar(html({rows:[],metas:col}),"colostro",colProjected,false);
  assert(missing.includes("NÃO sincronizadas")&&!extract(missing).metas_2027,"Ausência de fonte não inventa metas");
  assert(a.aplicar(html(lyDB),"altalyte",{ok:false,valores:{}},false).includes("Não foi possível consultar"),"Aviso offline");
  calls=[];role="gestor";const full=await a.buscar("altalyte",true);
  assert(calls.join()==="altalyte,painel"&&Object.keys(full.valores.phasing_2027.ref2026.products).join()==="altalyte","Compatibilidade com acesso autorizado ao Painel");
  calls=[];role="offline";const off=await a.buscar("altalyte",false);
  assert(!off.ok&&calls.join()==="altalyte","Sem fallback não autorizado");
  connectionDown=true;calls=[];
  const disconnected=await a.buscar("altalyte",false);
  assert(!disconnected.ok&&disconnected.erro==="sem conexão"&&calls.length===0,"Falha de rede sinalizada");
  const offlineHtml=a.aplicar(html(lyDB),"altalyte",disconnected,false);
  assert(offlineHtml.includes("Não foi possível consultar")&&JSON.stringify(extract(offlineHtml).metas_2027)===JSON.stringify(ly),"Fallback mantém as metas publicadas");
  const auth=new Function(server+"\n"+
    "ajustesLer_=()=>("+JSON.stringify(d)+");"+
    "sessaoValida_=()=>({dashs:'altalyte'});"+
    "escopo_=()=> 'X'; papel_=()=> 'distrital';"+
    "return {other:ajustesRotear_({dash:'colostro',op:'ler'}),write:ajustesRotear_({dash:'altalyte',op:'salvar'})};")();
  assert(!auth.other.ok&&!auth.write.ok,"Servidor bloqueia leitura indevida e edição");

  // Usa as regras reais de papel e escopo. Só a sessão e as fontes de dados são simuladas.
  const rotas=new Function("ajuste",loginServer+"\n"+server+`
    var usuario;
    sessaoValida_=()=>usuario;
    ajustesLer_=()=>ajuste;
    chaves_=()=>({
      painel:{todos:{f:'nacional'}},
      altalyte:{todos:{f:'nacional'},DISTRITAL_TESTE:{f:'distrital'},REGIONAL_TESTE:{f:'regional'}},
      colostro:{todos:{f:'nacional'},DISTRITAL_TESTE:{f:'distrital'},REGIONAL_TESTE:{f:'regional'}}
    });
    registrar_=()=>{};
    return {
      executar(u,dash,op){usuario=u;return ajustesRotear_({dash,op});},
      listar(u){usuario=u;return chavesDashs_();}
    };
  `)(d);
  for(const [perfil,carteira,arquivo] of [["Gestor","","nacional"],["Distrital","DISTRITAL_TESTE","distrital"],["Regional","REGIONAL_TESTE","regional"]]){
    const user={perfil,carteira,dashs:"todos"};
    const arquivos=rotas.listar(user).dashs;
    assert(!!arquivos.painel===(perfil==="Gestor"),perfil+": autorização do Executivo");
    assert(rotas.executar(user,"painel","ler").ok===(perfil==="Gestor"),perfil+": ajustes do Executivo");
    for(const [dash,lines] of [["altalyte","alta_lyte"],["colostro","colostro,sos_beef"]]){
      const result=rotas.executar(user,dash,"ler");
      const product=result.valores.phasing_2027;
      assert(arquivos[dash].f===arquivo&&arquivos[dash].carteira===(perfil!=="Gestor"),perfil+": arquivo na carteira correta");
      assert(result.ok&&!result.pode&&Object.keys(product.pcts).join()===lines,perfil+": phasing do produto solicitado");
      assert(Object.keys(product.ref2026.products).join()===dash,perfil+": referência só do produto solicitado");
      assert(!rotas.executar(user,dash,"salvar").ok,perfil+": meta do produto em somente leitura");
    }
  }
  assert(!rotas.executar(null,"altalyte","ler").ok,"Sessão inválida sem acesso à referência");
  assert(!rotas.executar({perfil:"Regional",carteira:"REGIONAL_TESTE",dashs:"colostro"},"altalyte","ler").ok,"Restrição individual da lista de painéis");
  return {status:"OK",testes:["12 meses e fechamento anual","Preço médio ponderado","Preservação de 2026 e vendas","Montagem das duas abas","Comparativo privado e prioridade da série nativa","Totais por formato de Colostro","Falha de rede e preservação da base","Gestor, distrital e regional com o escopo do servidor","Sessão inválida e restrição individual"]};
}

if (require.main===module) {
  const fs=require('fs'),path=require('path');
  const root=path.resolve(__dirname,'..');
  run(fs.readFileSync(path.join(root,'ajustes.js'),'utf8'),fs.readFileSync(path.join(root,'tools','Ajustes.gs'),'utf8'),fs.readFileSync(path.join(root,'tools','Codigo.gs'),'utf8')).then(r=>console.log(r)).catch(e=>{console.error(e);process.exitCode=1;});
}

