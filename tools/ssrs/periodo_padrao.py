"""Período padrão do filtro = até o último mês com venda na base, mesmo parcial (Fael, 21/12/2026).
Ex.: base até 18/12/2026 -> CRIA/Integra/Cashback abrem em 2026 · JAN–DEZ, não JAN–NOV.
Desfaz a regra de 16/12 ("abre no último mês fechado"); com mesmo_periodo.py o comparativo com o ano
anterior no mês parcial já é feito só até o mesmo dia, então abrir no mês parcial é seguro.
Vale para CRIA, Integra e Cashback (mesmo motor). Idempotente.
Uso: python3 periodo_padrao.py <entrada.html> <saida.html>"""
import sys
src, dst = sys.argv[1:3]
t = open(src, encoding='utf8').read()
NOVO = "if(state.mesFim==null){/* abre sempre até o último mês com venda, mesmo parcial (21/12/2026) */state.mesFim=lastM>=0?lastM:11;}"
VELHO = ("if(state.mesFim==null){let __m=lastM;try{const __u=(state.salesAllRaw||[]).reduce((a,r)=>r.date>a?r.date:a,'');"
         "if(__u&&+__u.slice(0,4)===state.refYear&&+__u.slice(5,7)-1===__m&&+__u.slice(8,10)<new Date(+__u.slice(0,4),+__u.slice(5,7),0).getDate()&&__m>0)__m--;}catch(e){}"
         "/* mês em andamento (parcial) não entra no padrão: abre no último mês fechado (16/12/2026) */state.mesFim=__m>=0?__m:11;}")
if NOVO in t:
    print('já tinha')
else:
    assert t.count(VELHO) == 1, 'trecho de 16/12 não encontrado'
    t = t.replace(VELHO, NOVO)
    print('ok', dst.split('/')[-1])
open(dst, 'w', encoding='utf8').write(t)
