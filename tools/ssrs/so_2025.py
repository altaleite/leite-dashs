"""Tira do Painel, CRIA, Integra e Cashback o que é de antes de 2025 (decisão do Fael, 27/12/2026). Idempotente.
Uso: python3 -I so_2025.py <entrada.html> <saida.html>

Painel: histórico 2021-2024 por produto guardado no arquivo (nenhuma tela mostra).
CRIA/Integra/Cashback: a base de vendas já começa em 2025; sai do cadastro automático de clientes (GEO) quem
não tem nenhuma venda de 2025 em diante. Quem voltou a comprar fica, para não perder perfil e tipo de pessoa."""
import sys, json, re, unicodedata
src, dst = sys.argv[1:3]
t = open(src, encoding='utf8').read()
d = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
m = re.search(r'const GEO=', t)
if m:
    G, e = json.JSONDecoder().raw_decode(t, m.end())
    norm = lambda s: ' '.join(''.join(c for c in unicodedata.normalize('NFD', str(s)) if unicodedata.category(c) != 'Mn').upper().split())
    SN, _ = json.JSONDecoder().raw_decode(t, t.index('const SN=') + 9); com = {norm(s) for s in SN}
    n0 = len(G['N']); G['N'] = {k: v for k, v in G['N'].items() if v[8] >= 250101 or norm(k) in com}
    for v in G['N'].values():
        if len(v) > 9 and v[9]:
            for k in list(v[9]): v[9][k] = [x for x in v[9][k] if x[1] >= 250101] or v[9][k]
    t = t[:m.end()] + d(G) + t[e:]
    print(dst.split('/')[-1], 'cadastro automático:', n0, '->', len(G['N']))
m = re.search(r'const HIST\s*=\s*', t)
if m:
    H, e = json.JSONDecoder().raw_decode(t, m.end())
    print(dst.split('/')[-1], 'histórico por produto:', {a: round(sum(map(sum, v.values())), 2) for a, v in H.items()})
    t = t[:m.end()] + d({a: {} for a in H}) + t[e:]           # o Painel completa com zero
    t, n = re.subn(r"\n\s*[\"']202[0-4][\"']: \d+(?:\.\d+)?,(?=\s*\n)", '', t); print('  totais anuais tirados:', n)
t = re.sub(r'<option value="(20[01]\d|202[0-4])">\1</option>', '', t)
open(dst, 'w', encoding='utf8').write(t)
