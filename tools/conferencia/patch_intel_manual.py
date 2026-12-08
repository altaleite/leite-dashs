"""Soma ao Intel os valores de Pecuária de Precisão informados à mão (out e nov/26, sem cliente).
Uso: python3 -I patch_intel_manual.py <intel.html> <saida.html> <manual.json>"""
import sys, json
src, dst, mj = sys.argv[1:4]
h = open(src, encoding='utf8').read(); M = json.load(open(mj, encoding='utf8'))
if 'Informado à mão (sem cliente)' in h: raise SystemExit('já aplicado')
add = round(sum(v for l in M['linhas'].values() for v in l.values()), 2)
br = lambda x, d=2: f'{x:,.{d}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
def troca(a, b, n=1):
    global h
    assert h.count(a) == n, (a, h.count(a)); h = h.replace(a, b)
def num(s): return float(s)
# oficial
import re
m = re.search(r'"total2026":([0-9.]+),"outros2026":([0-9.]+),"painel2026":([0-9.]+)', h)
t, o, p = map(float, m.groups())
troca(m.group(0), f'"total2026":{round(t+add,2)},"outros2026":{m.group(2)},"painel2026":{round(p+add,2)}')
m = re.search(r'("2026":\{"eu":[0-9.]+,"tr":[0-9.]+,"neo":[0-9.]+,"rt":[0-9.]+,"pr":)([0-9.]+)\}', h)
pr = float(m.group(2)); novo = round(pr + add, 2)
troca(m.group(0), f'{m.group(1)}{novo}}}')
# pasta Precisão
troca(f'"cor":"pr","r25":2169619.06,"r26":{m.group(2)}', f'"cor":"pr","r25":2169619.06,"r26":{novo}')
i = h.find('"ponte":{"t":"ponte","a":2169619.0555000002,"b":'); assert i > 0
j = h.find('"itens":[', i); k = h.find(']]}', j)
cab = h[i:j]; bant = cab.split('"b":')[1].rstrip(',')
h = h[:i] + cab.replace('"b":' + bant, '"b":' + str(round(float(bant) + add, 3))) + h[j:k + 1] + \
    f',["Informado à mão (sem cliente)",{add},"out e nov/26"]' + h[k + 1:]
troca(f'(R$ 2,17 mi → R$ {br(pr/1e6)} mi)', f'(R$ 2,17 mi → R$ {br(novo/1e6)} mi, com R$ {br(add/1e6)} mi de out e nov/26 informados à mão)')
# Visão geral
g = h.find('{"id":"geral","nome":"Visão geral"'); assert g > 0
gr = re.search(r'"r25":([0-9.]+),"r26":([0-9.]+)', h[g:g+300])
r25, r26 = float(gr.group(1)), float(gr.group(2)); r26n = round(r26 + add, 2)
h = h[:g] + h[g:g+300].replace(gr.group(0), f'"r25":{gr.group(1)},"r26":{r26n}', 1) + h[g+300:]
i = h.find('"ponte":{"t":"ponte","a":', g); j = h.find('"itens":[', i); k = h.find(']]}', j)
cab = h[i:j]; bant = cab.split('"b":')[1].rstrip(',')
h = h[:i] + cab.replace('"b":' + bant, '"b":' + str(round(float(bant) + add, 4))) + h[j:k + 1] + \
    f',["Informado à mão (sem cliente)",{add},"out e nov/26"]' + h[k + 1:]
troca(f'O Leite cresceu R$ {br((r26-r25)/1e6)} mi (+{br((r26/r25-1)*100,1)}%)',
      f'O Leite cresceu R$ {br((r26n-r25)/1e6)} mi (+{br((r26n/r25-1)*100,1)}%)')
# nota no Método
troca('Se não bater, o motor para e nada é publicado.</p>',
      'Se não bater, o motor para e nada é publicado.</p>  <p><b>Informado à mão:</b> out e nov/26 da assinatura do Alta Cow Watch, do MyDC e do Dairy Comp não vieram no Power BI. '
      f'O Fael informou os valores em 08/12/2026 (R$ {br(add)}), somados ao total do Departamento e à pasta Pecuária de Precisão, como no Painel. '
      'Não têm cliente: ficam fora das contas, perfis, sazonalidade e achados por cliente (na ponte da pasta aparecem como "Informado à mão").</p>')
open(dst, 'w', encoding='utf8').write(h); print('ok', add, novo, round(t+add,2))
