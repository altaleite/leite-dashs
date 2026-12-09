"""Onde agir: microrregiões de leite (ASBIA × Power BI), 07/12/2026.

Pedido do Fael: a inteligência tem que virar ação. Este módulo junta, por microrregião (Região Geográfica Imediata do IBGE, 2017):
  - mercado ASBIA de sêmen de leite (doses, mês a mês por município, o mesmo do Market Share);
  - share da Alta e folga (doses que a Alta ganharia com o share médio do Brasil), só doses;
    Alta = Power BI pelo município do cliente em 2025 e 2026 (Fael 08/12/2026, vem pronto no munData do Share):
    a ASBIA não publica R$ nem preço por município;
  - carteira do Departamento no Power BI pelo município do cliente: R$ dos dois períodos,
    contas que não voltaram, fazendas que compram Neonatos e não sêmen, fazendas grandes com chance baixa;
  - a lista de quem visitar em cada microrregião (nome, motivo, R$, distrital, vendedor).
Nada é estimado por proporção: cada número é soma de linhas das bases.

Chamado pelo cruzamentos.py. Entradas: munData do HTML-fonte do Market Share (municípios × microrregião)
e ibge_municipios.json (tabela oficial do IBGE, para casar o município do cliente no Power BI).
"""
import json, os, re, unicodedata, collections
import pandas as pd

kn = lambda s: re.sub(r'[^A-Z0-9]', '', ''.join(c for c in unicodedata.normalize('NFD', str(s).upper())
                                                 if unicodedata.category(c) != 'Mn'))
FAZ = ('Cliente final', 'Cooperativa')
IBGE = next((p for p in (os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ibge_municipios.json'),
                        '/mnt/project-files/dashs-leite/plataforma/tools/ibge_municipios.json') if os.path.exists(p)), None)


def mun_data(share_html):
    h = open(share_html, encoding='utf8').read()
    m = re.search(r'<script[^>]*id="munData"[^>]*>(.*?)</script>', h, re.S)
    return json.loads(m.group(1))


def tabela_ibge(path=IBGE):
    """(uf, nome normalizado) -> (nome do município, uf, chave da microrregião).
    Microrregião = Região Geográfica Imediata do IBGE (2017), a mesma do Market Share e da planilha da equipe (Fael 08/12/2026)."""
    cod = {}
    for x in json.load(open(path, encoding='utf8')):
        ri = x['regiao-imediata']
        uf = ri['regiao-intermediaria']['UF']['sigla']
        cod[(uf, kn(x['nome']))] = (x['nome'], uf, (uf, ri['nome'].replace('\u00bf', '\u2013')))
    return cod


def regioes_ibge(path=IBGE):
    """chave (uf, nome da região imediata) -> (código IBGE da região imediata, código e nome da intermediária)."""
    out = {}
    for x in json.load(open(path, encoding='utf8')):
        ri = x['regiao-imediata']; it = ri['regiao-intermediaria']
        out[(it['UF']['sigla'], ri['nome'].replace('\u00bf', '\u2013'))] = (str(ri['id']), str(it['id']), it['nome'].replace('\u00bf', '\u2013'))
    return out


POUCA = 5                                                           # até 5 fazendas ativas = pouca presença
CLASSES = [('pouca', f'Pouca presença: até {POUCA} fazendas ativas da Alta'), ('fraca', 'Share abaixo da metade do Brasil'),
           ('abaixo', 'Share abaixo do Brasil'), ('acima', 'Share igual ou acima do Brasil'), ('peq', 'Mercado pequeno')]


def classe(A, sh, at, shBR, lim):
    if A < lim:
        return 'peq'
    if at <= POUCA:
        return 'pouca'
    if (sh or 0) < shBR / 2:
        return 'fraca'
    return 'abaixo' if (sh or 0) < shBR else 'acima'


def separa_mun(s):
    """'CRUZILIA-MG' ou 'MG-CRUZILIA' -> ('MG', 'CRUZILIA')."""
    s = str(s or '').strip()
    m = re.match(r'^(.*)-([A-Z]{2})$', s)
    if m:
        return m.group(2), m.group(1)
    m = re.match(r'^([A-Z]{2})-(.*)$', s)
    if m:
        return m.group(1), m.group(2)
    return None, s


