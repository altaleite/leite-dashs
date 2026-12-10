"""Metas dos dashs Colostro e AltaLYTE = Budget do Painel Executivo (fonte única, Fael 07/12/2026).
Grava em DB.metas (ano corrente, 2026) e DB.metas_2027 o Budget de cada mês do Painel, lido por
tools/painel/metas_do_painel.js. Colostro: R$ e kg (kg = unidades × 0,47 / 4,7 / 0,235). AltaLYTE: R$,
unidades e preço médio. Rodar sempre que o Painel mudar (planilha nova de Finanças) e a cada base nova
de Colostro/AltaLYTE, antes do gerar.py.
Uso: python3 -I metas_colyte.py <metas.json> <colostro.html> <altalyte.html> <colostro_saida.html> <altalyte_saida.html>"""
import sys, json

def r2(x): return round(x, 2)

def colostro(b):
    m = {}
    for i in range(12):
        pa, ba, so = b['colostro_470g'], b['colostro_47kg'], b['sos_beef']
        o = {'fat_pacote': r2(pa['fat'][i]), 'kg_pacote': r2(pa['d'][i] * .47), 'fat_balde': r2(ba['fat'][i]), 'kg_balde': r2(ba['d'][i] * 4.7),
             'fat_sos': r2(so['fat'][i]), 'kg_sos': r2(so['d'][i] * .235)}
        o['fat_total'] = r2(o['fat_pacote'] + o['fat_balde'] + o['fat_sos']); o['kg_total'] = r2(o['kg_pacote'] + o['kg_balde'] + o['kg_sos'])
        m[str(i + 1)] = o
    return m

def lyte(b):
    l = b['alta_lyte']; m = {}
    for i in range(12):
        f, u = r2(l['fat'][i]), r2(l['d'][i])
        m[str(i + 1)] = {'fat_total': f, 'uni_total': u, 'pm_meta': (f / u) if u else 0}
    return m

def trocar(t, chave, valor):
    db = t.index('var DB = {')
    a = t.find('"%s":{' % chave, db)
    novo = '"%s":%s' % (chave, json.dumps(valor, separators=(',', ':')))
    if a < 0 or a > t.index('"rows":[', db) + 10 ** 9:
        raise ValueError(chave)
    i = a + len(chave) + 3; n = 0
    for j in range(i, len(t)):
        if t[j] == '{': n += 1
        elif t[j] == '}':
            n -= 1
            if n == 0: return t[:a] + novo + t[j + 1:]
    raise ValueError('fim de ' + chave)

def gravar(src, dst, m26, m27, campo, anuais, rf26=None):
    t = open(src, encoding='utf8').read()
    t = trocar(t, 'metas', m26)
    if '"metas_2027":{' in t[t.index('var DB = {'):]: t = trocar(t, 'metas_2027', m27)
    else: t = t.replace('var DB = {', 'var DB = {"metas_2027":' + json.dumps(m27, separators=(',', ':')) + ',', 1)
    if '"metas_2027_anuais":{' in t[t.index('var DB = {'):]: t = trocar(t, 'metas_2027_anuais', anuais)
    else: t = t.replace('var DB = {', 'var DB = {"metas_2027_anuais":' + json.dumps(anuais, separators=(',', ':')) + ',', 1)
    if rf26 is not None:
        if '"real_forecast_2026":{' in t[t.index('var DB = {'):]: t = trocar(t, 'real_forecast_2026', rf26)
        else: t = t.replace('var DB = {', 'var DB = {"real_forecast_2026":' + json.dumps(rf26, separators=(',', ':')) + ',', 1)
    open(dst, 'w', encoding='utf8').write(t)
    print(dst.split('/')[-1], '2026 jan–nov R$ %.2f · ano R$ %.2f · 2027 R$ %.2f' % (
        sum(m26[str(k)][campo] for k in range(1, 12)), sum(v[campo] for v in m26.values()), sum(v[campo] for v in m27.values())))

if __name__ == '__main__':
    mj, col, ly, col_o, ly_o = sys.argv[1:6]
    M = json.load(open(mj))
    b = M['b2027']
    ca = {}
    for k, id, kg in [('pacote','colostro_470g',.47),('balde','colostro_47kg',4.7),('sos','sos_beef',.235)]:
        ca['fat_'+k] = sum(b[id]['fat'])
        ca['kg_'+k] = sum(b[id]['d']) * kg
    la = {'fat_total':sum(b['alta_lyte']['fat']), 'uni_total':sum(b['alta_lyte']['d'])}
    gravar(col, col_o, colostro(M['b2026']), colostro(b), 'fat_total', ca, colostro(M['a2026']) if 'a2026' in M else None)
    gravar(ly, ly_o, lyte(M['b2026']), lyte(b), 'fat_total', la, lyte(M['a2026']) if 'a2026' in M else None)
