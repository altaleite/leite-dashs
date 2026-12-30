"""Painel Executivo: realizado do mês em andamento, ao lado do forecast (pedido do Fael, 27/12/2026).
Uso: python3 -I painel_dezembro.py <base.pkl> <painel.html> <saida.html> [AAAA-MM] [--assinaturas <assinaturas.json>]
--assinaturas: Cow Watch, MyDC e Dairy Comp do mês, informados à mão (formato em tools/ssrs/assinaturas_mes.py; fora do repositório).

Mostra em "Visão geral" e em "Fechamento 2026" quanto o mês já vendeu por linha, com a data do último lançamento, e o
total geral da base (com corte e os outros produtos). Não troca o forecast nem o acumulado de meses fechados: isso só
muda quando o mês fechar. A linha de cada produto é a do próprio Painel (painel_dezembro.js). Idempotente."""
import sys, json, re, os, subprocess, tempfile
import pandas as pd
ASS = None
if '--assinaturas' in sys.argv:
    k = sys.argv.index('--assinaturas'); ASS = json.load(open(sys.argv[k + 1], encoding='utf8')); del sys.argv[k:k + 2]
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
if ASS:
    assert ASS['mes'] == mes, ASS['mes']; v = round(sum(ASS['linhas'].values()), 2)
    r['linhas']['pr'] += v; r['total'] += v; r['geral']['f'] = round(r['geral']['f'] + v, 2); r['ass'] = {**ASS['linhas'], 'total': v}
