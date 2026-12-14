"""Aplica os ajustes corporativos acima da interface original V10."""

from pathlib import Path


def aplicar(html):
    pasta = Path(__file__).parent

    def trocar(antes, depois):
        nonlocal html
        if html.count(antes) != 1:
            raise ValueError(f"Trecho da interface V10 ausente ou repetido: {antes[:90]}")
        html = html.replace(antes, depois, 1)

    trocar("function overview(base,rows)", (pasta / "painel.js").read_text(encoding="utf8") + "\nfunction overview(base,rows)")
    trocar("${kpi('Faturamento líquido',R(a.v))}${kpi('Margem de contribuição',p(a.p))}",
           "${kpi('Receita da amostra fiscal',R(a.v))}${kpi('Margem fiscal com frete estimado',p(a.p))}")
    trocar('return `<div class="cards">${kpi(\'Receita da amostra fiscal\'',
           'return biResumo()+v10PlanPanel()+`<div class="cards">${kpi(\'Receita da amostra fiscal\'')
    trocar("return panel('Efeito das exclusões'", """return (M.pendencias.length ? panel('Classificação fiscal a validar',
      table(['Data','Código','Qtd.','Receita da linha','Fonte'],M.pendencias.map(r=>[E(r[0]),E(r[1]),n(r[2]),R(r[3]),E(r[4])]))
      +'<p class="muted">Código e descrição divergentes. A linha fica segregada até a confirmação da embalagem.</p>') : '') + panel('Efeito das exclusões'""")
    trocar("const defaults={target:25,freight:3,decline:3}",
           "const defaults={target:25,minimum:0,freight:3,decline:3,financeRate:0,campaignDiscount:5,campaignCash:2,campaignBonus:2,campaignGrowth:20}")
    trocar("${field('parDecline','Alerta de queda de margem (p.p.)',g.decline,100)}",
           """${field('parDecline','Alerta de queda de margem (p.p.)',g.decline,100)}
           ${field('parMinimum','Margem mínima (%)',g.minimum,80)}
           ${field('parFinance','Custo financeiro ao mês (%)',g.financeRate,100)}
           ${field('parDiscount','Desconto de campanha (%)',g.campaignDiscount,99)}
           ${field('parCash','Crédito de campanha (%)',g.campaignCash,100)}
           ${field('parBonus','Comissão adicional (%)',g.campaignBonus,100)}
           ${field('parGrowth','Hipótese de crescimento (%)',g.campaignGrowth,1000)}""")
    trocar("paramStore[a]={...params(a),target:t,freight:f,decline};", """const adicionais={minimum:read('parMinimum',80),financeRate:read('parFinance',100),
      campaignDiscount:read('parDiscount',99),campaignCash:read('parCash',100),
      campaignBonus:read('parBonus',100),campaignGrowth:read('parGrowth',1000)};
      if(Object.values(adicionais).includes('')||adicionais.minimum>t)throw Error('Confira os parâmetros e a margem mínima.');
      paramStore[a]={...params(a),target:t,freight:f,decline,...adicionais};""")
    trocar("let a=$('ar').value,g=params(a);delete g.items?.[paramSku];paramStore[a]=g;", """
      let a=$('ar').value,g=params(a),items={...g.items};delete items[paramSku];paramStore[a]={...g,items};""")
    trocar("Salvas neste navegador; não alteram margens realizadas.", "Aguardando conexão com o servidor.")
    trocar("(persisted?'Armazenamento local':'Armazenamento local indisponível')", "'Aguardando conexão'")
    trocar("let paramStore={};let persisted=true;try{paramStore=JSON.parse(localStorage.getItem('alta.margem.v6.params')||'{}')||{}}catch(e){persisted=false}", "let paramStore={};")
    trocar("try{v10Plans=JSON.parse(localStorage.getItem('alta.margem.v10.actions')||'{}')||{}}catch(e){}", "")
    start = html.index("function v10Local()")
    html = html[:start] + html[html.index("function v10Toast", start):]
    trocar("if(!v10Auth()){v10Local();return}if(!v10Connected)", "if(!v10Connected)")
    start = html.index("async function v10Save(")
    html = html[:start] + """async function v10Save(area,kind,value){
      if(v10Busy||!v10Connected)return false;
      v10Busy=true;
      let key=area+'|'+kind;
      try{
        let j=await v10Api('save',{area,kind,value,revision:v10Rev[key]||0});
        v10Rev[key]=j.revision;
        (kind==='actions'?v10Plans:paramStore)[area]=value;
        if(kind==='params'&&$('ar').value===area){target=params().target;applyManual();campaignScope={}}
        v10Status='Alteração confirmada';
        v10Toast('Alteração compartilhada confirmada.');
        return true;
      }catch(e){
        v10Connected=false;
        v10Status='Gravação sem confirmação. Recarregue a configuração.';
        v10Toast(e.message);
        return false;
      }finally{
        v10Busy=false;
        render();
      }
    }
""" + html[html.index("function v10ApplyPrices", start):]
    trocar("v10PriceStatus='Lista consultada no servidor';tierSel='auto';promoMode=false;", """
      v10PriceStatus=j.stale?'Lista desatualizada · última captura válida':'Lista oficial atualizada';
      tierSel='auto';promoMode=false;campaignScope={};""")
    trocar("v10Toast('Lista oficial atualizada. Histórico fiscal preservado.')", "v10Toast(v10PriceStatus)")
    trocar("v10PriceStatus='Falha na sincronização · fotografia anterior preservada';", "v10PriceStatus='Falha na sincronização · última captura disponível';")
    trocar("v10PriceDate=M.meta.asof", "v10PriceDate=M.meta.precoOriginal||M.meta.asof")
    trocar("361.276 registros da fotografia importada · atualização depende do ciclo de geração",
           "${n(C5.total)} registros · dados até ${E(M.meta.biAte)}")
    trocar("${n(D.length)} linhas · fotografia parcial de 2025–2026", "${n(D.length)} linhas · amostra com dados até ${E(M.meta.fiscalAte)}")
    start = html.index("function v10PlanPanel()")
    html = html[:start] + (pasta / "acoes.js").read_text(encoding="utf8") + "\n" + html[html.index(
        "document.addEventListener('click',e=>{if(e.target.id==='v10sync')", start):]
    trocar("const v10Areas=Object.keys(areaAccent).filter(Boolean), v10Keys=['params','actions'];",
           "const v10Areas=Object.keys(areaAccent).filter(Boolean);")
    trocar("v10Busy=false,v10Epoch=0;", "v10Busy=false;")
    trocar("paramStore[a]={...params(a),target:t,freight:f,decline,...adicionais};target=t;persist();render()",
           "v10Save(a,'params',{...params(a),target:t,freight:f,decline,...adicionais})")
    trocar("paramStore[a]={...g,items:{...(g.items||{}),[paramSku]:m}};persist();render()",
           "v10Save(a,'params',{...g,items:{...(g.items||{}),[paramSku]:m}})")
    trocar("paramStore[a]={...g,items};persist();render()", "v10Save(a,'params',{...g,items})")
    html = html.replace("v10Auth()&&(!v10Connected||v10Busy)", "!v10Connected||v10Busy")
    trocar("monthly:''});Object.assign(st", "monthly:params().financeRate||''});Object.assign(st")
    trocar("function selectArea(a){$('ar')", "function selectArea(a){v10Editing='';$('ar')")
    trocar("let candidates=[...by(base,r=>r[3])].map(([k,d])=>({k,d,name:P[d[0][0]][0]+(d[0][0]>=67?' · '+(B[k]?.[0]||d[0][4]):'')})).sort((a,b)=>a.name.localeCompare(b.name));",
           "let candidates=candidatosPreco(base);")
    trocar("if(b&&b[3]>0)tiers", "if(b&&(b[3]>0||b[4]>0))tiers")
    trocar("if(tierSel==='auto'||+tierSel>=tiers.length){let idx=tiers.findIndex(a=>a[0]===tiers[0]?.[0]&&qty>=a[10]&&(!a[11]||qty<=a[11]));tierSel=String(idx<0?0:idx)}let t=tiers[+tierSel]",
           "let autoTier=tiers.findIndex(a=>a[0]===tiers[0]?.[0]&&qty>=a[10]&&(!a[11]||qty<=a[11]));let t=tiers[tierSel==='auto'?Math.max(0,autoTier):+tierSel]")
    trocar("${i==tierSel?'selected':''}", "${(tierSel==='auto'?Math.max(0,autoTier):+tierSel)===i?'selected':''}")
    trocar("let baseOffer=promoMode&&pm>0?pm:pp;", "let baseOffer=promoMode&&promoEligible&&pm>0?pm:expired||tierMismatchForOffer(t)?null:pp;")
    trocar("function precoCampanha(x, q)", """function tierMismatchForOffer(t) {
      return Boolean(t && (qty < t[10] || (t[11] && qty > t[11])));
    }
    function precoCampanha(x, q)""")
    trocar("actual<0?'Contribuição negativa':actual<goal?", "actual<0?'Contribuição negativa':actual<params().minimum/100?'Abaixo da margem mínima':actual<goal?")
    trocar("function campaignSeed(x,t={discount:0,cash:0,bonus:0,growth:20}){let r=x.refp,g=params(x.area);return {code:x.code,price:r.price,cost:r.c,tax:r.t*100,comm:r.co*100,freight:g.freight,goal:g.target,volume:Math.max(1,Math.round(r.q)),discount:t.discount,cash:t.cash,bonus:t.bonus,growth:t.growth,fixed:0,financeRate:'',baseDays:'',promoDays:''}}",
           """function campaignSeed(x,t={discount:0,cash:0,bonus:0}){
      const r=x.refp,g=params(x.area),m=g.items?.[x.code]||{},volume=Math.max(1,Math.round(r.q));
      const prazo=g.financeRate?termsRef(x.d).days:null;
      return {code:x.code,price:precoCampanha(x,volume*(1+g.campaignGrowth/100))??'',cost:m.cost===''||m.cost==null?r.c:m.cost,
        tax:m.tax===''||m.tax==null?r.t*100:m.tax,comm:m.comm===''||m.comm==null?r.co*100:m.comm,
        freight:g.freight,goal:g.target,volume,discount:t.discount,cash:t.cash,bonus:t.bonus,
        growth:g.campaignGrowth,fixed:0,financeRate:g.financeRate||'',baseDays:prazo??'',promoDays:prazo??''};
    }""")
    trocar("return {code,area,name,refp,b:B[code],tiers:L[code]||[]}", "return {code,area,name,refp,d,b:B[code],tiers:L[code]||[]}")
    trocar("let s=campaignSeed(x,t),z=campaignCalc(s);",
           """const g=params(x.area);
           const premissas={discount:t.id==='volume'?g.campaignDiscount:0,cash:t.id==='return'?g.campaignCash:0,bonus:t.id==='seller'?g.campaignBonus:0};
           let s=campaignSeed(x,premissas),z=campaignCalc(s);""")
    trocar("x.refp.quality!=='Restrita'&&!x.refp.stale&&(!isSemen(x.area)||x.b?.[7]==='DISPONIVEL')",
           "v10SyncAt&&!v10PriceStatus.startsWith('Lista desatualizada')&&!v10PriceStatus.startsWith('Falha')&&x.refp.quality!=='Restrita'&&!x.refp.stale")
    trocar("Preço médio fiscal de referência (R$)", "Preço-base da campanha (R$)")
    trocar("+${o.t.growth}%", "+${o.s.growth}%")
    trocar("Cenário inicial: +20% de volume (hipótese, não previsão), margem-alvo da área e frete gerencial.",
           "A hipótese de volume, a margem-alvo e o frete vêm dos parâmetros da área.")
    trocar("Valores calculados com o preço observado, não com preço de lista.",
           "As sugestões partem de preço oficial cadastrado para a faixa e de uma referência de custo.")
    trocar("D.map(r=>r[2]))].sort()", "[...D.map(r=>r[2]),...M.bi.map(r=>r[2])])].sort()")
    trocar("dados até ${E(M.meta.biAte)}", "dados até ${E(M.meta.biAte)} · importação ${E(M.meta.geradoEm)}")
    return html
