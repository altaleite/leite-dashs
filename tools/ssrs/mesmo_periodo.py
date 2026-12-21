"""Comparativo no mesmo período (dia a dia) quando o último mês da base está parcial.
Ex.: base até 20/12/2026 -> dez/2025 entra nos comparativos só de 01 a 20/12.
Vale para CRIA, Integra e Cashback (mesmo motor). Idempotente.
Uso: python3 mesmo_periodo.py <entrada.html> <saida.html>"""
import sys
src, dst = sys.argv[1:3]
t = open(src, encoding='utf8').read()
if 'function mpOk(' in t:
    open(dst, 'w', encoding='utf8').write(t); print('já tinha'); sys.exit()
HELP = ("var MP_CORTE=null;"
 "function mpCalc(){const u=(state.salesAllRaw||state.salesRaw||[]).reduce((a,r)=>r.date&&r.date>a?r.date:a,'');"
 "if(!u){MP_CORTE=null;return;}const y=+u.slice(0,4),m=+u.slice(5,7)-1,d=+u.slice(8,10);"
 "MP_CORTE={y,m,d,parcial:d<new Date(y,m+1,0).getDate()};}"
 "/* ano anterior no mês parcial: só até o mesmo dia da última venda (21/12/2026) */"
 "function mpOk(r){const C=MP_CORTE;if(!C||!C.parcial||r.ano!==C.y-1||r.mes!==C.m)return true;"
 "const d=r.date?+String(r.date).slice(8,10):0;return !d||d<=C.d;}"
 "function mpAtivo(){const C=MP_CORTE;if(!C||!C.parcial||state.refYear!==C.y)return false;"
 "const mf=state.mesFim==null?11:state.mesFim;return state.mesIni<=C.m&&mf>=C.m;}"
 "function mpMes(){return MESES[MP_CORTE.m].charAt(0)+MESES[MP_CORTE.m].slice(1).toLowerCase();}"
 "function mpNota(){return mpAtivo()?' · '+mpMes().toLowerCase()+' de '+(MP_CORTE.y-1)+' e '+MP_CORTE.y+' só até o dia '+MP_CORTE.d:'';}"
 "function mpLeg(y){const C=MP_CORTE;return C&&C.parcial&&y===C.y-1?' ('+mpMes().toLowerCase()+' até dia '+C.d+')':'';}\n")
reps = [
 ('function acceptBISales(rows){', HELP + 'function acceptBISales(rows){'),
 ('const inPrev=r=>r.ano===state.refYear-1&&inMes(r);', 'const inPrev=r=>r.ano===state.refYear-1&&inMes(r)&&mpOk(r);'),
 ('F.filter(r=>r.ano===year).forEach(r=>{fa[r.mes]+=r.valor', 'F.filter(r=>r.ano===year&&(year===ry||mpOk(r))).forEach(r=>{fa[r.mes]+=r.valor'),
 ("{type:'line',label:String(py),data:pyM.fa", "{type:'line',label:String(py)+mpLeg(py),data:pyM.fa"),
 ('else if(s.ano===Y-1)m.prev+=s.valor;', 'else if(s.ano===Y-1&&mpOk(s))m.prev+=s.valor;'),
 ("function paPeriod(){return paInfo.Y!=null&&paInfo.maxM>=0?`jan–${MESES[paInfo.maxM].toLowerCase()}/${paInfo.Y}`:'';}",
  "function paPeriod(){if(paInfo.Y==null||paInfo.maxM<0)return '';const C=MP_CORTE;"
  "if(C&&C.parcial&&C.y===paInfo.Y&&C.m===paInfo.maxM)return `01/jan a ${String(C.d).padStart(2,'0')}/${MESES[C.m].toLowerCase()}/${paInfo.Y} (${paInfo.Y-1} no mesmo período)`;"
  "return `jan–${MESES[paInfo.maxM].toLowerCase()}/${paInfo.Y}`;}"),
 ("function periodLabel(){const a=state.mesIni,b=(state.mesFim==null?11:state.mesFim);const mm=(a===0&&b===11)?'ano todo':MESES[a]+'–'+MESES[b];return state.refYear+' · '+mm;}",
  "function periodLabel(){const a=state.mesIni,b=(state.mesFim==null?11:state.mesFim);const mm=(a===0&&b===11)?'ano todo':MESES[a]+'–'+MESES[b];return state.refYear+' · '+mm+mpNota();}"),
 ("'base até '+lastSaleLabel()+' (Power BI até 30/11/2026 + distritais em dezembro)';",
  "'base até '+lastSaleLabel()+' (Power BI até 30/11/2026 + distritais em dezembro'+(MP_CORTE&&MP_CORTE.parcial?'; comparativos com '+(MP_CORTE.y-1)+' no mesmo período, até o dia '+MP_CORTE.d+'/'+String(MP_CORTE.m+1).padStart(2,'0'):'')+')';"),
 ("document.getElementById('prodHint').textContent=`comparação no mesmo período (${mesRange})`;",
  "document.getElementById('prodHint').textContent=`comparação no mesmo período (${mesRange}${mpNota()})`;"),
]
for a, b in reps:
    n = t.count(a); assert n == 1, (n, a[:80])
    t = t.replace(a, b)
# recalcula o corte sempre que a base muda
a = 'refreshGeoFromBI();}'
i = t.index('function acceptBISales(rows){'); j = t.index(a, i)
t = t[:j] + 'refreshGeoFromBI();mpCalc();}' + t[j+len(a):]
open(dst, 'w', encoding='utf8').write(t); print('ok', dst.split('/')[-1])
