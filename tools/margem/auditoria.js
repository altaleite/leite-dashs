// Auditoria de 31/12/2026 (Fael): período e base em cada quadro, mês parcial, p.p., busca, radares com regra, Brasil x exterior.
// Entra no fim do script do dash (tools/margem/auditoria.py). Não muda nenhuma fórmula nem registro.
const MES3='jan fev mar abr mai jun jul ago set out nov dez'.split(' ');
const ASOF=M.meta.asof;
// Último mês da base é parcial enquanto a última nota for de antes do último dia do mês.
const MES_PARCIAL=(()=>{let [y,m,d]=ASOF.split('-').map(Number);return d<new Date(Date.UTC(y,m,0)).getUTCDate()?ASOF.slice(0,7):''})();
const DIA_PARCIAL=ASOF.slice(8)+'/'+ASOF.slice(5,7);
const PID_DO_CODIGO=new Map(D.map(r=>[r[3],r[0]]));
function pp(x,sinal=false){return x==null||!Number.isFinite(x)?'—':(sinal&&z0(100*x,2)>0?'+':'')+z0(100*x,2).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+' p.p.'}
function mais(x,f){return (x>0&&!/^[^1-9]*$/.test(f(x))?'+':'')+f(x)}
function tipoSemen(k){let i=PID_DO_CODIGO.get(k);return i==67||i==69?'convencional':i==68||i==70?'sexado':''}
function sufixoTipo(k){let t=tipoSemen(k);return t?' · '+t:''}
const DOIS_CODIGOS='<p class="muted"><b>Mesmo touro, dois códigos:</b> o convencional começa com 011 e o sexado com 511 (ex.: PLAYBONUS 011HO15981 e 511HO15981). Preço e custo são diferentes, por isso cada um tem a sua linha. O tipo aparece embaixo do nome.</p>';
function regra(f,l,v){return `<div class="regra"><div><b>Fórmula</b>${f}</div><div><b>Limiar</b>${l}</div><div><b>Volume mínimo</b>${v}</div></div>`}
function brt(iso){let d=new Date(iso);return isNaN(d)?String(iso):d.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).replace(',','')}
function mesCurto(k,ano=true){return (k===MES_PARCIAL?ASOF.slice(8)+'/':'')+MES3[+k.slice(5,7)-1]+(ano?'/'+k.slice(0,4):'')}
function mesRotulo(k){return E(monthLabel(k))+(k===MES_PARCIAL?` <span class="tag parcial">parcial até ${DIA_PARCIAL}</span>`:'')}
function temParcial(){return !!MES_PARCIAL&&(!$('yr').value||$('yr').value===MES_PARCIAL.slice(0,4))&&+$('mo').value>=+MES_PARCIAL.slice(5,7)}
function mesOpcoes(){let y=$('yr').value,old=$('mo').value||'12';opts($('mo'),monthNames.map((m,i)=>{let k=(y||latestYear)+'-'+String(i+1).padStart(2,'0');return [String(i+1),m+(k===MES_PARCIAL?' até '+DIA_PARCIAL+(y?'':'/'+latestYear.slice(2)):k>ASOF.slice(0,7)?' · sem notas'+(y?'':' em '+latestYear):'')]}),null);$('mo').value=old}
function periodoTexto(){let y=$('yr').value,m=+$('mo').value,anos=fiscalYears.slice().reverse(),fim=(y||latestYear)+'-'+String(m).padStart(2,'0');if(fim>ASOF.slice(0,7))fim=ASOF.slice(0,7);
 if(y)return (fim.slice(5)==='01'?'':'jan a ')+mesCurto(fim);
 if(m===12)return 'jan/'+anos[0]+' a '+mesCurto(fim);
 return (m===1?'jan':'jan a '+MES3[m-1])+' de '+anos.join(' e ')+(fim===MES_PARCIAL?' ('+latestYear+' até '+DIA_PARCIAL+')':'')}
