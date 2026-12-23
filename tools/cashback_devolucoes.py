"""Devolução tardia no cashback (Fael, 23/12/2026): devolução feita DEPOIS da janela (mar–jul) de uma compra DA janela
sai do cash. Vale para Cashback, CRIA e Integra (a ficha 360° lê a mesma função via tools/c360/extrair.js).

A base não traz o número da nota de origem, então cada devolução é ligada a uma compra anterior do mesmo cliente e do
mesmo código: primeiro a de mesma quantidade e valor, depois a de mesmo preço unitário, depois a mais recente.
Devolução sem compra correspondente na base não muda o cash. Idempotente: rodar em todo HTML-fonte novo, junto com
mesmo_periodo.py e periodo_padrao.py.
Uso: python3 cashback_devolucoes.py <entrada.html> <saida.html>"""
import sys
src, dst = sys.argv[1:3]
t = open(src, encoding='utf8').read()
if 'function cashDevLinks(' in t:
    open(dst, 'w', encoding='utf8').write(t); print('já tinha'); sys.exit()

FN = r"""/* Devolução ligada à compra de origem: mesmo cliente e código; prefere mesma quantidade e valor, depois mesmo preço, depois a mais recente.
   L = [{k,cod,q,v,d:'AAAA-MM-DD',ref}] -> [{ref (devolução), de (mês da compra), em (mês da devolução), v}] com mês = ano*12+mês(0–11) */
function cashDevLinks(L){
  const ym=d=>(+d.slice(0,4))*12+(+d.slice(5,7))-1,G=new Map(),out=[];
  for(const r of L){if(!r.d||!r.v)continue;const id=r.k+'|'+r.cod;let g=G.get(id);if(!g)G.set(id,g={c:[],d:[]});
    if(r.v>0)g.c.push({d:r.d,q:r.q,v:r.v});else g.d.push(r);}
  for(const g of G.values()){if(!g.d.length||!g.c.length)continue;
    g.d.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
    for(const n of g.d){const q=-n.q,v=-n.v;let rem=v;
      const nota=p=>Math.abs(p.q-q)<.01&&Math.abs(p.v-v)<1?0:(q>0&&Math.abs(p.v/p.q-v/q)<=.02*v/q?1:2);
      const cand=g.c.filter(p=>p.d<=n.d&&p.q>0&&p.v>0).map(p=>({p,s:nota(p)})).sort((a,b)=>a.s-b.s||(a.p.d<b.p.d?1:a.p.d>b.p.d?-1:0));
      for(const {p} of cand){if(rem<.5)break;const x=Math.min(rem,p.v);out.push({ref:n.ref,de:ym(p.d),em:ym(n.d),v:x});p.q-=p.q*x/p.v;p.v-=x;rem-=x;}}}
  return out;
}
let cashDevCache={all:null,links:null};
function cashDevTardia(all,Y,mi,mf){
  if(cashDevCache.all!==all)cashDevCache={all,links:cashDevLinks(all.map(r=>({k:(r.clientRef&&r.clientRef.cliente)||r.cliente,cod:r.codigo,q:r.un,v:r.valor,d:r.date||'',ref:r})))};
  const a=Y*12+mi,b=Y*12+mf,m=new Map();
  for(const l of cashDevCache.links)if(l.de>=a&&l.de<=b&&l.em>b)m.set(l.ref,(m.get(l.ref)||0)+l.v);
  return m;
}
"""
def troca(a, b, n=1):
    global t
    assert t.count(a) == n, (t.count(a), a[:80]); t = t.replace(a, b)

troca('function cashCompute(){', FN + 'function cashCompute(){')
troca('const C={},catalog=cashCatalogForYear(Y,P);', 'const C={},catalog=cashCatalogForYear(Y,P),devT=cashDevTardia(all,Y,mi,mf);')
TARD = "\n    const dt=incl?devT.get(r):0;if(dt){c.bY-=dt;c.devT=(c.devT||0)+dt;%s}\n    if(y===Y){\n      if(inW(m)&&incl)"
corte = "if(String(gE).startsWith('CORTE')||gE==='EMBRIAO CORTE')c.bYCorte=(c.bYCorte||0)-dt;" if 'c.bYCorte=' in t else ''
troca('\n    if(y===Y){\n      if(inW(m)&&incl)', TARD % corte)
NOTA = "${c.devT>0?`<br>já sem ${fmtBRL(c.devT)} devolvidos depois de ${cashMesLbl(D.mf)}`:''}"
troca('de ${fmtBRL(c.bY)} (${D.wl})', 'de ${fmtBRL(c.bY)} (${D.wl})' + NOTA)
troca('exceto os marcados como “não geram cash”.', 'exceto os marcados como “não geram cash”. Devolução feita depois do período de uma compra do período também sai do cash: ela é ligada à compra anterior do mesmo cliente e produto (mesma quantidade e valor, depois mesmo preço, depois a mais recente).')
a = 'exceto CowWatch (assinatura e equipamentos) e VAS. Resgate de'
if a in t:
    troca(a, 'exceto CowWatch (assinatura e equipamentos) e VAS, já sem as devoluções dessas compras, mesmo as feitas depois de julho. Resgate de')
open(dst, 'w', encoding='utf8').write(t); print('ok', dst)
