"""Neonatos na base única: as vendas passam a ser as mesmas dos dashs Colostro e AltaLYTE (Fael, 27/12/2026).
Uso: python3 -I neonatos_base_unica.py <neonatos_no_ar.html> <colostro.html> <altalyte.html> <saida.html> <AAAA-MM>

Meses antes de AAAA-MM ficam congelados como estão no ar; só entra a venda que está no Colostro/AltaLYTE e falta aqui.
De AAAA-MM em diante as linhas são trocadas pelas dos dois dashs (com nota fiscal e PERFIL). ASBIA não muda. Diferença de
produto no histórico é avisada, nunca corrigida. PERFIL "Confirmar" não é leite nem corte: na linha do mês aparece à parte. Põe também a linha do mês em andamento. Idempotente."""
import sys, re, json, unicodedata, collections as C
neo, col, lyt, dst, mes = sys.argv[1:6]; D = json.JSONDecoder(); ler = lambda p: open(p, encoding='utf8').read()
P = {'Pacote 470g': 0, 'Balde 4,7kg': 1, 'SOS Beef': 2, 'AltaLYTE': 3}; KG = [.47, 4.7, .235, 0]; PF = {'CORTE': 0, 'LEITE': 1, 'AMBOS': 2}
def tipo(n):   # a mesma regra de neonatos_vendas.py
    n = ''.join(c for c in unicodedata.normalize('NFD', n) if unicodedata.category(c) != 'Mn').upper()
    if re.search(r'REPRODU|INSEMIN|SEMEN|GENETIC|CLINICA|VETERIN|CENTRAL', n): return 'serv'
    if re.search(r'COOPERATIV|COOP\b', n): return 'coop'
    if re.search(r'LTDA|S/A|S\.A|EIRELI|\bME\b|COMERCIO|DISTRIB|ATACAD|AGROPEC|\bAGRO\b|REPRESENT|SUPRIM|NUTRI', n): return 'rev'
    return 'prod'
t = ler(neo); i = t.index('const DEF=') + 10; N, e = D.raw_decode(t, i); V = []
for f in (col, lyt):
    h = ler(f)
    for rx in (r'var DB\s*=\s*', r'var DB_COMPLEMENTO\s*=\s*'):
        m = re.search(rx, h)
        if m: v = D.raw_decode(h, m.end())[0]; V += v['rows'] if isinstance(v, dict) else v
V = [r for r in V if r['op'] in ('V', 'D')]
chave = lambda r: (r['data'], r['uf'], str(r['nf']), r['qtd'], round(r['fat'], 2))
minha = lambda r: ('%d-%02d-%02d' % tuple(r[:3]), r[3], str(r[10]), r[6], round(r[8], 2))
hist = [r for r in N['rows'] if '%d-%02d' % (r[0], r[1]) < mes]; vend = C.defaultdict(list)
for r in hist:
    if r[5] < 2: vend[minha(r)].append(r)
idx, falta, prod = {}, [], []
for r in V:
    if r['data'][:7] >= mes: continue
    c = vend[chave(r)]; q = next((x for x in c if x[4] == P[r['prod']]), None) or (c[0] if c else None)
    if q is None: falta.append(r); continue
    c.remove(q); idx.setdefault(r['cli'].strip(), q[9])
    if q[4] != P[r['prod']]: prod.append((r['data'][:7], r['uf'], r['prod']))
sobra = sum(len(c) for c in vend.values()); assert not sobra, f'{sobra} vendas do histórico do Neonatos não estão no Colostro/AltaLYTE'
dez = C.defaultdict(list)   # cliente que já tinha linha no mês novo mantém o mesmo número
for r in N['rows']:
    if '%d-%02d' % (r[0], r[1]) >= mes and r[5] < 2: dez[minha(r)].append(r)
for r in V:
    if r['data'][:7] >= mes and dez[chave(r)]: idx.setdefault(r['cli'].strip(), dez[chave(r)].pop()[9])
def linha(r):
    n = r['cli'].strip(); p = P[r['prod']]
    if n not in idx: idx[n] = len(N['cl']); N['cl'].append(tipo(n))
    a, m, d = map(int, r['data'].split('-'))
    return [a, m, d, r['uf'], p, 0 if r['op'] == 'V' else 1, r['qtd'], round(r['qtd'] * KG[p], 3), round(r['fat'], 2), idx[n], str(r['nf']), PF.get(r.get('perf'), -1) if p == 3 else -1]
antes = [r for r in N['rows'] if '%d-%02d' % (r[0], r[1]) >= mes]; novo = [linha(r) for r in V if r['data'][:7] >= mes]
N['rows'] = sorted(hist + [linha(r) for r in falta] + novo, key=lambda r: r[:3])
t = t[:i] + json.dumps(N, ensure_ascii=False, separators=(',', ':')) + t[e:]
INI, FIM = '/*MES-ANDAMENTO*/', '/*FIM-MES-ANDAMENTO*/'
if INI in t: t = t[:t.index(INI)] + t[t.index(FIM) + len(FIM):]
an = "$('#perChain').innerHTML=VM.per.chain;"; assert t.count(an) == 1
# AltaLYTE do mês novo sem perfil definido (Confirmar): o aggregate do dash joga em leite tudo que não é corte
conf = round(sum(r[8] for r in novo if r[4] == 3 and r[5] < 2 and r[11] == -1), 2)
js = INI + """(()=>{let el=document.getElementById('mesAndamento');if(!el){el=document.createElement('div');el.id='mesAndamento';el.style.cssText='margin:10px 0 14px;padding:9px 14px;border:1px solid #C9D6EA;border-left:4px solid #2E7D32;border-radius:8px;background:#F3F8F3;font-size:13px;line-height:1.5';$('#perChain').after(el)}
if(!META.partial){el.style.display='none';return}const CONF=__CONF__,A=aggregate(META.lastAm,META.lastAm),f=ks=>UFS.reduce((s,u)=>s+ks.reduce((x,k)=>x+A[u][k].fa,0),0),b=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0});
el.style.display='block';el.innerHTML='<b>Mês em andamento, vendido até '+META.lastDate+' (Brasil):</b> Colostro '+b(f([0,1,2]))+' (pacote e balde '+b(f([0,1]))+', SOS Beef '+b(f([2]))+') · AltaLYTE '+b(f([3]))+' (leite '+b(f([3])-f([4])-CONF)+', corte '+b(f([4]))+(CONF?', perfil a confirmar '+b(CONF):'')+'). Fica fora do mapa, do gráfico e das comparações até o mês fechar.'})();""" + FIM
t = t.replace(an, an + js.replace('__CONF__', json.dumps(conf))); open(dst, 'w', encoding='utf8').write(t)
s = lambda L, p: round(sum(r[8] for r in L if r[4] in p and r[5] < 2), 2)
print('histórico: %d vendas iguais, %d que faltavam (R$ %.2f), produto diferente em %s' % (len(hist), len(falta), sum(r['fat'] for r in falta), prod))
for n, L in (('antes', antes), ('agora', novo)): print(mes, n, len(L), 'linhas | Colostro', s(L, (0, 1, 2)), '| AltaLYTE', s(L, (3,)), '| por perfil', {k: s([r for r in L if r[11] == v], (3,)) for k, v in [*PF.items(), ('CONFIRMAR', -1)]})
