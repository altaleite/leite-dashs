"""Colostro e AltaLYTE só com 2025 e 2026, histórico congelado e o mês novo vindo da base única (decisão do Fael, 27/12/2026).
Uso: python3 -I colyte_dezembro.py <base.pkl> <dash_atual.html> <saida.html> <colostro|altalyte> [corte AAAA-MM-DD] [--incluir "CLIENTE|AAAA-MM-DD"]

- antes de 2025: sai tudo;
- de 01/01/2025 até a véspera do corte (padrão 2026-12-01): fica exatamente como está no dash, linha por linha, notas do
  complemento inclusive;
- do corte em diante: só o que está em <base.pkl> (colunas do BI + NF e PERFIL). Nada do mês antigo é aproveitado.
--incluir: venda do histórico que está no BI e faltava no dash (decisão do Fael, 27/12/2026);
entra como está no BI, uma vez só, com o perfil que o próprio dash já tem para o cliente.
Venda para a Genex: só sêmen conta. Linha sem nota fica sem nota (pedido = cliente + dia)."""
import sys, json, re
import pandas as pd

arg = sys.argv[1:]; INCLUIR = []
while '--incluir' in arg: k = arg.index('--incluir'); INCLUIR.append(arg[k + 1].split('|')); del arg[k:k + 2]
base, src, dst, tipo = arg[:4]
CORTE = arg[4] if len(arg) > 4 else '2026-12-01'
INI = '2025-01-01'
b = pd.read_pickle(base)
GRAFIA = {}
for v in b.REGIONAL.dropna().astype(str).str.strip().value_counts().index: GRAFIA.setdefault(v.upper(), v)
velhas = pd.concat([b[(b.DATA == dt) & (b.DATA < CORTE) & (b.CLIENTE.str.strip() == cl)] for cl, dt in INCLUIR]) if INCLUIR else b[:0]
b = b[(b.DATA >= CORTE) & ~b.CLIENTE.str.upper().str.contains('GENEX')]
cod = b.PRODUTO.str.split(' - ').str[0].str.strip().str.upper()
if tipo == 'altalyte':
    PROD = {'744637': ('AltaLYTE', 0)}
    outros = b[b.PRODUTO.str.upper().str.contains('ALTALYTE') & ~cod.isin(PROD)]
else:
    PROD = {'X0092': ('Pacote 470g', .47), 'X0168': ('Balde 4,7kg', 4.7), '746834': ('SOS Beef', .235)}
    outros = b[b.GLCLASS.fillna('').str.upper().eq('NEONATOS') & ~cod.isin(PROD) & ~b.PRODUTO.str.upper().str.contains('ALTALYTE')]
if len(outros): sys.exit(f'produto novo sem regra: {sorted(outros.PRODUTO.unique())}')
txt = lambda v: '' if pd.isna(v) else str(v).strip()   # em branco fica em branco (nunca o texto "nan")
num = lambda v, n: int(round(v, n)) if round(v, n) == int(round(v, n)) else round(v, n)
def linha(r):
    prod, peso = PROD[r.cod]; q = int(r.QUANTIDADE); v = r.PRECO * r.QUANTIDADE; op = 'D' if q < 0 or v < 0 else 'V'
    x = {'op': op}
    if tipo == 'altalyte': x['operacao'] = 'DEVOLUCAO' if op == 'D' else 'VENDA'
    uf = str(r.ESTADO)[:2]; mun = txt(r.MUNICIPIO)
    x.update(ano=r.DATA.year, mes=r.DATA.month, data=r.DATA.strftime('%Y-%m-%d'), prod=prod, fat=num(v, 2), kg=num(q * peso, 3), qtd=q,
             cli=str(r.CLIENTE).strip(), reg=txt(r.REGIONAL), dist=txt(r.DISTRITAL), uf=uf, perf=r.PERFIL.upper(), nf=r.NF,
             cidade=mun[3:] if mun[:3] == uf + ' ' else mun)
    return x


novas = [linha(r) for r in b[cod.isin(PROD)].assign(cod=cod).itertuples()]
vcod = velhas.PRODUTO.str.split(' - ').str[0].str.strip().str.upper()
faltava = [linha(r) for r in velhas[vcod.isin(PROD)].assign(cod=vcod).itertuples()]
if INCLUIR and len(faltava) != len(INCLUIR): sys.exit(f'--incluir: esperava {len(INCLUIR)} linha(s), achei {len(faltava)} na base')
if not novas: sys.exit(f'nenhuma venda de {tipo} de {CORTE} em diante na base')

t = open(src, encoding='utf8').read()
d = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))


def literal(rx):
    m = re.search(rx, t); v, e = json.JSONDecoder().raw_decode(t, m.end()); return v, m.end(), e


DB, i, j = literal(r'var DB\s*=\s*')
antes = DB['rows']
ch = lambda r: (r['cli'], r['data'], r['prod'], r['qtd'], r['fat'])
tem = {ch(r) for r in antes}
faltava = [r for r in faltava if ch(r) not in tem]
for r in faltava:
    if not r['perf']:
        p = {y.get('perf') for y in antes if y['cli'] == r['cli'] and y.get('perf')}; r['perf'] = p.pop() if len(p) == 1 else ''
    print('  incluída do BI:', r)
velho = [r for r in antes if INI <= r['data'] < CORTE]
for r in faltava: velho.insert(next((k for k, y in enumerate(velho) if y['data'] > r['data']), len(velho)), r)
DB['rows'] = velho + sorted(novas, key=lambda r: r['data'])
# mesma regional escrita com maiúsculas diferentes = uma só no filtro: vale a grafia da base (só formato, nada muda de regional)
usadas = {r['reg'].upper() for r in novas}; graf = 0
for r in DB['rows']:
    g = GRAFIA.get(r['reg'].upper())
    if g and r['reg'].upper() in usadas and r['reg'] != g: r['reg'] = g; graf += 1
