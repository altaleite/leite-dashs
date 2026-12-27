"""CRIA, Integra e Cashback: corrige só município/UF de vendas já importadas, a partir de duas versões do mesmo arquivo do BI.
Uso: python3 -I uf_dezembro.py <antes.pkl> <depois.pkl> <entrada.html> <saida.html>
Os dois .pkl têm as mesmas linhas na mesma ordem. Para se mudar qualquer coluna além de ESTADO e MUNICIPIO, ou se a venda não
for achada exatamente uma vez no dash. Município que fica sem nenhuma venda sai da lista. Também deixa a regional do
cadastro com a mesma grafia das vendas (Fael, 27/12/2026)."""
import sys, re, json, gzip, base64
import pandas as pd
a, b, src, dst = sys.argv[1:5]; a = pd.read_pickle(a).reset_index(drop=True); b = pd.read_pickle(b).reset_index(drop=True)
assert len(a) == len(b); mud = set()
for c in a.columns.intersection(b.columns):
    x, y = (pd.to_datetime(d[c]) if c == 'DATA' else d[c] for d in (a, b))
    x, y = (s.astype(object).where(s.notna(), '') for s in (x, y))
    d = [i for i in range(len(a)) if x[i] != y[i] and str(x[i]).strip() != str(y[i]).strip()]
    assert not d or c in ('ESTADO', 'MUNICIPIO'), f'coluna {c} mudou em {len(d)} linhas'
    mud |= set(d)
D = json.JSONDecoder(); t = open(src, encoding='utf8').read(); dump = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
def lit(k): m = re.search(r'const ' + k + r'\s*=\s*', t); v, e = D.raw_decode(t, m.end()); return v, m.end(), e
SN, SC, SM = lit('SN')[0], lit('SC')[0], lit('SM')[0]
m = re.search(r'const SALES=JSON\.parse\(pako\.ungzip\(_b64bytes_\("([^"]+)"', t); S = json.loads(gzip.decompress(base64.b64decode(m[1])))
mun = lambda s: re.sub(r'^([A-Z]{2}) (.+)$', r'\2-\1', str(s).strip()); usados = set()
for i in sorted(mud):
    r, q = b.loc[i], a.loc[i]; de, para = mun(q.MUNICIPIO), mun(r.MUNICIPIO); cod = str(r.PRODUTO).split(' - ')[0].strip()
    if para not in SM: SM.append(para)
    v = round(float(r.PRECO) * float(r.QUANTIDADE), 2); dia = pd.to_datetime(r.DATA).strftime('%Y-%m-%d')
    ok = [n for n, s in enumerate(S) if n not in usados and SN[s[0]] == str(r.CLIENTE).strip() and s[13] == dia and SM[s[10]] == de and s[5] == r.QUANTIDADE and abs(s[6] - v) < .01]
    assert len(ok) == 1, (i, cod, len(ok)); usados.add(ok[0]); s = S[ok[0]]
    s[10] = SM.index(para); s[15] = para[-2:]
orf = {mun(a.loc[i].MUNICIPIO) for i in mud} - {SM[s[10]] for s in S if isinstance(s[10], int) and s[10] >= 0}
novo = [x for x in SM if x not in orf]; ix = {k: novo.index(x) for k, x in enumerate(SM) if x not in orf}
for s in S:
    if isinstance(s[10], int) and s[10] >= 0: s[10] = ix[s[10]]
t = t[:m.start(1)] + base64.b64encode(gzip.compress(dump(S).encode(), 9)).decode() + t[m.end(1):]
_, i, e = lit('SM'); t = t[:i] + dump(novo) + t[e:]
SR = {r.upper(): r for r in lit('SR')[0]}; graf = [r for r in lit('GEO')[0]['R'] if r not in SR.values() and r.upper() in SR]
for r in graf: t = t.replace('"' + r + '"', '"' + SR[r.upper()] + '"').replace('>' + r + '<', '>' + SR[r.upper()] + '<').replace('>' + r + ' (', '>' + SR[r.upper()] + ' (')
open(dst, 'w', encoding='utf8').write(t)
print(dst.split('/')[-1], len(usados), 'vendas com município/UF corrigidos;', len(orf), 'município(s) sem venda tirado(s) da lista; regional com grafia acertada:', len(graf))