assert abs(sum(r['linhas'].values()) - r['total']) < .05, r
js = """<script>const MES_ANDAMENTO=%s;
(function(){
    const L=[['Sêmen','semen'],['Colostro','colostro'],['Alta LYTE','lyte'],['Reprodução & Transição','rt'],['Pecuária de Precisão','pr']];
    const nomes=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
    const ASS=MES_ANDAMENTO.ass,R$=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
    const SEM_ASS=ASS?'com '+R$(ASS.total)+' de assinaturas informadas à mão (Cow Watch '+R$(ASS.acw_sub)+', MyDC '+R$(ASS.mydc)+', Dairy Comp '+R$(ASS.dairy_comp)+')':'sem as assinaturas Cow Watch, MyDC e Dairy Comp, que vêm de outra fonte';
    function forecastMes(){
        const i=MES_ANDAMENTO.mes;
        const ar=id=>DEPT_AREAS.find(a=>a.id===id), neo=ids=>ids.reduce((s,id)=>s+nFatM('a2026',id,i),0);
        return {semen:['eu','tr','outros'].reduce((s,id)=>s+ar(id).mes('a2026',i),0),colostro:neo(['colostro_470g','colostro_47kg','sos_beef']),lyte:neo(['alta_lyte']),rt:ar('rt').mes('a2026',i),pr:ar('pr').mes('a2026',i)};
    }
    function cartao(){
        const M=MES_ANDAMENTO,i=M.mes; if(departmentBI.cut>i)return '';              // mês já fechado: sai sozinho
        const F=forecastMes();
        const ate=M.ate.split('-').reverse().join('/'),tf=Object.values(F).reduce((a,b)=>a+b,0);
        const lin=(n,v,f,t)=>'<tr class="'+(t?'exec-total':'')+'"><td>'+n+'</td><td>'+fbrl(v)+'</td><td>'+fbrl(f)+'</td><td>'+(f>0?deptPercent(v/f):'—')+'</td></tr>';
        return '<section class="exec-card" id="mesAndamento"><div class="exec-cardhead"><h2>'+nomes[i]+' realizado até '+ate+'</h2><span>mês em andamento, fora do acumulado acima</span></div><div class="exec-table-wrap"><table class="exec-table"><thead><tr><th>Linha de produto</th><th>Realizado até '+ate.slice(0,5)+'</th><th>Forecast do mês inteiro</th><th>Realizado / forecast</th></tr></thead><tbody>'+
            L.map(([n,k])=>lin(n,M.linhas[k],F[k])).join('')+lin('Total departamento',M.total,tf,true)+'<tr class="exec-total" id="mesGeral"><td>Total geral da base (com corte e outros produtos)</td><td>'+M.geral.f.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+'</td><td colspan="2">'+deptInteger(M.geral.d)+' doses e unidades</td></tr></tbody></table></div><p class="exec-desc">Sêmen de leite em '+nomes[i].toLowerCase()+': '+deptInteger(M.doses)+' doses (Europeu + Tropical). O total geral é o mesmo dos dashs Alta CRIA e Integra. Pecuária de Precisão '+SEM_ASS+'. Valores corporativos, sem filtro de clientes. O forecast só dá lugar ao realizado quando o mês fechar.</p></section>';
    }
    // Sêmen, Reprodução & Transição e Precisão: uma linha com o realizado do mês, porque essas telas seguem com o forecast
    const AREAS={semen_consolidado:'semen',repro_transicao:'rt',precisao:'pr'};
    function faixa(){
        const el=document.getElementById('mesFaixa'); if(!el)return; let id='';try{id=negocioAtual}catch(e){}
        const k=AREAS[id],M=MES_ANDAMENTO,i=M.mes;
        if(!k||departmentBI.cut>i){el.style.display='none';el.dataset.area='';return}
        if(el.dataset.area===id)return;
        const v=M.linhas[k],f=forecastMes()[k],ate=M.ate.split('-').reverse().join('/');
        el.innerHTML='<b>'+nomes[i]+' em andamento</b> · '+L.find(x=>x[1]===k)[0]+' realizado até '+ate+': <b>'+fbrl(v)+'</b>'+(f>0?' ('+deptPercent(v/f)+' do forecast de '+fbrl(f)+')':'')+(k==='pr'?', '+SEM_ASS:'')+'. Os números desta tela são realizado até novembro e forecast em '+nomes[i].toLowerCase()+', até o mês fechar.';
        el.dataset.area=id;el.style.display='block';
    }
    window.addEventListener('load',function(){setTimeout(faixa,600);setInterval(faixa,700)});
    const o0=deptOverviewHtml,f0=deptForecastHtml;
    deptOverviewHtml=function(){const h=o0.apply(this,arguments),k='<div class="exec-grid">',p=h.indexOf(k);return p<0?h+cartao():h.slice(0,p)+cartao()+h.slice(p);};
    deptForecastHtml=function(){const h=f0.apply(this,arguments),k='<section class="exec-card">',p=h.indexOf(k);return p<0?h+cartao():h.slice(0,p)+cartao()+h.slice(p);};
    try{if(document.getElementById('deptContent')&&document.getElementById('deptContent').innerHTML)deptRender();}catch(e){}
})();</script>""" % json.dumps(r, ensure_ascii=False, separators=(',', ':'))
t = open(src, encoding='utf8').read()
if INI in t: t = t[:t.index(INI)] + t[t.index(FIM) + len(FIM):]
FX = '<div id="mesFaixa" class="no-print" style="display:none;margin:10px 16px 0;padding:9px 14px;border:1px solid #C9D6EA;border-left:4px solid #2E7D32;border-radius:8px;background:#F3F8F3;font:13px/1.5 Lato,system-ui,sans-serif;color:#24324A"></div>'
t = t.replace(FX, '').replace('<main id="europeuApp">', FX + '<main id="europeuApp">', 1); assert FX in t
i = t.rindex('</body>'); t = t[:i] + INI + js + FIM + t[i:]
d = '/'.join(reversed(r['ate'].split('-')))
t, n = re.subn(r'Os dashs Alta CRIA, Integra e Cashback usam o mesmo arquivo até 30/11 e já trazem dezembro parcial.*?até o fechamento do mês\.',
    f'Dezembro/2026 vem da base única (a mesma dos dashs Alta CRIA e Integra), realizado até {d}, e aparece no quadro “Dezembro realizado”; o acumulado e a projeção seguem com o forecast de dezembro até o fechamento do mês.', t)
if not n: t, n = re.subn(r'realizado até \d\d/\d\d/2026(?=, e aparece no quadro)', f'realizado até {d}', t)
assert n == 1, 'texto da fonte não encontrado'
open(dst, 'w', encoding='utf8').write(t); print(json.dumps(r, ensure_ascii=False))