function cenarioTexto(){return {0:'Integral',1:'Gerencial',3:'Sensibilidade'}[$('sc').value]}
const pct1=x=>Number(x).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
function freteTexto(){return 'frete '+pct1(F()*100)}
function seloDe(t){let per=periodoTexto(),w=trendWindows(),jan=mesCurto(w.old[0],false)+' a '+mesCurto(w.old[1])+' × '+mesCurto(w.now[0],false)+' a '+mesCurto(w.now[1]),fr=freteTexto(),ar=$('ar').value;
 if(/^(Rastreabilidade|Fontes|Premissas de|Referências manuais|Plano de ação|Escolha o que|1 · Configure)/.test(t))return '';
 if(/^5 · Faixas/.test(t))return 'Lista oficial de '+dateLabel(v10ListDate())+' · frete '+pct1(params(ar).freight);
 if(/queda recente de margem|deterioração de margem/.test(t))return jan+' · vendas sem alertas técnicos · '+fr;
 if(/^Por que mudou/.test(t))return jan+' · '+cenarioTexto()+' · '+fr;
 if(/^Radar · operações/.test(t))return per+' · vendas sem alertas técnicos · '+fr;
 if(/potencial de recuperação|^[234] · |^Sugestões|^Simulador|impacto do prazo/.test(t))return '90 dias até a última venda de cada código, em '+per+' · sem alertas e extremos · '+(ar?'frete '+pct1(params(ar).freight):'frete da área');
 if(/^Efeito das exclusões/.test(t))return per+' · cenário em cada linha · '+fr;
 if(/^Auditoria das notas/.test(t))return per+' · todos os registros do filtro';
 if(/^Cobertura da identificação/.test(t))return per+' · vendas positivas, antes das exclusões';
 if(/^(Evolução de custo|Preço praticado por volume|Operações que alteram)/.test(t))return per+' · vendas sem alertas técnicos · '+fr;
 if(/^Comparativo da cobertura/.test(t)){let c=yearComparison();return 'jan a '+(c.cut.slice(3)+'/'+MES3[+c.cut.slice(0,2)-1])+' de '+c.years.slice().reverse().join(' e ')+' · '+cenarioTexto()+' · '+fr}
 return per+' · '+cenarioTexto()+' · '+fr}
// Um selo por quadro, por cartão e no rodapé de cada tabela. Pode rodar de novo (só preenche o que falta).
function selos(){let out=$('out'),titulo=el=>el.closest('.panel')?.querySelector(':scope > h2')?.textContent||'';
 out.querySelectorAll('.panel').forEach(q=>{let h=q.querySelector(':scope > h2');if(!h||q.querySelector(':scope > .selo'))return;let s=seloDe(h.textContent);if(s)h.insertAdjacentHTML('afterend',`<div class="selo">${E(s)}</div>`)});
 out.querySelectorAll('.kpi,.executive-area').forEach(c=>{if(c.querySelector(':scope > .selo'))return;let r=c.querySelector('small')?.textContent||'',s=seloDe(titulo(c));if(!titulo(c)&&active===tabs[7]){if(/90d/.test(r))s='90 dias até a última venda, em '+periodoTexto()+' · sem extremos';else if(/habitual|sinalizad/i.test(r))s=periodoTexto()+' · vendas sem alertas técnicos · '+freteTexto()}if(s)c.insertAdjacentHTML('beforeend',`<div class="selo">${E(s)}</div>`)});
 out.querySelectorAll('.scroll[id^="table-"]').forEach(b=>{let t=tableStore[+b.id.slice(6)];if(t&&t.selo==null){t.selo=seloDe(titulo(b));let m=b.querySelector('.mostra');if(m&&t.selo)m.textContent+=' · '+t.selo}})}
