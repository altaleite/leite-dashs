"""Metas com realizado novo, mantendo metas 2027/budget/phasing publicados (os do servidor de Ajustes).
Uso: python3 -I metas_manter.py <metas_publicado.html> <metas_novo.html> <saida.html>
A meta é do cliente e anda com ele: se o técnico mudou no Hub, a carteira nova soma as metas publicadas dos seus
clientes. As doses vêm do <metas_novo>, por isso ele tem de ser gerado com o mesmo --base-ini/--base-fim do publicado."""
import sys, json
sys.path.insert(0, '/home/user/leite-dashs/tools/metas'); sys.path.insert(0, '/home/user/leite-dashs/tools')
import gerar_metas as G
def L(p):
    s=open(p,encoding='utf8').read(); i=s.index('{',s.index('METAS_DATA')); d,_=json.JSONDecoder().raw_decode(s,i); return d
a=L(sys.argv[1]); b=L(sys.argv[2])
for k in ('budget2027','phasing2027','crescimento','base_meta','base_total'): b[k]=a[k]
meta_cli={c['c']:c.get('m') for x in a['carteiras'] if x['tipo']=='Técnico' for c in x['clientes']}
ka={(x['tipo'],x['nome']):x for x in a['carteiras']}; mud=0
for x in b['carteiras']:
    y=ka.get((x['tipo'],x['nome']))
    if not y: print('carteira nova', x['nome']); continue
    cm={c['c']:c.get('m') for c in y['clientes']}
    if x['tipo']=='Técnico':
        dela={c['c'] for c in x['clientes']}
        if {c for c,m in cm.items() if m} != {c for c in dela if meta_cli.get(c)}:   # carteira mudou no Hub
            soma={l:round(sum((meta_cli.get(c) or {}).get(l,0) for c in dela),2) for l in G.IDS}
            for l in G.IDS:
                if abs(soma[l]-x['meta'].get(l,{}).get('f',0))>1: raise SystemExit(f"{x['nome']}: meta de {l} não fecha ({soma[l]} x {x['meta'].get(l)}); gere o novo com --base-ini {a['base_meta']['ini']} --base-fim {a['base_meta']['fim']}")
            print('carteira mudou no Hub:', x['nome'], round(sum(soma.values())))
            cm=meta_cli
        else: x['meta']=y['meta']
    else: x['meta']=y['meta']
    for c in x['clientes']:
        m=cm.get(c['c'])
        if m: c['m']=m
        elif 'm' in c: del c['m']; mud+=1
b['ranking']=G.ranking(b)
tpl=open('/home/user/leite-dashs/tools/metas/metas_template.html',encoding='utf8').read()
open(sys.argv[3],'w',encoding='utf8').write(tpl.replace('/*METAS_DATA*/{}', json.dumps(b, ensure_ascii=False, separators=(',', ':'))))
print('ok; clientes sem meta publicada que tinham meta nova:', mud)
