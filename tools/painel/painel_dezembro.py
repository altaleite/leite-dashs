"""Painel Executivo: realizado do mês em andamento, ao lado do forecast (pedido do Fael, 27/12/2026).
Uso: python3 -I painel_dezembro.py <base.pkl> <painel.html> <saida.html> [AAAA-MM]

Mostra em "Visão geral" e em "Fechamento 2026" quanto o mês já vendeu por linha, com a data do último lançamento, e o
total geral da base (com corte e os outros produtos). Não troca o forecast nem o acumulado de meses fechados: isso só
muda quando o mês fechar. A linha de cada produto é a do próprio Painel (painel_dezembro.js). Idempotente."""
import sys, json, re, os, subprocess, tempfile
import pandas as pd
base, src, dst = sys.argv[1:4]; mes = sys.argv[4] if len(sys.argv) > 4 else '2026-12'
INI, FIM = '<!--MES-ANDAMENTO-->', '<!--/MES-ANDAMENTO-->'
b = pd.read_pickle(base); b = b[pd.to_datetime(b.DATA).dt.strftime('%Y-%m') == mes]
assert len(b), 'nenhuma venda em ' + mes
c = ['DISTRITAL', 'REGIONAL', 'ESTADO', 'CLIENTE', 'MUNICIPIO', 'RACA', 'SUBRACA', 'PRODUTO', 'PASTA', 'GLCLASS', 'DATA', 'PRECO', 'QUANTIDADE']
x = b[c].copy(); x['DATA'] = pd.to_datetime(x.DATA).dt.strftime('%Y-%m-%d'); x = x.astype(object).where(x.notna(), '')
with tempfile.TemporaryDirectory() as tmp:
    f = os.path.join(tmp, 'l.json'); json.dump([c] + x.values.tolist(), open(f, 'w'))
    r = json.loads(subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'painel_dezembro.js'), src, f, mes], check=True, capture_output=True, text=True).stdout)
# total geral = o mesmo dos dashs CRIA/Integra: tudo, menos o que a Genex compra que não é sêmen
sem_genex = b[~(b.CLIENTE.str.upper().str.contains('GENEX') & ~b.GLCLASS.fillna('').str.upper().str.contains(r'^(?:LEITE|CORTE)'))]
r['geral'] = {'f': round(float((sem_genex.PRECO * sem_genex.QUANTIDADE).sum()), 2), 'd': int(sem_genex.QUANTIDADE.sum())}
r['mes'] = int(mes[5:]) - 1
assert abs(sum(r['linhas'].values()) - r['total']) < .05, r
js = """<script>const MES_ANDAMENTO=%s;
(function(){
    const L=[['Sêmen','semen'],['Colostro','colostro'],['Alta LYTE','lyte'],['Reprodução & Transição','rt'],['Pecuária de Precisão','pr']];
    function cartao(){
        const M=MES_ANDAMENTO,i=M.mes; if(departmentBI.cut>i)return '';              // mês já fechado: sai sozinho
        const fc=deptAreaRows([i]).map(r=>0),nomes=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
        const ar=id=>DEPT_AREAS.find(a=>a.id===id), neo=ids=>ids.reduce((s,id)=>s+nFatM('a2026',id,i),0);
        const F={semen:['eu','tr','outros'].reduce((s,id)=>s+ar(id).mes('a2026',i),0),colostro:neo(['colostro_470g','colostro_47kg','sos_beef']),lyte:neo(['alta_lyte']),rt:ar('rt').mes('a2026',i),pr:ar('pr').mes('a2026',i)};
        const ate=M.ate.split('-').reverse().join('/'),tf=Object.values(F).reduce((a,b)=>a+b,0);
        const lin=(n,v,f,t)=>'<tr class="'+(t?'exec-total':'')+'"><td>'+n+'</td><td>'+fbrl(v)+'</td><td>'+fbrl(f)+'</td><td>'+(f>0?deptPercent(v/f):'—')+'</td></tr>';
        return '<section class="exec-card" id="mesAndamento"><div class="exec-cardhead"><h2>'+nomes[i]+' realizado até '+ate+'</h2><span>mês em andamento, fora do acumulado acima</span></div><div class="exec-table-wrap"><table class="exec-table"><thead><tr><th>Linha de produto</th><th>Realizado até '+ate.slice(0,5)+'</th><th>Forecast do mês inteiro</th><th>Realizado / forecast</th></tr></thead><tbody>'+
            L.map(([n,k])=>lin(n,M.linhas[k],F[k])).join('')+lin('Total departamento',M.total,tf,true)+'</tbody></table></div><p class="exec-desc">Sêmen de leite em '+nomes[i].toLowerCase()+': '+deptInteger(M.doses)+' doses (Europeu + Tropical). Total geral da base no mês, com corte e outros produtos: <b>'+M.geral.f.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+'</b> / <b>'+deptInteger(M.geral.d)+'</b> doses e unidades. Valores corporativos, sem filtro de clientes. O forecast só dá lugar ao realizado quando o mês fechar.</p></section>';
    }
    const o0=deptOverviewHtml,f0=deptForecastHtml;
    deptOverviewHtml=function(){const h=o0.apply(this,arguments),k='<div class="exec-grid">',p=h.indexOf(k);return p<0?h+cartao():h.slice(0,p)+cartao()+h.slice(p);};
    deptForecastHtml=function(){const h=f0.apply(this,arguments),k='<section class="exec-card">',p=h.indexOf(k);return p<0?h+cartao():h.slice(0,p)+cartao()+h.slice(p);};
    try{if(document.getElementById('deptContent')&&document.getElementById('deptContent').innerHTML)deptRender();}catch(e){}
})();</script>""" % json.dumps(r, ensure_ascii=False, separators=(',', ':'))
js = js.replace("const fc=deptAreaRows([i]).map(r=>0),nomes=", "const nomes=")
t = open(src, encoding='utf8').read()
if INI in t: t = t[:t.index(INI)] + t[t.index(FIM) + len(FIM):]
i = t.rindex('</body>'); t = t[:i] + INI + js + FIM + t[i:]
d = '/'.join(reversed(r['ate'].split('-')))
t, n = re.subn(r'Os dashs Alta CRIA, Integra e Cashback usam o mesmo arquivo até 30/11 e já trazem dezembro parcial.*?até o fechamento do mês\.',
    f'Dezembro/2026 vem da base única (a mesma dos dashs Alta CRIA e Integra), realizado até {d}, e aparece no quadro “Dezembro realizado”; o acumulado e a projeção seguem com o forecast de dezembro até o fechamento do mês.', t)
if not n: t, n = re.subn(r'realizado até \d\d/\d\d/2026(?=, e aparece no quadro)', f'realizado até {d}', t)
assert n == 1, 'texto da fonte não encontrado'
open(dst, 'w', encoding='utf8').write(t); print(json.dumps(r, ensure_ascii=False))