function semAcento(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
function buscarTabela(id,q){let t=tableStore[id];t.txt=t.txt||t.all.map(r=>semAcento(r.map(displayValue).join(' ')));let z=semAcento(q.trim());t.q=q.trim();t.rs=z?t.all.filter((_,i)=>t.txt[i].includes(z)):t.all.slice();t.page=0;if(t.col>=0)sortTable(id,t.col,t.dir);else $('table-'+id).innerHTML=tablePage(id)}
function avisoParcial(rows){if(!temParcial())return '';let y=MES_PARCIAL.slice(0,4),m=+MES_PARCIAL.slice(5,7),f=sum(rows.filter(r=>r[1].slice(0,7)!==MES_PARCIAL)),nome=monthNames[m-1];
 return `<div class="aviso-parcial"><b>${nome}/${y} está parcial: notas até ${DIA_PARCIAL}.</b> Os totais abaixo incluem esse mês.${AVISO_COMISSAO?' '+E(AVISO_COMISSAO):''}${m>1&&f.n?`<div class="so-fechados">Só meses fechados: faturamento <b>${R(f.v)}</b> · margem <b>${p(f.p)}</b> · contribuição <b>${R(f.m)}</b> <button type="button" class="smallbtn" data-mes="${m-1}">Ver só meses fechados</button></div>`:''}</div>`}
function avisoExterior(){let u=$('uf').value,ext=u==='__EXT__'||u==='__SEM_ESTADO__'||(u&&u[0]!=='_'&&!states.has(u));return ext&&$('sc').value!=='0'?'<div class="aviso-parcial"><b>Exportações ficam fora deste cenário.</b> As vendas ao exterior são operações FX, marcadas como alerta técnico. Para vê-las, escolha o cenário Integral em Parâmetros avançados.</div>':''}
function atualizadoTexto(){return 'Notas fiscais até '+dateLabel(ASOF)+(M.meta.base_em?' · base atualizada em '+brt(M.meta.base_em):'')+' · lista de preços '+(v10SyncAt?'lida em '+brt(v10SyncAt):'de '+dateLabel(v10ListDate()))+' (horário de Brasília)'}
function graficoMensal(months){if(months.length<2)return '';let W=760,L=92,Rt=14,bw=(W-L-Rt)/months.length,x=i=>L+bw*(i+.5),pula=Math.ceil(months.length/12),
 eixo=H=>months.map(([k],i)=>i%pula===0||k===MES_PARCIAL?`<text x="${x(i)}" y="${H-10}" text-anchor="middle">${MES3[+k.slice(5)-1]}${$('yr').value?'':'/'+k.slice(2,4)}${k===MES_PARCIAL?'*':''}</text>`:'').join(''),
 grade=(vs,y,f)=>vs.map(v=>`<line x1="${L}" x2="${W-Rt}" y1="${y(v)}" y2="${y(v)}" stroke="#dbe4ed"/><text x="${L-7}" y="${y(v)+4}" text-anchor="end">${f(v)}</text>`).join('');
 let hv=Math.max(...months.map(m=>m[1].v),1),passo=10**Math.floor(Math.log10(hv)),st=[1,2,5,10].map(z=>z*passo/2).find(z=>hv/z<=5)||passo*5,topo=Math.ceil(hv/st)*st,H=210,y1=v=>14+(H-48)*(1-Math.max(0,v)/topo),mi=v=>'R$ '+(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' mi';
 let ticks=[];for(let v=0;v<=topo+1e-6;v+=st)ticks.push(v);
 let dica=([k,z])=>`<title>${E(monthLabel(k,true))}${k===MES_PARCIAL?' (parcial até '+DIA_PARCIAL+')':''}: receita ${R(z.v)} · contribuição ${R(z.m)} · margem ${p(z.p)}</title>`;
 let barras=months.map((m,i)=>{let w=Math.min(34,bw-4),h=y1(0)-y1(m[1].v),pa=m[0]===MES_PARCIAL,r=Math.min(4,h);return `<g><rect x="${x(i)-bw/2}" y="10" width="${bw}" height="${H-40}" fill="transparent"/>${h>0?`<path d="M${x(i)-w/2},${y1(0)}v${-(h-r)}q0,${-r} ${r},${-r}h${w-2*r}q${r},0 ${r},${r}v${h-r}z" fill="${pa?'#d6e6f2':'#176ca5'}" ${pa?'stroke="#176ca5" stroke-dasharray="4 3"':''}/>`:''}${dica(m)}</g>`}).join('');
 let ms=months.map(m=>m[1].p).filter(v=>v!=null),lo=Math.min(0,Math.floor(Math.min(...ms)*10)/10),hi=Math.max(.1,Math.ceil(Math.max(...ms)*10)/10),H2=180,y2=v=>14+(H2-48)*(1-(v-lo)/(hi-lo)),tk=[lo,(lo+hi)/2,hi],cheia='',trac='',ant=null;
 months.forEach((m,i)=>{let v=m[1].p;if(v==null){ant=null;return}let pt=x(i).toFixed(1)+','+y2(v).toFixed(1);if(m[0]===MES_PARCIAL){if(ant)trac='M'+ant+' L'+pt}else cheia+=(ant?' L':' M')+pt;ant=pt});
 let pontos=months.map((m,i)=>m[1].p==null?'':`<g><rect x="${x(i)-bw/2}" y="10" width="${bw}" height="${H2-40}" fill="transparent"/><circle cx="${x(i)}" cy="${y2(m[1].p)}" r="4" fill="${m[0]===MES_PARCIAL?'#fff':'#176ca5'}" stroke="#176ca5" stroke-width="2"/>${dica(m)}</g>`).join('');
 return `<div class="evo2"><div><h3>Receita por mês</h3><svg class="trendchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Receita por mês">${grade(ticks,y1,mi)}${barras}${eixo(H)}</svg></div><div><h3>Margem por mês</h3><svg class="trendchart" viewBox="0 0 ${W} ${H2}" role="img" aria-label="Margem de contribuição por mês">${grade(tk,y2,v=>pct1(v*100))}<path d="${cheia}" stroke="#176ca5" stroke-width="2" fill="none"/><path d="${trac}" stroke="#176ca5" stroke-width="2" stroke-dasharray="5 4" fill="none"/>${pontos}${eixo(H2)}</svg></div></div>`+(months.some(m=>m[0]===MES_PARCIAL)?`<p class="chartcaption">* ${monthNames[+MES_PARCIAL.slice(5)-1]} parcial, com notas até ${DIA_PARCIAL}: barra clara tracejada e ponto vazio. Não compare com os meses fechados.</p>`:'')}
function variacaoAnual(c){if(c.length<2)return '';let [[a,x],[b,y]]=c.slice(-2),rel=(u,v)=>u>0?v/u-1:null,t=' · '+b+' x '+a,pc=v=>v==null?'—':mais(v,p);
 return `<div class="cards">${kpi('Receita'+t,pc(rel(x.v,y.v)),mais(y.v-x.v,R))}${kpi('Contribuição'+t,pc(rel(x.m,y.m)),mais(y.m-x.m,R))}${kpi('Margem'+t,x.p!=null&&y.p!=null?pp(y.p-x.p,true):'—','de '+p(x.p)+' para '+p(y.p))}${kpi('Registros'+t,pc(rel(x.n,y.n)),mais(y.n-x.n,n))}</div>`}
// Com muitas abas (telas de área) as duas barras não cabem numa linha: as áreas ficam em cima e só as abas e os filtros acompanham a rolagem.
function arrumarBarras(){let b=document.body,nav=$('nav');b.classList.remove('abas2');if(innerWidth<=1000)return;let itens=[...nav.children],topo=itens[0]?.getBoundingClientRect().top;if(itens.some(e=>e.tagName==='BUTTON'&&e.getBoundingClientRect().top-topo>8))b.classList.add('abas2')}
addEventListener('resize',arrumarBarras);