vd = [r for r in DB['rows'] if r['op'] in 'VD']; ref = max(r['ano'] for r in vd)
DB['ultima_data'] = max(r['data'] for r in vd); DB['ultimo_mes'] = max(r['mes'] for r in vd if r['ano'] == ref)
for k, c in (('dists', 'dist'), ('ufs', 'uf')): DB[k] = sorted({r[c] for r in DB['rows'] if r['op'] == 'V' and r[c]})
if 'ops_nao_classificadas' in DB: DB['ops_nao_classificadas'] = sum(r['op'] not in 'VD' for r in DB['rows'])
t = t[:i] + d(DB) + t[j:]
C, i, j = literal(r'var DB_COMPLEMENTO\s*=\s*')
t = t[:i] + d([r for r in C if INI <= r['data'] < CORTE]) + t[j:]

# linha sem nota: o pedido é cliente + dia
if 'function _ped(' not in t:
    t = t.replace('[r.nf]=1', '[_ped(r)]=1').replace("(r.cli+'|'+r.data+'|'+r.fat+'|'+r.qtd)", '_ped(r)').replace('return r.nf||r.data;', 'return _ped(r);')
    t = t.replace('escHTML(r.nf)', "escHTML(r.nf||'-')").replace('ccEsc(r.nf)', "ccEsc(r.nf||'-')").replace("'</td><td>'+r.nf+'</td>", "'</td><td>'+(r.nf||'-')+'</td>")
    t = t.replace('var DB_COMPLEMENTO', "function _ped(r){return r.nf||(r.cli+'|'+r.data);}\nvar DB_COMPLEMENTO", 1)

# listas de ano do HTML e tabelas já desenhadas com datas antigas (o dash redesenha tudo ao abrir)
t = re.sub(r'<option value="(20[01]\d|202[0-4])">\1</option>', '', t)
t = re.sub(r'(<tbody[^>]*>)(.*?)(</tbody>)', lambda m: m.group(1) + m.group(3) if re.search(r'\d\d/\d\d/202[0-4]\b', m.group(2)) else m.group(0), t, flags=re.S)
t = re.sub(r'<br>Anos: (?:202[0-4], )+', '<br>Anos: ', t)

# sem os anos antigos, "novo" só pode significar: sem compra anterior desde jan/2025
t = t.replace('Nunca compraram antes', 'Sem compra anterior desde jan/2025')

# 2025 não tem ano anterior na base: nada de "+100%" nem "0 em 2024"
t = t.replace('*100:100};});', '*100:(f.ano<=2025?null:100)};});')
t = re.sub(r"\((\w)\.cresc>=0\?'\+':''\)\+\1\.cresc\.toFixed\(0\)\+'%</td>'", r"(\1.cresc==null?'—':(\1.cresc>=0?'+':'')+\1.cresc.toFixed(0)+'%')+'</td>'", t)
t = re.sub(r"\+\((dvVar>=?0)\?'▲ ':'▼ '\)\+Math\.abs\(dvVar\)\.toFixed\(0\)\+'% vs '\+\(f\.ano-1\)\+", r"+(f.ano<=2025?'sem ano anterior na base':(\1?'▲ ':'▼ ')+Math.abs(dvVar).toFixed(0)+'% vs '+(f.ano-1))+", t)
t = re.sub(r"'\+((?:NUM|KG)\((?:Math\.abs\()?dvAnt\.\w+\)*|PCT\(pctFatAnt\))\+' em '\+\(f\.ano-1\)\+'", r"'+(f.ano<=2025?'—':\1+' em '+(f.ano-1))+'", t)

br = lambda s: '/'.join(reversed(s.split('-')))
sobre = ('<details class="sobre-dados"><summary>ⓘ Sobre estes dados: fonte e regras</summary><ul>'
         f'<li><b>Período:</b> só 2025 e 2026, até <b>{br(DB["ultima_data"])}</b> (mês em andamento é parcial). Anos anteriores não entram, então 2025 não tem comparação com o ano anterior.</li>'
         '<li><b>Fonte:</b> de jan/2025 a nov/2026, histórico oficial congelado; dezembro/2026 em diante, a mesma base única dos dashs Alta CRIA, Integra e Cashback.</li>'
         '<li><b>Doações não contam. Genex:</b> só a venda de sêmen conta, então ' + ('AltaLYTE' if tipo == 'altalyte' else 'colostro') + ' vendido para a Genex fica fora, como no Painel.</li>'
         '<li><b>Pedidos e ticket médio:</b> um pedido = uma nota fiscal. Venda sem nota na base conta como um pedido por cliente e dia.</li></ul></details>')
t, n = re.subn(r'<details class="sobre-dados">.*?</details>', lambda m: sobre, t, count=1, flags=re.S); assert n == 1
t, n = re.subn(r"var DB_VERSION = '([a-z]+)-share-[^']*';", lambda m: f"var DB_VERSION = '{m.group(1)}-share-{DB['ultima_data']}-base2025';", t, count=1); assert n == 1
open(dst, 'w', encoding='utf8').write(t)
S = lambda R: (len(R), round(sum(r['fat'] for r in R if r['op'] in 'VD'), 2), sum(r['qtd'] for r in R if r['op'] in 'VD'))
print(tipo, 'saiu antes de 2025:', S([r for r in antes if r['data'] < INI]), '+ complemento', S([r for r in C if r['data'] < INI]),
      '| congelado', S([r for r in antes + C if INI <= r['data'] < CORTE]), '| mês novo', S(novas), 'até', DB['ultima_data'], '| grafia de regional', graf, '| sem nota', sum(not r['nf'] for r in novas))
