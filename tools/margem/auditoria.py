"""Correções da auditoria do dash de Margem (Fael, 31/12/2026). Usado pelo ajustar.py, por trecho exato (falha se sumir).

1. (acesso) nada a mudar aqui: o portal só abre com login e o arquivo publicado é cifrado.
2. Mês da última nota marcado como parcial (filtro, totais, evolução, gráficos); dezembro aparece no filtro Até mês.
3. Selo de período, cenário e frete em cada quadro, cartão e tabela.
4. Queda em pontos percentuais ao lado da relativa; variações prontas na comparação anual.
5. Conta dos alertas fechada na Auditoria; sem "-R$ 0,00"; aviso de arredondamento.
6. "Mostrando X de Y" e busca nas tabelas de Oportunidades e na Auditoria; tipo (convencional/sexado) junto do touro.
7. Estado separado de mercados externos; fórmula, limiar e volume em cada radar; gráfico mensal; barra fixa; data e hora
   de Brasília na tela principal.
Nenhuma fórmula de margem, registro ou marcação muda. JS novo em auditoria.js, estilo em auditoria.css.
"""
import json
import os

AQUI = os.path.dirname(os.path.abspath(__file__))

PAISES = {'ZAO': 'Angola', 'ZAR': 'Argentina', 'ZBO': 'Bolívia', 'ZCO': 'Colômbia', 'ZCR': 'Costa Rica', 'ZEC': 'Equador',
          'ZGT': 'Guatemala', 'ZIN': 'Índia', 'ZKE': 'Quênia', 'ZMZ': 'Moçambique', 'ZNG': 'Nigéria', 'ZPA': 'Panamá',
          'ZPY': 'Paraguai', 'ZSV': 'El Salvador', 'ZTZ': 'Tanzânia', 'ZUG': 'Uganda', 'ZZM': 'Zâmbia'}


