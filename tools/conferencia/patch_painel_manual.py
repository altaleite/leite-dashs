"""Out/nov 2026 informados à mão pelo Fael (08/12/2026): assinatura Alta Cow Watch, MyDC e Dairy Comp,
que não vieram no Power BI. Entram no BI_DEPT_SNAPSHOT do Painel (área Precisão) e no total do departamento.
Uso: python3 -I patch_painel_manual.py <painel.html> <saida.html> <manual.json>"""
import sys, json, re
src, out, mj = sys.argv[1:4]
M = json.load(open(mj, encoding='utf8'))
t = open(src, encoding='utf8').read()
k = 'BI_DEPT_SNAPSHOT='
i = t.index(k) + len(k)
o, e = json.JSONDecoder().raw_decode(t[i:])
tot = 0
for linha, meses in M['linhas'].items():
    for mes, v in meses.items():
        m = int(mes) - 1
        assert o['areas']['pr'][linha]['2026']['f'][m] == 0 or linha in ('acw',), (linha, mes)
        o['areas']['pr'][linha]['2026']['f'][m] += v
        if linha == 'acw_sub': o['areas']['pr']['acw']['2026']['f'][m] += v
        tot += v
o['actual']['2026'] += tot
o['manual'] = {k: v for k, v in M.items() if k != 'textos'}
t = t[:i] + json.dumps(o, ensure_ascii=False, separators=(',', ':')) + t[i + e:]
for a, b in M['textos']:
    assert t.count(a) == 1, a
    t = t.replace(a, b)
open(out, 'w', encoding='utf8').write(t)
print('somado', round(tot, 2), 'total 2026', round(o['actual']['2026'], 2))