def calcular(D, FIM, dados, share_html, ibge=IBGE, top=40, n_lista=25):
    M = mun_data(share_html)
    L = M['leite']
    micro = M['micro']                                   # [[uf, nome], ...]
    # ---------- mercado ASBIA por microrregião (doses de leite, todas as raças e tipos) ----------
    mk = {}                                              # chave -> agregados
    def chave_mi(i):
        u, n, mc = L['mun'][i]
        return (u, micro[mc][1]) if mc >= 0 else (u, n + ' (sem região imediata no IBGE)')
    for mi_, b, s, y, a, z in L['rows']:
        k = chave_mi(mi_)
        e = mk.setdefault(k, {'A': 0, 'Z': 0, 'A5': 0, 'Z5': 0, 'mun': {}})
        u, n, _ = L['mun'][mi_]
        c = e['mun'].setdefault(kn(n), {'n': n, 'A': 0, 'Z': 0, 'A5': 0, 'Z5': 0})
        if y == 26:
            e['A'] += a; e['Z'] += z; c['A'] += a; c['Z'] += z
        else:
            e['A5'] += a; e['Z5'] += z; c['A5'] += a; c['Z5'] += z
    TA = sum(e['A'] for e in mk.values()); TZ = sum(e['Z'] for e in mk.values())
    shBR = TZ / TA

    # ---------- carteira (Power BI) pelo município do cliente ----------
    cod = tabela_ibge(ibge)
    porUF = collections.defaultdict(list)
    for (u, n), v in cod.items():
        porUF[u].append((n, v))
    def casa(uf, mu):
        u2, nome = separa_mun(mu)
        u = u2 or uf
        v = cod.get((u, kn(nome)))
        if v is None and len(kn(nome)) >= 10:
            c = [vv for nn, vv in porUF[u] if nn.startswith(kn(nome))]
            v = c[0] if len(c) == 1 else None
        return v
    info = D.sort_values('d').groupby('nome')[['uf', 'municipio', 'dist', 'regional', 'vendedor', 'tipo']].last()
    mapa = {}
    for nome, r in info.iterrows():
        v = casa(r.uf, r.municipio)
        mapa[nome] = (v[2] if v and v[2] else None, v[0] if v else None)
    sem_casar = [n for n, v in mapa.items() if v[0] is None]

    ini25, fim25 = pd.Timestamp('2025-01-01'), pd.Timestamp(f'2025-{FIM:%m-%d}')
    y25 = D[(D.d >= ini25) & (D.d <= fim25)]
    y26 = D[(D.d >= '2026-01-01') & (D.d <= FIM)]
    A_ = y25.groupby('nome').valor.sum(); B_ = y26.groupby('nome').valor.sum()
    G = pd.concat([A_.rename('a'), B_.rename('b')], axis=1).fillna(0)
    G['mic'] = [mapa.get(n, (None, None))[0] for n in G.index]
    G['mun'] = [mapa.get(n, (None, None))[1] for n in G.index]
    rs_sem_casar = float(G[G.mic.isna()].b.sum())

    # fazendas: Neonatos sem sêmen (12 meses) e chance baixa (R$ 20 mil+ em 2025)
    ini12 = pd.Timestamp(dados['meta']['janela12'][0])
    f12 = D[D.tipo.isin(FAZ) & (D.d >= ini12)]
    nb12 = f12[f12.pasta_a == 'neo'].groupby('nome').valor.sum(); nb12 = nb12[nb12 > 0]
    sb12 = set(f12[f12.pasta_a.isin(['eu', 'tr']) & (f12.valor > 0)].nome)
    neo_sem = nb12[~nb12.index.isin(sb12)]
    contas = {c['n']: c for c in dados['contas']}
    baixa = {c['n']: c for c in dados['contas'] if c.get('fx') == 'baixa' and c['a25'] >= 20000}

    cart = collections.defaultdict(lambda: {'r25': 0.0, 'r26': 0.0, 'perd_n': 0, 'perd': 0.0, 'neo_sem': 0, 'baixa': 0,
                                            'mun': collections.defaultdict(lambda: {'r25': 0.0, 'r26': 0.0, 'perd_n': 0, 'perd': 0.0, 'neo_sem': 0, 'baixa': 0}),
                                            'quem': []})
    tipo = info.tipo.to_dict()
    for nome, r in G.iterrows():
        if r.mic is None:
            continue
        e = cart[r.mic]; m = e['mun'][kn(r.mun)]
        for x in (e, m):
            x['r25'] += r.a; x['r26'] += r.b
        if r.a > 0 and r.b <= 0:
            for x in (e, m):
                x['perd_n'] += 1; x['perd'] += r.a
            if tipo.get(nome) in FAZ:
                e['quem'].append((float(r.a), nome, 'Não voltou: comprou em 2025 e nada em 2026'))
    for nome, v in neo_sem.items():
        mc, mu = mapa.get(nome, (None, None))
        if mc is None:
            continue
        cart[mc]['neo_sem'] += 1; cart[mc]['mun'][kn(mu)]['neo_sem'] += 1
        cart[mc]['quem'].append((float(v), nome, 'Compra Neonatos e não sêmen da Alta (12 meses)'))
    for nome, c in baixa.items():
        mc, mu = mapa.get(nome, (None, None))
        if mc is None:
            continue
        cart[mc]['baixa'] += 1; cart[mc]['mun'][kn(mu)]['baixa'] += 1
        cart[mc]['quem'].append((float(c['a25']), nome, 'Comprou R$ 20 mil+ em 2025 e tem chance baixa de comprar em 90 dias'))

    # ---------- mapa de oportunidades (09/12/2026): fazendas ativas e carteiras em cada região ----------
    # Ativa = fazenda (cliente final ou cooperativa) com compra no Departamento nos últimos 12 meses (Power BI).
    # Carteira = regional, distrital e vendedor do cliente no Power BI, pesados pelo R$ de 12 meses na região.
    ini12m = pd.Timestamp(dados['meta']['janela12'][0])
    d12 = D[(D.d >= ini12m) & (D.d <= FIM)]
    v12 = d12.groupby('nome').valor.sum()
    atv = collections.defaultdict(lambda: {'at': 0, 'out': 0, 'r12': 0.0, 'reg': collections.Counter(), 'dist': collections.Counter(),
                                          've': collections.Counter(), 'mun': collections.Counter()})
    for nome, v in v12.items():
        mc, mu = mapa.get(nome, (None, None))
        if mc is None or v <= 0:
            continue
        a = atv[mc]; a['r12'] += v
        if tipo.get(nome) in FAZ:
            a['at'] += 1; a['mun'][kn(mu)] += 1
        else:
            a['out'] += 1
        for campo, col in (('reg', 'regional'), ('dist', 'dist'), ('ve', 'vendedor')):
            nm = str(info.at[nome, col] or '').strip()
            if nm:
                a[campo][nm] += v
    RI = regioes_ibge(ibge)
    top_ = lambda c, n, tot: [[k_, round(v_ / tot, 3)] for k_, v_ in c.most_common(n)] if tot > 0 else []
    reg_inter = collections.defaultdict(collections.Counter)            # intermediária -> R$ 12m por regional
    for k, a in atv.items():
        if k in RI:
            reg_inter[RI[k][1]].update(a['reg'])

    # ---------- junta e ordena pela folga ----------
    lim = max(300, TA * 0.0005)
    out = []
    for k in set(mk) | set(cart):
        e = mk.get(k, {'A': 0, 'Z': 0, 'A5': 0, 'Z5': 0, 'mun': {}}); c = cart.get(k)
        sh = e['Z'] / e['A'] if e['A'] else None
        sh5 = e['Z5'] / e['A5'] if e['A5'] else None
        folga = e['A'] * (shBR - (sh or 0)) if e['A'] >= lim else None
        muns = []
        for km in set(e['mun']) | set(c['mun'] if c else {}):
            em = e['mun'].get(km, {'n': None, 'A': 0, 'Z': 0, 'A5': 0, 'Z5': 0})
            cm = (c['mun'].get(km) if c and km in c['mun'] else None) or {'r25': 0, 'r26': 0, 'perd_n': 0, 'perd': 0, 'neo_sem': 0, 'baixa': 0}
            nome_m = em['n'] or next((v[0] for (u_, n_), v in cod.items() if u_ == k[0] and n_ == km), km)
            if not (em['A'] or em['A5'] or cm['r25'] or cm['r26']):
                continue
            muns.append({'n': nome_m, 'A': em['A'], 'Z': em['Z'], 'A5': em['A5'], 'Z5': em['Z5'],
                         'r25': round(cm['r25']), 'r26': round(cm['r26']), 'perd_n': cm['perd_n'], 'perd': round(cm['perd']),
                         'neo_sem': cm['neo_sem'], 'baixa': cm['baixa']})
        muns.sort(key=lambda x: -(x['A'] or 0) - x['r26'] / 1e6)
        quem = []
        if c:
            vistos = {}
            for v, nome, mot in sorted(c['quem'], reverse=True):
                if nome in vistos:
                    vistos[nome]['mot'].append(mot); continue
                cc = contas.get(nome, {})
                q = {'n': nome, 'v': round(v), 'mot': [mot], 'mu': info.municipio.get(nome, ''), 'di': info.dist.get(nome, ''),
                     've': info.vendedor.get(nome, ''), 'fx': cc.get('fx', '')}
                vistos[nome] = q; quem.append(q)
                if len(quem) >= n_lista:
                    break
        a = atv.get(k) or {'at': 0, 'out': 0, 'r12': 0.0, 'reg': collections.Counter(), 'dist': collections.Counter(), 've': collections.Counter(), 'mun': collections.Counter()}
        ri_ = RI.get(k)
        for mm in muns:
            mm['at'] = a['mun'].get(kn(mm['n']), 0)
        prox = []
        if a['at'] == 0 and ri_:
            prox = top_(reg_inter[ri_[1]], 2, sum(reg_inter[ri_[1]].values()))
        out.append({'k': k[0] + '|' + k[1], 'n': k[1], 'u': k[0], 'A': e['A'], 'Z': e['Z'], 'A5': e['A5'], 'Z5': e['Z5'],
                    'id': ri_[0] if ri_ else None, 'it': ri_[2] if ri_ else None,
                    'cl': classe(e['A'], sh, a['at'], shBR, lim), 'at': a['at'], 'out': a['out'], 'r12': round(a['r12']),
                    'reg': top_(a['reg'], 3, a['r12']), 'dist': top_(a['dist'], 3, a['r12']), 've': top_(a['ve'], 3, a['r12']), 'prox': prox,
                    'sh': sh, 'sh5': sh5, 'folga': folga,
                    'r25': round(c['r25']) if c else 0, 'r26': round(c['r26']) if c else 0,
                    'perd_n': c['perd_n'] if c else 0, 'perd': round(c['perd']) if c else 0,
                    'neo_sem': c['neo_sem'] if c else 0, 'baixa': c['baixa'] if c else 0,
                    'muns': muns, 'quem': quem})
    out.sort(key=lambda x: -(x['folga'] or -1e12))
    pos = [x for x in out if (x['folga'] or 0) > 0]
    tot_f = sum(x['folga'] for x in pos)
    acc = 0; n50 = 0
    for i, x in enumerate(pos):
        acc += x['folga']
        if acc >= tot_f / 2:
            n50 = i + 1; break
    # mapa: todas as regiões (registro enxuto); a tabela continua com o topo da folga
    mapa_r = [{kk: x[kk] for kk in ('k', 'n', 'u', 'id', 'it', 'cl', 'A', 'Z', 'A5', 'Z5', 'sh', 'sh5', 'folga', 'at', 'out', 'r12', 'r26', 'reg', 'dist', 've', 'prox')}
              for x in out if x['id']]
    cls = {c: {'n': 0, 'A': 0, 'folga': 0.0} for c, _ in CLASSES}
    for x in mapa_r:
        c = cls[x['cl']]; c['n'] += 1; c['A'] += x['A']; c['folga'] += max(x['folga'] or 0, 0)
    pouca_lista = sorted([x for x in out if x['cl'] == 'pouca'], key=lambda x: -x['A'])
    return {
        'mapa': mapa_r, 'pouca': POUCA, 'classes': [[c, nm, cls[c]] for c, nm in CLASSES], 'ini12': f'{ini12m:%Y-%m-%d}',
        'mes': M.get('mes'), 'shBR': shBR, 'TA': TA, 'TZ': TZ, 'lim': lim,
        'n_micro': sum(1 for x in out if x['A'] > 0), 'n_pos': len(pos), 'folga_tot': tot_f, 'n50': n50,
        'rs_sem_casar': rs_sem_casar, 'contas_sem_casar': len(sem_casar),
        'rs_total26': float(G.b.sum()),
        'lista': out[:top] + [x for x in out[top:] if x['r26'] >= 1_000_000] + [x for x in pouca_lista if x not in out[:top] and x['r26'] < 1_000_000],
    }
