"""Metas com realizado novo, mantendo metas 2027/budget/phasing publicados (os do servidor de Ajustes).
Uso: python3 -I metas_manter.py <metas_publicado.html> <metas_novo.html> <saida.html>"""
import sys, json
sys.path.insert(0, '/home/user/leite-dashs/tools/metas'); sys.path.insert(0, '/home/user/leite-dashs/tools')
import gerar_metas as G
def L(p):
    s=open(p,encoding='utf8').read(); i=s.index('{',s.index('METAS_DATA')); d,_=json.JSONDecoder().raw_decode(s,i); return d
a=L(sys.argv[1]); b=L(sys.argv[2])
for k in ('budget2027','phasing2027','crescimento','base_meta','base_total'): b[k]=a[k]
ka={(x['tipo'],x['nome']):x for x in a['carteiras']}; mud=0
for x in b['carteiras']:
    y=ka.get((x['tipo'],x['nome']))
    if not y: print('carteira nova', x['nome']); continue
    x['meta']=y['meta']; cm={c['c']:c.get('m') for c in y['clientes']}
    for c in x['clientes']:
        m=cm.get(c['c'])
        if m: c['m']=m
        elif 'm' in c: del c['m']; mud+=1
b['ranking']=G.ranking(b)
tpl=open('/home/user/leite-dashs/tools/metas/metas_template.html',encoding='utf8').read()
open(sys.argv[3],'w',encoding='utf8').write(tpl.replace('/*METAS_DATA*/{}', json.dumps(b, ensure_ascii=False, separators=(',', ':'))))
print('ok; clientes sem meta publicada que tinham meta nova:', mud)