def aplicar(html, aviso_comissao=''):
    def t(antes, depois, vezes=1):
        nonlocal html
        if html.count(antes) != vezes:
            raise SystemExit(f'Auditoria da Margem: trecho com {html.count(antes)} ocorrências (esperado {vezes}): {antes[:90]}')
        html = html.replace(antes, depois)

    js = open(os.path.join(AQUI, 'auditoria.js'), encoding='utf8').read()
    css = open(os.path.join(AQUI, 'auditoria.css'), encoding='utf8').read()
    t('</style></head><body>', css + '</style></head><body>')
    t('\nrender();v10Connect();\n', '\nconst AVISO_COMISSAO=' + json.dumps(aviso_comissao, ensure_ascii=False) + ';\n' + js +
      '\nrender();v10Connect();\n')

    # números: zero arredondado nunca sai com sinal de menos
    t(',n=x=>Number(x).toLocaleString(', ',z0=(x,d)=>Math.abs(x)<.5*10**-d?0:Number(x),n=x=>z0(x,0).toLocaleString(')
    t("R=(x,dec=0)=>x==null||!Number.isFinite(x)?'—':x.toLocaleString(", "R=(x,dec=0)=>x==null||!Number.isFinite(x)?'—':z0(x,dec).toLocaleString(")
    t("p=x=>x==null||!Number.isFinite(x)?'—':(100*x).toLocaleString(", "p=x=>x==null||!Number.isFinite(x)?'—':z0(100*x,2).toLocaleString(")

    # estado x mercados externos
    t("stateName=v=>!v?'Sem Estado':states.has(v)?v:'Mercado '+v;", "PAISES=" + json.dumps(PAISES, ensure_ascii=False) +
      ",stateName=v=>!v?'Sem estado':states.has(v)?v:PAISES[v]?PAISES[v]+' ('+v+')':'Mercado '+v;")
    t("opts($('uf'),[...new Set(D.map(r=>r[2]))].sort((a,b)=>stateName(a).localeCompare(stateName(b),'pt-BR')).map(v=>[v||'__SEM_ESTADO__',stateName(v)]));",
      "{let u=[...new Set(D.map(r=>r[2]))].sort((a,b)=>stateName(a).localeCompare(stateName(b),'pt-BR')),op=v=>`<option value=\"${E(v||'__SEM_ESTADO__')}\">${E(stateName(v))}</option>`;"
      "$('uf').innerHTML='<option value=\"\">Todos</option><optgroup label=\"Brasil\"><option value=\"__BR__\">Brasil (todos)</option>'+u.filter(v=>states.has(v)).map(op).join('')+"
      "'</optgroup><optgroup label=\"Mercados externos\"><option value=\"__EXT__\">Exterior (todos)</option>'+u.filter(v=>v&&!states.has(v)).map(op).join('')+"
      "'</optgroup>'+(u.includes('')?'<optgroup label=\"Outros\">'+op('')+'</optgroup>':'')}")
    t("return !v||(v==='__SEM_ESTADO__'?!r[2]:r[2]===v)}", "return !v||(v==='__SEM_ESTADO__'?!r[2]:v==='__BR__'?states.has(r[2]):v==='__EXT__'?!!r[2]&&!states.has(r[2]):r[2]===v)}")
    t('<div class="field"><label>Estado</label><select id="uf">', '<div class="field"><label>Estado / mercado</label><select id="uf">')

    # tabelas: X de Y, busca, selo no rodapé
    t("function table(h,rs){let keys=h.join('|'),keep;", "function table(h,rs,op={}){let keys=h.join('|'),keep;")
    t("$('sc').value==='3'?7:$('sc').value==='1'?6:5,9]", "$('sc').value==='3'?7:$('sc').value==='1'?6:5,10]")
    t("if(h.includes('Notas sinalizadas'))keep=[0,1,2,3,4];", "if(h.includes('Notas sinalizadas'))keep=[0,1,2,3,4,5];if(h.includes('Queda (p.p.)'))keep=[0,1,2,3,4,5];")
    t("tableStore.push({h,rs,keep,page:0,col:-1,dir:-1});return `<div class=\"scroll\"",
      "tableStore.push({h,rs,all:rs,keep,page:0,col:-1,dir:-1,q:'',...op});return `${op.busca&&rs.length>5?`<div class=\"buscatab\"><input type=\"search\" data-busca-tab=\"${id}\" placeholder=\"${E(op.busca)}\" aria-label=\"${E(op.busca)}\"></div>`:''}<div class=\"scroll\"")
    t("if(!rs.length)return '<div class=\"emptytable\">Sem registros no filtro.</div>';",
      "if(!rs.length)return `<div class=\"emptytable\">${tableStore[id].q?'Nada encontrado para “'+E(tableStore[id].q)+'” em '+n(tableStore[id].all.length)+' linhas.':'Sem registros no filtro.'}</div>`;let ts=tableStore[id],tot=ts.total||rs.length;")
    t("${rs.length>size?`<div class=\"tabletools\"><span class=\"muted\">${n(first+1)}–${n(last)} de ${n(rs.length)}</span>",
      "<div class=\"tabletools\"><span class=\"muted mostra\">Mostrando ${rs.length>size?n(first+1)+'–'+n(last):n(rs.length)} de ${n(tot)}${ts.q?' encontrados ('+n(ts.all.length)+' no total)':''}${ts.selo?' · '+E(ts.selo):''}</span>${ts.total>rs.length?`<button type=\"button\" data-open=\"${tabs[5]}\">Ver todos em Oportunidades</button>`:''}${rs.length>size?`")
    t(">Próxima</button></div>`:''}`}", ">Próxima</button>`:''}</div>`}")

    # visão geral
    t('return areaPanel+deteriorationPanel(base,true)', 'return avisoParcial(rows)+areaPanel+deteriorationPanel(base,true)')
    t("panel('Evolução mensal',table(['Mês','Receita','Contribuição','Margem','Registros'],months.map(([k,z])=>[E(monthLabel(k)),",
      "panel('Evolução mensal',graficoMensal(months)+table(['Mês','Receita','Contribuição','Margem','Registros'],months.map(([k,z])=>[mesRotulo(k),")
    t("panel('Comparativo da cobertura disponível',table(", "panel('Comparativo da cobertura disponível',variacaoAnual(compare)+table(")
    t('Cobertura fiscal desigual; não representa o crescimento oficial.</p>',
      "Cobertura fiscal desigual; não representa o crescimento oficial.${temParcial()&&AVISO_COMISSAO?' '+E(AVISO_COMISSAO):''}</p>")
    t('* Fora do cenário:', 'Os totais podem diferir em R$ 1 da soma das partes por arredondamento na tela; a conta usa os centavos.<br>* Fora do cenário:')

    # radares
    t("rank.push({code,name,area,x,y,drop", "rank.push({pid:rr[0][0],code,name,area,x,y,drop")
    t("cols=['Produto · código','Margem anterior','Margem recente','Queda (%)','Potencial de recuperação']",
      "cols=['Produto · código','Margem anterior','Margem recente','Queda (p.p.)','Queda relativa (%)','Potencial de recuperação'],lim=$('ar').value?pp(params().decline/100):[...new Set(v10Areas.map(a=>params(a).decline))].map(v=>pp(v/100)).join(' ou ')+($('ar').value?'':' (definido em cada área)'),conta=regra('queda = margem anterior − margem recente. Potencial = queda × faturamento recente.','Queda de pelo menos '+lim+'.','10 linhas em cada período, em pelo menos 2 meses de cada um.')")
    t("'Radar · deterioração de margem',info+(rank.length?table(cols,shown.map(", "'Radar · deterioração de margem',info+conta+(compact?'':DOIS_CODIGOS)+(rank.length?table(cols,shown.map(")
    t("<small class=\"radar-area\">${E(x.area)}</small>`,p(x.x.p),p(x.y.p),x.x.p>0?p((x.x.p-x.y.p)/x.x.p):'—',R(x.impact)])):",
      "<small class=\"radar-area\">${E(x.area+sufixoTipo(x.code))}</small>`,p(x.x.p),p(x.y.p),pp(x.x.p-x.y.p),x.x.p>0?p((x.x.p-x.y.p)/x.x.p):'—',R(x.impact)]),compact?{total:rank.length}:{busca:'Buscar produto, touro ou código'}):")
    t("Os alertas não significam erro nem perda confirmada.</p>",
      "Os alertas não significam erro nem perda confirmada.</p>${regra('desvio = preço da nota ÷ mediana dos preços do código no ano − 1.','Desvio de 20% ou mais, para cima ou para baixo.','Pelo menos 5% do volume do código no ano e 3 vezes a quantidade mediana por nota. Só códigos com 10 notas ou mais.')}${DOIS_CODIGOS}")
    t("'Preço praticado','Preço habitual','Variação da margem (%)','Receita sinalizada'", "'Preço praticado','Preço habitual','Variação da margem (%)','Variação da margem (p.p.)','Receita sinalizada'")
    t("<small class=\"radar-area\">${E(x.area)}</small>`,R(avgPrice(x.a),2),R(avgPrice(x.b),2),x.a.p>0&&x.b.p!=null?p((x.b.p-x.a.p)/x.a.p):'—',",
      "<small class=\"radar-area\">${E(x.area+sufixoTipo(x.k))}</small>`,R(avgPrice(x.a),2),R(avgPrice(x.b),2),x.a.p>0&&x.b.p!=null?p((x.b.p-x.a.p)/x.a.p):'—',x.a.p!=null&&x.b.p!=null?pp(x.b.p-x.a.p):'—',")
    t("n(x.count),flaggedDetails(x.f)]))+fold('Como são identificadas as notas'", "n(x.count),flaggedDetails(x.f)]),{busca:'Buscar produto, touro, código ou nota'})+fold('Como são identificadas as notas'")
    t('.sort((a,b)=>b.gap-a.gap).slice(0,20);', '.sort((a,b)=>b.gap-a.gap);')
    t('confirme a disponibilidade comercial antes de negociar.</p>`+table(',
      "confirme a disponibilidade comercial antes de negociar.</p>${regra('preço-alvo = custo ÷ (1 − frete − comissão − imposto − margem-alvo). Ganho = (preço-alvo − preço recente) × (1 − frete − comissão − imposto) × doses.','Preço recente abaixo do preço-alvo. Margem-alvo: '+($('ar').value?pct1(params().target):[...new Set(['Leite Europeu','Leite Tropical'].map(a=>pct1(params(a).target)))].join(' ou '))+'.','10 registros em pelo menos 3 dias, com última venda há no máximo 90 dias.')}${DOIS_CODIGOS}`+table(")
    t("<small class=\"radar-area\">${E(x.area)} · ${E(dateLabel(x.r.start))}", "<small class=\"radar-area\">${E(x.area+sufixoTipo(x.k))} · ${E(dateLabel(x.r.start))}")
    t("p(x.targetMargin),R(x.gap)]))+fold('Premissas do cálculo'", "p(x.targetMargin),R(x.gap)]),{busca:'Buscar touro ou código'})+fold('Premissas do cálculo'")

    # produtos: variação também em p.p.
    t("'Sem extremos','Variação da margem (%)','Margem R$ cenário'", "'Sem extremos','Variação da margem (%)','Variação da margem (p.p.)','Margem R$ cenário'")
    t("a.p>0&&b.p!=null?p((b.p-a.p)/a.p):'—',R(z.m)", "a.p>0&&b.p!=null?p((b.p-a.p)/a.p):'—',a.p!=null&&b.p!=null?pp(b.p-a.p):'—',R(z.m)")

    # touros com dois códigos
    t("códigos no filtro. Lista atual", "códigos no filtro. O mesmo touro pode ter dois códigos: 011 = convencional e 511 = sexado, com preço e custo próprios. Lista atual")
    t("rr.map(x=>[E(x.name+' · '+x.k),E(x.type),", "rr.map(x=>[E(x.name+' · '+x.k)+`<small class=\"radar-area\">${E(tipoSemen(x.k))}</small>`,E(x.type),")
    t("label:(B[k]?.[0]||z[0][4]||k)+' · '+k,d:z", "label:(B[k]?.[0]||z[0][4]||k)+' · '+k+sufixoTipo(k),d:z")
    t("${E(a.name+' · '+a.k)}</option>`).join('')}</select></div><div class=\"field wide\"><label>Faixa comercial", "${E(a.name+' · '+a.k+(a.name.includes('Sêmen')?'':sufixoTipo(a.k)))}</option>`).join('')}</select></div><div class=\"field wide\"><label>Faixa comercial")
    t("${E(n+' · '+k)}</option>", "${E(n+' · '+k+sufixoTipo(k))}</option>")

    # por estado: Brasil e exterior em quadros separados
    t("function regional(rows){return panel('Tributação, comissão e margem por Estado',`<p class=\"muted\">Escolha um produto antes de comparar estados. Mix, canal e operações especiais podem influenciar resultados.</p>`+table(",
      "function regional(rows){let br=rows.filter(r=>states.has(r[2])),ex=rows.filter(r=>!states.has(r[2]));return (br.length||!ex.length?quadroUF('Tributação, comissão e margem por Estado',br,'Estado','Escolha um produto antes de comparar estados. Mix, canal e operações especiais podem influenciar resultados.'):'')+(ex.length?quadroUF('Mercados externos',ex,'Mercado','Vendas ao exterior são operações FX (alerta técnico): só o cenário Integral mostra todas. Nos outros cenários sobram devoluções, e o resultado não representa a exportação.'):'')}\nfunction quadroUF(tt,rows,col,txt){return panel(tt,`<p class=\"muted\">${txt}</p>`+table(")
    t("table(['Estado','Registros','Receita','Custo %'", "table([col,'Registros','Receita','Custo %'")
    t("if(h[0]==='Estado')keep", "if(h[0]==='Estado'||h[0]==='Mercado')keep")
    t("|uf|", "|uf|mercado|")

    # auditoria
    t("`<p class=\"muted\">${n(flags.length)} registros sinalizados; ordenados por valor absoluto, com paginação.</p>`+table(",
      "`<div class=\"detail-grid\"><div><small>Alerta técnico · fora do Gerencial e da Sensibilidade</small><b>${n(flags.filter(r=>r[13]&1).length)}</b></div><div><small>Extremo estatístico · fora só da Sensibilidade</small><b>${n(flags.filter(r=>r[13]===2).length)}</b></div><div><small>Só observação · continua em todos os cenários</small><b>${n(flags.filter(r=>!r[13]).length)}</b></div><div><small>Total na lista</small><b>${n(flags.length)}</b></div></div><p class=\"muted\">A Sensibilidade exclui ${n(flags.filter(r=>r[13]).length)} registros. ${flags.some(r=>!r[13])?'A diferença para os '+n(flags.length)+' da lista são '+n(flags.filter(r=>!r[13]).length)+' notas só com observação ('+E([...new Set(flags.filter(r=>!r[13]).map(r=>r[16].split(' | ').pop()))].join('; '))+'), que não saem de nenhum cenário.':''} Ordenados por valor absoluto.</p>`+table(")
    t("'Operação','Receita','Custo','Motivo','Fonte'],priority", "'Operação','Receita','Custo','Motivo','Fonte','Situação'],priority")
    t("E(r[16]||'Alerta técnico'),E(r[15])]))", "E(r[16]||'Alerta técnico'),E(r[15]),r[13]&1?'Alerta técnico':r[13]?'Extremo estatístico':'Só observação']),{busca:'Buscar produto, código, nota ou motivo'})")

    # evolução de preços: mês parcial nos gráficos e nas tabelas
    t("rowsMonthly=months.filter(m=>m.r.n||m.v.n).map(m=>[E(monthLabel(m.key)),", "rowsMonthly=months.filter(m=>m.r.n||m.v.n).map(m=>[mesRotulo(m.key),")
    t("months.filter(m=>m.v.v>0&&m.v.q>0).map(m=>[E(monthLabel(m.key)),", "months.filter(m=>m.v.v>0&&m.v.q>0).map(m=>[mesRotulo(m.key),")
    t("let path=(key,color)=>{let d='',prev=false;for(let i=0;i<months.length;i++){let v=months[i][key];if(v==null||!Number.isFinite(v)){prev=false;continue}d+=(prev?' L':' M')+xx(i).toFixed(2)+','+yy(v).toFixed(2);prev=true}return `<path d=\"${d}\"",
      "let path=(key,color)=>{let d='',prev=false,tr='',ant='';for(let i=0;i<months.length;i++){let v=months[i][key];if(v==null||!Number.isFinite(v)){prev=false;continue}let pt=xx(i).toFixed(2)+','+yy(v).toFixed(2);if(months[i].key===MES_PARCIAL){if(prev)tr=' M'+ant+' L'+pt;prev=false;continue}d+=(prev?' L':' M')+pt;ant=pt;prev=true}return `<path d=\"${tr}\" stroke=\"${color}\" stroke-width=\"2.5\" stroke-dasharray=\"5 4\" fill=\"none\"/><path d=\"${d}\"")
    t("r=\"4\" fill=\"${color}\"><title>${E(m.key)}", "r=\"4\" fill=\"${m.key===MES_PARCIAL?'#fff':color}\" stroke=\"${color}\" stroke-width=\"2\"><title>${E(m.key)}${m.key===MES_PARCIAL?' (parcial até '+DIA_PARCIAL+')':''}")
    t("path=(k,c)=>{let d='',prev=false;data.forEach((m,i)=>{if(!m){prev=false;return}d+=(prev?' L':' M')+xx(i).toFixed(2)+','+yy(m[k]).toFixed(2);prev=true});return `<path d=\"${d}\"",
      "path=(k,c)=>{let d='',prev=false,tr='',ant='';data.forEach((m,i)=>{if(!m){prev=false;return}let pt=xx(i).toFixed(2)+','+yy(m[k]).toFixed(2);if(m.key===MES_PARCIAL){if(prev)tr=' M'+ant+' L'+pt;prev=false;return}d+=(prev?' L':' M')+pt;ant=pt;prev=true});return `<path d=\"${tr}\" stroke=\"${c}\" stroke-width=\"2.5\" stroke-dasharray=\"5 4\" fill=\"none\"/><path d=\"${d}\"")
    t("r=\"3.5\" fill=\"${c}\"><title>${E(m.key)}", "r=\"3.5\" fill=\"${m.key===MES_PARCIAL?'#fff':c}\" stroke=\"${c}\" stroke-width=\"2\"><title>${E(m.key)}${m.key===MES_PARCIAL?' (parcial até '+DIA_PARCIAL+')':''}")
    t("${E(m.key.slice(5)+'/'+m.key.slice(2,4))}</text>", "${E(m.key.slice(5)+'/'+m.key.slice(2,4)+(m.key===MES_PARCIAL?'*':''))}</text>", 2)
    for ini in ('Meses sem preço calculável ficam em branco.', 'Preço e custo ponderados pelas quantidades das mesmas vendas elegíveis.'):
        t(ini, "${months.some(m=>m.key===MES_PARCIAL)?'* Mês parcial, com notas até '+DIA_PARCIAL+' (ponto vazio). ':''}" + ini)

    # tela principal: data e hora de Brasília
    t("${E(desc[tabs.indexOf(active)])}</p></div>", "${E(desc[tabs.indexOf(active)])}</p><p class=\"atualizado\">${E(atualizadoTexto())}</p></div>")
    t("${v10SyncAt?' · '+E(v10SyncAt):''}", "${v10SyncAt?' · lida em '+E(brt(v10SyncAt))+' (horário de Brasília)':''}")
    t("updated:new Date().toLocaleString('pt-BR')}", "updated:new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}")

    # ligações ("Ver todos em Oportunidades" cai no radar já aberto)
    t("if(h.textContent==='Onde agir · queda recente de margem')d.open=true;", "if(h.textContent==='Onde agir · queda recente de margem'||h.textContent==='Radar · deterioração de margem')d.open=true;")
    t("tableStore=[];const base=filtered(),", "tableStore=[];mesOpcoes();const base=filtered(),")
    t("$('out').innerHTML=active===tabs[0]?", "$('out').innerHTML=avisoExterior()+(active===tabs[0]?")
    t("active===tabs[11]?campaignView(base):audit(base);v10CompactFolds();bindParams();bindCampaign(base);bindV9();",
      "active===tabs[11]?campaignView(base):audit(base));selos();v10CompactFolds();arrumarBarras();bindParams();bindCampaign(base);bindV9();$('out').oninput=e=>{if(e.target.dataset.buscaTab!==undefined)buscarTabela(+e.target.dataset.buscaTab,e.target.value)};")
    t("if(b.dataset.open){active=b.dataset.open;render();return}", "if(b.dataset.mes){$('mo').value=b.dataset.mes;$('mo').onchange();return}if(b.dataset.open){active=b.dataset.open;render();scrollTo(0,0);return}")
    t("$('cp-result').innerHTML=campaignResult(st)}", "$('cp-result').innerHTML=campaignResult(st);selos()}")
    t("$('v9termresult').innerHTML=termsResult(st)}", "$('v9termresult').innerHTML=termsResult(st);selos()}", 2)
    return html
