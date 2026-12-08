"""Cruzamentos da Inteligência de Mercado: Power BI × ASBIA × dashs Colostro e AltaLYTE.

Chamado pelo motor.py depois do achados.py, quando recebe os quatro arquivos extras:
  - Colostro.html e AltaLYTE.html: HTMLs-fonte dos dashs (base que o Fael extrai do sistema,
    sem doações, com o complemento fixo). Dão kg, embalagem e perfil do cliente (leite/corte/ambos).
  - MarketShare.html: HTML-fonte do Market Share (seedData = doses ASBIA × Alta por estado,
    raça e tipo de sêmen; fat = faturamento e doses jan–set).
  - achados_asbia.json: saída do achados_asbia.py (os cartões da inteligência ASBIA, leite e corte).

O que entra no dash:
  - aba nova «Mercado ASBIA» (os cartões que antes ficavam dentro do Market Share);
  - aba Neonatos: Colostro + AltaLYTE juntos (Power BI e dashs) e o mercado ASBIA onde nascem os bezerros;
  - Visão geral: cartões que cruzam mercado (ASBIA) × carteira (Power BI) × Neonatos e o quadro por estado.

Regras: só números das bases (nada estimado por proporção); cada cartão tem regra `se=` e sai da tela
quando deixa de valer; os períodos ficam escritos em cada cartão.
"""
import json, re, collections
import pandas as pd

import achados as AC
from achados import n_, mi, mil, pc, dinheiro, lista_contas, MES


def card(*a, fontes=None, **k):
    c = AC.card(*a, **k)
    if fontes:
        c['fontes'] = fontes
    return c


def rs2(x):
    return 'R$ ' + f'{x:,.2f}'.replace(',', 'X').replace('.', ',').replace('X', '.')

UFN = {'AC': 'Acre', 'AL': 'Alagoas', 'AP': 'Amapá', 'AM': 'Amazonas', 'BA': 'Bahia', 'CE': 'Ceará', 'DF': 'Distrito Federal',
       'ES': 'Espírito Santo', 'GO': 'Goiás', 'MA': 'Maranhão', 'MT': 'Mato Grosso', 'MS': 'Mato Grosso do Sul',
       'MG': 'Minas Gerais', 'PA': 'Pará', 'PB': 'Paraíba', 'PE': 'Pernambuco', 'PI': 'Piauí', 'PR': 'Paraná',
       'RJ': 'Rio de Janeiro', 'RN': 'Rio Grande do Norte', 'RO': 'Rondônia', 'RR': 'Roraima', 'RS': 'Rio Grande do Sul',
       'SC': 'Santa Catarina', 'SE': 'Sergipe', 'SP': 'São Paulo', 'TO': 'Tocantins'}
SUL = ['PR', 'SC', 'RS']
MESC = ['', 'jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
FAZ = ('Cliente final', 'Cooperativa')
COL = ['col_pac', 'col_bal']          # colostro de leite (pacote e balde)


def pp(x):
    return ('+' if x > 0 else '−' if x < 0 else '') + f'{abs(x):.1f}'.replace('.', ',') + ' p.p.'


def pc1(x, sinal=False):
    return pc(x, 1, sinal)


def kg_(x):
    return n_(x) + ' kg'


# ---------- leitura das bases ----------
def dash_rows(html):
    """Mesma regra do recomputarDB dos dashs: sem doação, sem duplicar o complemento fixo."""
    s = open(html, encoding='utf8').read()
    i = s.index('var DB = ') + len('var DB = ')
    db, _ = json.JSONDecoder().raw_decode(s[i:])
    j = s.index('var DB_COMPLEMENTO = ') + len('var DB_COMPLEMENTO = ')
    comp, _ = json.JSONDecoder().raw_decode(s[j:])
    rows = [r for r in db['rows'] if 'DOAC' not in str(r.get('operacao', '')).upper() and not r.get('comp')]
    tem = {(str(r['nf']), r['prod']) for r in rows if r.get('nf')}
    rows += [r for r in comp if not r.get('nf') or (str(r['nf']), r['prod']) not in tem]
    df = pd.DataFrame(rows)
    df = df[df.op.isin(['V', 'D'])].copy()
    df['data'] = pd.to_datetime(df['data'])
    return df


def json_script(html, ident):
    s = open(html, encoding='utf8').read()
    m = re.search(r'<script id="' + ident + r'" type="application/json">(.*?)</script>', s, re.S)
    return json.loads(m.group(1).replace('<\\/', '</')) if m else None


def ultimo_mes_completo(df):
    d = df.data.max()
    return d.month if (d + pd.Timedelta(days=1)).month != d.month else d.month - 1


def uf_doses(seed, ap):
    """Doses jan–<mês> por estado: [mercado 25, Alta 25, mercado 26, Alta 26] (sem exportação)."""
    t = collections.defaultdict(lambda: [0, 0, 0, 0])
    for U, b, s, y, a, z, v in seed[ap]['rows']:
        if U == 'EXP':
            continue
        k = 0 if y == 25 else 2
        t[U][k] += a; t[U][k + 1] += z
    return t


def tipo_doses(seed, ap):
    """2026 por tipo de sêmen (0 convencional, 1 sexado): [mercado, Alta]."""
    t = collections.defaultdict(lambda: [0, 0])
    for U, b, s, y, a, z, v in seed[ap]['rows']:
        if U != 'EXP' and y == 26 and s in (0, 1):
            t[s][0] += a; t[s][1] += z
    return t


def preco_asbia(seed, ap):
    """Faturamento ASBIA (jan–<mês fat>/26): preço por dose da Alta e da concorrência."""
    f = [0, 0, 0, 0]
    for U, b, s, y, a, z, qa, qz in seed[ap]['fat']:
        if y == 26 and U != 'EXP':
            f[0] += a; f[1] += z; f[2] += qa; f[3] += qz
    return {'alta': f[1] / f[3], 'conc': (f[0] - f[1]) / (f[2] - f[3]), 'share_rs': f[1] / f[0], 'share_q': f[3] / f[2]}


# ---------- principal ----------
def calcular(D, FIM, dados, ach, colostro_html, lyte_html, share_html, asbia_json):
    contas = {c['n']: c for c in dados['contas']}
    fazendas = set(contas)
    V = {v['id']: v for v in ach['visoes']}
    geral, neo = V['geral'], V['neo']
    listas = ach['listas']
    fora = ach['fora_da_tela']
    ini25, fim25 = pd.Timestamp('2025-01-01'), pd.Timestamp(f'2025-{FIM:%m-%d}')
    y25 = D[(D.d >= ini25) & (D.d <= fim25)]
    y26 = D[(D.d >= '2026-01-01') & (D.d <= FIM)]
    per_b = f'jan–{MESC[FIM.month]}/26'
    per_a = f'jan–{MESC[FIM.month]}/25'

    seed = json_script(share_html, 'seedData')
    AS = json.load(open(asbia_json, encoding='utf8'))
    for ap in ('leite', 'corte'):   # os cartões vieram do Market Share: ajusta as referências
        for c in AS[ap]['cards']:
            for k in ('num_txt', 'porque', 'acao', 'como'):
                c[k] = c[k].replace('visão «Município» do Explorar market share', 'visão «Microrregião» do dash Market Share (clique na microrregião para ver os municípios)') \
                           .replace('A lista de municípios (abaixo)', 'A lista de municípios (cartão Municípios)')
    md = AS['mes']; nd = MESC.index(md)              # doses ASBIA até
    mf = AS['mes_fat']                                # faturamento ASBIA até
    per_as = f'jan–{md}'
    col = dash_rows(colostro_html); col['fonte'] = 'colostro'
    ly = dash_rows(lyte_html); ly['fonte'] = 'lyte'
    nm = min(ultimo_mes_completo(col), ultimo_mes_completo(ly))   # mês completo nas duas bases
    per_n = f'jan–{MESC[nm]}'
    nd_ = lambda df, y: df[(df.ano == y) & (df.mes <= nm)]
    bi_n = lambda y: D[(D.d >= f'{y}-01-01') & (D.d <= pd.Timestamp(f'{y}-{nm:02d}-01') + pd.offsets.MonthEnd(0)) & (D.pasta_a == 'neo')]

    # ===== conferência Power BI × dashs (mesmo período) =====
    conf = []
    for y in (2025, 2026):
        b = bi_n(y)
        conf.append({'ano': y, 'periodo': f'{per_n}/{str(y)[2:]}',
                     'colostro_bi': round(float(b[b.linha_a.isin(COL + ['sos'])].valor.sum()), 2),
                     'colostro_dash': round(float(nd_(col, y).fat.sum()), 2),
                     'lyte_bi': round(float(b[b.linha_a == 'lyte'].valor.sum()), 2),
                     'lyte_dash': round(float(nd_(ly, y).fat.sum()), 2)})

    novos = []   # (visão, cartão)

    # ================= NEONATOS =================
    c25, c26 = nd_(col, 2025), nd_(col, 2026)
    emb = {}
    for p, rot in (('Pacote 470g', 'Pacote 470 g'), ('Balde 4,7kg', 'Balde 4,7 kg'), ('SOS Beef', 'SOS Beef')):
        a, b = c25[c25['prod'] == p], c26[c26['prod'] == p]
        emb[rot] = {'kg25': a.kg.sum(), 'kg26': b.kg.sum(), 'r25': a.fat.sum(), 'r26': b.fat.sum()}
    nfaz = {l: (y25[(y25.linha_a == l) & (y25.valor > 0) & y25.tipo.isin(FAZ)].nome.nunique(),
                y26[(y26.linha_a == l) & (y26.valor > 0) & y26.tipo.isin(FAZ)].nome.nunique()) for l in COL}
    lc = c25[c25['prod'] != 'SOS Beef'], c26[c26['prod'] != 'SOS Beef']   # colostro de leite
    kg25, kg26 = lc[0].kg.sum(), lc[1].kg.sum()
    r25, r26 = lc[0].fat.sum(), lc[1].fat.sum()
    dkg, drs = kg26 / kg25 - 1, r26 / r25 - 1
    pk25, pk26 = r25 / kg25, r26 / kg26
    pac, bal = emb['Pacote 470 g'], emb['Balde 4,7 kg']
    tit = 'O colostro cresceu no preço, não no volume' if dkg <= 0 else 'O R$ do colostro cresceu mais que o volume'
    novos.append(('neo', card(
        'neo-kg', 'alerta', tit, pc1(dkg, True),
        f'de kg de colostro (pacote e balde) em {per_n}/26 contra {per_n}/25 ({kg_(kg25)} → {kg_(kg26)}), com o R$ em {pc1(drs, True)}',
        junta(f'O R$ por kg foi de {rs2(pk25)} para {rs2(pk26)} ({pc1(pk26 / pk25 - 1, True)}).',
              f'Por embalagem: o pacote de 470 g {AC.cresc(pac["kg26"] / pac["kg25"] - 1)} em kg e o balde de 4,7 kg {AC.cresc(bal["kg26"] / bal["kg25"] - 1)}.',
              f'Fazendas no balde: {n_(nfaz["col_bal"][0])} → {n_(nfaz["col_bal"][1])}; no pacote: {n_(nfaz["col_pac"][0])} → {n_(nfaz["col_pac"][1])} ({per_a} × {per_b}).'),
        'Separar preço de volume na meta de 2027 do colostro. Volume parado com preço subindo tem limite: vale olhar a lista de quem deixou de comprar pacote (cartão «Quem saiu» desta aba).',
        f'Dashs Colostro (kg e R$ por nota, sem doações), {per_n} de 2025 e 2026: é o último mês completo nas bases do Colostro e do AltaLYTE. O R$ é o mesmo do Power BI em 2026 (conferência na aba «Como a IA chegou nisso»).',
        {'t': 'duo', 'var': True, 'd': 0, 'itens': [[r, (e['kg26'] / e['kg25'] - 1), ''] for r, e in emb.items()] + [['R$ do colostro', drs, '']]},
        se=dkg < drs - 0.03)))

    # colostro + AltaLYTE juntos (Power BI, fazendas)
    f25 = y25[y25.nome.isin(fazendas) & (y25.valor > 0)]
    f26 = y26[y26.nome.isin(fazendas) & (y26.valor > 0)]
    cs25 = set(f25[f25.linha_a.isin(COL + ['sos'])].nome); ls25 = set(f25[f25.linha_a == 'lyte'].nome)
    neo26 = set(f26[f26.pasta_a == 'neo'].nome)
    grupos = [('Colostro e AltaLYTE', cs25 & ls25), ('Só colostro', cs25 - ls25), ('Só AltaLYTE', ls25 - cs25)]
    ret = {k: (len(s & neo26) / len(s) if s else 0, len(s)) for k, s in grupos}
    g26 = y26[y26.pasta_a == 'neo'].groupby('nome').valor.sum()
    ticket = {k: float(g26.reindex(list(s & neo26)).mean()) for k, s in grupos[:2]}
    a_, b_ = ret['Colostro e AltaLYTE'], ret['Só colostro']
    novos.append(('neo', card(
        'neo-juntos', 'aprendizado', 'Colostro e AltaLYTE juntos seguram a fazenda', pc(a_[0]),
        f'das {n_(a_[1])} fazendas que compraram colostro e AltaLYTE em {per_a} voltaram a comprar Neonatos em {per_b}, contra {pc(b_[0])} das {n_(b_[1])} que compraram só colostro',
        f'Quem leva os dois também gasta mais: R$ {n_(ticket["Colostro e AltaLYTE"])} em média em {per_b}, contra R$ {n_(ticket["Só colostro"])} de quem leva só colostro. O AltaLYTE sozinho segura menos ({pc(ret["Só AltaLYTE"][0])} de {n_(ret["Só AltaLYTE"][1])} fazendas).',
        'Vender o colostro já com o protocolo de hidratação (AltaLYTE). A lista do cartão «Colostro sem AltaLYTE» é a próxima visita.',
        f'Power BI, fazendas (cliente final e cooperativa). Grupos pelo que compraram em {per_a}; «voltou» = comprou qualquer Neonatos em {per_b}. Associação, não prova causa.',
        {'t': 'duo', 'itens': [[k, r, n_(n) + ' fazendas'] for k, (r, n) in ret.items()]}, 'neo_lyte' if 'neo_lyte' in listas else None,
        'Fazendas que compram colostro e não compram AltaLYTE (R$ 12m)', se=a_[0] > b_[0] + 0.05 and a_[1] >= 50)))

    # perfil do cliente no cadastro (leite / corte / os dois)
    pf = {}
    for k, rot in (('LEITE', 'Só leite'), ('AMBOS', 'Leite e corte'), ('CORTE', 'Só corte')):
        a = nd_(col, 2025)[nd_(col, 2025).perf == k].fat.sum() + nd_(ly, 2025)[nd_(ly, 2025).perf == k].fat.sum()
        b = nd_(col, 2026)[nd_(col, 2026).perf == k].fat.sum() + nd_(ly, 2026)[nd_(ly, 2026).perf == k].fat.sum()
        pf[rot] = (a, b)
    amb, lei = pf['Leite e corte'], pf['Só leite']
    tot_d = sum(b - a for a, b in pf.values())
    novos.append(('neo', card(
        'neo-perfil', 'pergunta', 'O crescimento veio do cliente que tem leite e corte', dinheiro(amb[1] - amb[0]),
        f'a mais em Colostro e AltaLYTE de clientes com cadastro «leite e corte» ({per_n}/26 contra {per_n}/25), de um crescimento total de {dinheiro(tot_d)}',
        f'Clientes só de leite: {dinheiro(lei[0])} → {dinheiro(lei[1])} ({pc1(lei[1] / lei[0] - 1, True)}). Leite e corte: {dinheiro(amb[0])} → {dinheiro(amb[1])} ({pc1(amb[1] / amb[0] - 1, True)}). Só corte: {pc1(pf["Só corte"][1] / pf["Só corte"][0] - 1, True)}.',
        'Entender o que mudou no cliente misto (rebanho de corte usando colostro de leite? revenda?) e se o argumento cabe no cliente só de leite.',
        f'Dashs Colostro e AltaLYTE, {per_n}. Perfil = campo do cadastro do cliente no sistema (LEITE, CORTE, AMBOS).',
        {'t': 'duo', 'var': True, 'd': 0, 'itens': [[k, b / a - 1, ''] for k, (a, b) in pf.items()]},
        se=(amb[1] - amb[0]) > 0.5 * tot_d and tot_d > 0 and lei[1] <= lei[0] * 1.02)))

    # ---- ASBIA × Neonatos por estado ----
    L, C = uf_doses(seed, 'leite'), uf_doses(seed, 'corte')
    sh_br = sum(v[3] for v in L.values()) / sum(v[2] for v in L.values())
    sh_br25 = sum(v[1] for v in L.values()) / sum(v[0] for v in L.values())
    # colostro de leite e SOS Beef no mesmo período da ASBIA (jan–<md>), Power BI
    fimd = pd.Timestamp(f'2026-{nd:02d}-01') + pd.offsets.MonthEnd(0)
    bd = D[(D.d >= '2026-01-01') & (D.d <= fimd)]
    bd25 = D[(D.d >= '2025-01-01') & (D.d <= pd.Timestamp(f'2025-{nd:02d}-01') + pd.offsets.MonthEnd(0))]
    col_uf = bd[bd.linha_a.isin(COL)].groupby('uf').valor.sum()
    sos_uf = bd[bd.linha_a == 'sos'].groupby('uf').valor.sum()
    lyt_uf = bd[bd.linha_a == 'lyte'].groupby('uf').valor.sum()
    dl = sum(v[2] for v in L.values()); dc = sum(v[2] for v in C.values())
    col_tot = float(col_uf.sum()); sos_tot = float(sos_uf.sum())
    br_col = col_tot / dl * 1000; br_sos = sos_tot / dc * 1000
    sul_d = sum(L[u][2] for u in SUL) / dl; sul_c = float(col_uf.reindex(SUL).fillna(0).sum()) / col_tot
    mg_d = L['MG'][2] / dl; mg_c = float(col_uf.get('MG', 0)) / col_tot
    top = sorted(L, key=lambda u: -L[u][2])[:8]
    novos.append(('neo', card(
        'neo-asbia-leite', 'oportunidade', f'O Sul compra {pc(sul_d)} do sêmen de leite do país e só {pc(sul_c)} do colostro da Alta' if sul_c < sul_d * 0.75 else 'Onde nascem as bezerras e onde a Alta vende colostro',
        pc(sul_c), f'do colostro de leite da Alta (pacote e balde, {per_as}/26) foi para PR, SC e RS, que somam {pc(sul_d)} das doses de leite do mercado ASBIA',
        f'Minas faz o caminho contrário: {pc(mg_d)} das doses de leite e {pc(mg_c)} do colostro. No Brasil a Alta vende R$ {n_(br_col)} de colostro de leite a cada mil doses de sêmen de leite vendidas no mercado; no Paraná, R$ {n_(col_uf.get("PR", 0) / L["PR"][2] * 1000)}; em Santa Catarina, R$ {n_(col_uf.get("SC", 0) / L["SC"][2] * 1000)}; no Rio Grande do Sul, R$ {n_(col_uf.get("RS", 0) / L["RS"][2] * 1000)}. É o mesmo Sul onde a Alta tem só {pc1(sum(L[u][3] for u in SUL) / sum(L[u][2] for u in SUL))} do sêmen de leite.',
        'No Sul a maior parte do sêmen é de outro fornecedor, mas o colostro não depende da genética: é a porta de entrada mais curta para o plano do Sul. Quadro por estado logo abaixo.',
        f'Mercado: doses de leite ASBIA {per_as}/26 por estado (as mesmas do Market Share). Alta: Power BI {per_as}/26, colostro pacote 470 g e balde 4,7 kg, pelo estado do cliente. R$ por mil doses é só uma régua para comparar estados: não é estimativa de mercado.',
        {'t': 'duo', 'fmt': 'txt', 'itens': [[UFN[u], (col_uf.get(u, 0) / L[u][2] * 1000) / max(col_uf.get(x, 0) / L[x][2] * 1000 for x in top), f'R$ {n_(col_uf.get(u, 0) / L[u][2] * 1000)}'] for u in top]},
        se=sul_c < sul_d)))

    sos25 = float(bd25[bd25.linha_a == 'sos'].valor.sum()); q_sos25 = float(bd25[bd25.linha_a == 'sos'].qtd.sum())
    q_sos26 = float(bd[bd.linha_a == 'sos'].qtd.sum())
    gc = dc / sum(v[0] for v in C.values()) - 1
    topc = sorted(C, key=lambda u: -C[u][2])[:6]
    novos.append(('neo', card(
        'neo-asbia-corte', 'alerta', 'O mercado de corte cresceu e o SOS Beef não acompanhou', pc1(q_sos26 / q_sos25 - 1, True),
        f'de unidades de SOS Beef em {per_as}/26 contra {per_as}/25, com as doses de corte do mercado ASBIA em {pc1(gc, True)}',
        f'Mais doses de corte vendidas em 2026 indicam mais bezerros nascendo em 2027. O SOS Beef faturou {dinheiro(sos_tot)} ({pc1(sos_tot / sos25 - 1, True)} em R$). No Brasil, a Alta vende R$ {n_(br_sos)} de SOS Beef a cada mil doses de corte do mercado. Abaixo disso, entre os maiores estados de corte: ' + junta(*[f'{UFN[u]}, R$ {n_(sos_uf.get(u, 0) / C[u][2] * 1000)};' for u in topc if sos_uf.get(u, 0) / C[u][2] * 1000 < br_sos])[:-1] + '.',
        'Levar o SOS Beef junto com o sêmen de corte na estação de monta (as doses de corte se concentram de agosto a outubro, aba Mercado ASBIA).',
        f'Mercado: doses de corte ASBIA {per_as} (as mesmas do Market Share). Alta: Power BI, SOS Beef pelo estado do cliente, {per_as}. R$ por mil doses é só uma régua para comparar estados.',
        {'t': 'duo', 'fmt': 'txt', 'itens': [[UFN[u], (sos_uf.get(u, 0) / C[u][2] * 1000) / max(sos_uf.get(x, 0) / C[x][2] * 1000 for x in topc), f'R$ {n_(sos_uf.get(u, 0) / C[u][2] * 1000)}'] for u in topc]},
        se=(q_sos26 / q_sos25 - 1) < gc - 0.03)))

    # Neonatos sem sêmen onde o share é baixo (todas as fazendas, não só as 400 da lista)
    f12 = D[D.nome.isin(fazendas) & (D.d >= pd.Timestamp(dados['meta']['janela12'][0]))]
    nb12 = f12[f12.pasta_a == 'neo'].groupby('nome').valor.sum(); nb12 = nb12[nb12 > 0]
    sb12 = set(f12[f12.pasta_a.isin(['eu', 'tr']) & (f12.valor > 0)].nome)
    ns = nb12[~nb12.index.isin(sb12)]
    uf_c = {c['n']: c['uf'] for c in dados['contas']}
    baixo = {u for u in L if L[u][2] > 0 and L[u][3] / L[u][2] < sh_br}
    nb = ns[[uf_c.get(n) in baixo for n in ns.index]]
    cont_uf = collections.Counter(uf_c.get(n) for n in ns.index)
    neo_sem = {'n': len(ns), 'baixo': len(nb), 'rs_baixo': float(nb.sum()), 'uf': cont_uf}

    # quadro Neonatos × mercado por estado
    tab_neo = []
    for u in sorted(L, key=lambda u: -(L[u][2] + C[u][2])):
        if len(tab_neo) >= 12:
            break
        tab_neo.append({'uf': u, 'nome': UFN[u], 'dl': L[u][2], 'sh': L[u][3] / L[u][2] if L[u][2] else None, 'dc': C[u][2],
                        'col': float(col_uf.get(u, 0)), 'col_mil': float(col_uf.get(u, 0)) / L[u][2] * 1000 if L[u][2] else None,
                        'sos': float(sos_uf.get(u, 0)), 'sos_mil': float(sos_uf.get(u, 0)) / C[u][2] * 1000 if C[u][2] else None,
                        'lyte': float(lyt_uf.get(u, 0)), 'sem_semen': cont_uf.get(u, 0)})

    # ================= VISÃO GERAL: cruzamentos =================
    sh25, sh26 = sh_br25, sh_br
    dm = dl / sum(v[0] for v in L.values()) - 1
    da = sum(v[3] for v in L.values()) / sum(v[1] for v in L.values()) - 1
    pg = AC.ponte(y25, y26)
    novos.append(('geral', card(
        'x-mercado', 'alerta', 'A Alta ganhou share num mercado parado, mas a carteira troca de mão', pc1(sh26),
        f'de market share da Alta nas doses de leite ({per_as}/26, era {pc1(sh25)}), com o mercado em {pc1(dm, True)} e a Alta em {pc1(da, True)}',
        f'Com o mercado parado, todo o crescimento foi tirado do concorrente. Só que, na carteira, {n_(pg["perdidos_n"])} contas que compraram em {per_a} não voltaram em {per_b} ({dinheiro(-pg["perdidos"])}) e {n_(pg["novos_n"])} entraram ({dinheiro(pg["novos"])}). O share sobe enquanto a Alta repõe quem sai; se a reposição falhar, ele volta.',
        'A meta de 2027 precisa de dois números: share (ganhar do concorrente) e retenção (não devolver o cliente). As listas de quem não voltou estão em cada pasta.',
        f'Share: doses de leite ASBIA × Alta, {per_as}, só Brasil (Market Share). Carteira: Power BI, todas as contas do Departamento, {per_a} × {per_b}.',
        {'t': 'duo', 'itens': [['Share 2025', sh25 / 0.4, pc1(sh25)], ['Share 2026', sh26 / 0.4, pc1(sh26)]], 'fmt': 'txt'},
        fontes='ASBIA × Power BI', se=dm < 0.03 and sh26 > sh25)))

    # share × carteira por estado
    up = {}
    A_ = y25.groupby(['uf', 'nome']).valor.sum(); B_ = y26.groupby(['uf', 'nome']).valor.sum()
    G = pd.concat([A_.rename('a'), B_.rename('b')], axis=1).fillna(0).reset_index()
    perd = G[(G.a > 0) & (G.b <= 0)].groupby('uf').a.sum()
    dep25 = y25.groupby('uf').valor.sum(); dep26 = y26.groupby('uf').valor.sum()
    neo26_uf = y26[y26.pasta_a == 'neo'].groupby('uf').valor.sum()
    risco = collections.Counter(c['uf'] for c in dados['contas'] if c.get('fx') == 'baixa' and c['a25'] >= 20000)
    tab_uf = []
    for u in sorted(L, key=lambda u: -L[u][2]):
        if len(tab_uf) >= 12:
            break
        tab_uf.append({'uf': u, 'nome': UFN[u], 'dl': L[u][2], 'sh25': L[u][1] / L[u][0] if L[u][0] else None, 'sh26': L[u][3] / L[u][2] if L[u][2] else None,
                       'r25': float(dep25.get(u, 0)), 'r26': float(dep26.get(u, 0)), 'perdidos': float(perd.get(u, 0)),
                       'neo': float(neo26_uf.get(u, 0)), 'risco': risco.get(u, 0), 'sem_semen': cont_uf.get(u, 0)})
    sul_sh = sum(L[u][3] for u in SUL) / sum(L[u][2] for u in SUL)
    sul_sh25 = sum(L[u][1] for u in SUL) / sum(L[u][0] for u in SUL)
    sul_r = (sum(dep26.get(u, 0) for u in SUL), sum(dep25.get(u, 0) for u in SUL))
    sul_perd = float(perd.reindex(SUL).fillna(0).sum()); tot_perd = float(perd.sum())
    mg_sh = L['MG'][3] / L['MG'][2]; mg_r = dep26.get('MG', 0) / dep25.get('MG', 1) - 1
    novos.append(('geral', card(
        'x-sul', 'oportunidade', 'O Sul é o maior espaço a conquistar, e a carteira de lá não cresce' if sul_r[0] / sul_r[1] - 1 < (y26.valor.sum() / y25.valor.sum() - 1) else 'O Sul é o maior espaço a conquistar',
        pc1(sul_sh), f'de share da Alta no leite em PR, SC e RS ({per_as}/26, era {pc1(sul_sh25)}), onde estão {pc(sul_d)} das doses de leite do país',
        f'Na carteira, o Departamento no Sul foi de {dinheiro(sul_r[1])} para {dinheiro(sul_r[0])} ({pc1(sul_r[0] / sul_r[1] - 1, True)}), contra {pc1(y26.valor.sum() / y25.valor.sum() - 1, True)} no Brasil. Contas do Sul que não voltaram levaram {dinheiro(sul_perd)} ({pc(sul_perd / tot_perd)} do que saiu no país). Em Minas, share de {pc1(mg_sh)} e carteira em {pc1(mg_r, True)}: é o modelo do que funciona.',
        'Plano do Sul em três frentes que já têm lista: municípios grandes com share baixo (aba Mercado ASBIA), fazendas que compram Neonatos e não sêmen, e as contas que não voltaram.',
        f'Share: ASBIA × Alta {per_as}, por estado (Market Share). Carteira: Power BI, Departamento, estado do cliente, {per_a} × {per_b}. Quadro completo por estado logo abaixo.',
        {'t': 'duo', 'fmt': 'txt', 'itens': [[x['nome'], x['sh26'], pc1(x['sh26'])] for x in tab_uf[:8]], 'fmt': 'txt'},
        fontes='ASBIA × Power BI', se=sul_sh < sh26 - 0.03)))

    # preço: ASBIA × efeito preço do Power BI
    pa = preco_asbia(seed, 'leite')
    pv_eu = AC.preco_volume(y25[y25.pasta_a == 'eu'], y26[y26.pasta_a == 'eu'])
    pv_tr = AC.preco_volume(y25[y25.pasta_a == 'tr'], y26[y26.pasta_a == 'tr'])
    efeito = pv_eu['preco'] + pv_tr['preco']
    novos.append(('geral', card(
        'x-preco', 'alerta', 'A Alta já é a mais barata e ainda cedeu preço', dinheiro(efeito),
        f'de efeito preço no sêmen de leite em {per_b} (Europeu {dinheiro(pv_eu["preco"])}, Tropical {dinheiro(pv_tr["preco"])}), touro a touro',
        f'Pela ASBIA, a dose de leite da Alta sai a {rs2(pa["alta"])} contra {rs2(pa["conc"])} da concorrência (jan–{mf}/26, {pc(pa["alta"] / pa["conc"] - 1, 0, True)}). Por isso a Alta tem {pc1(pa["share_q"])} das doses e só {pc1(pa["share_rs"])} do faturamento do mercado nesse período. Mesmo assim, o mesmo touro foi vendido mais barato em 2026 do que em 2025.',
        'Antes de novo desconto, mostrar ao comercial que a diferença de preço para a concorrência já é grande. Ganhar share no sexado (cartão ao lado) sobe o preço médio sem mexer na tabela.',
        f'Preço de mercado: faturamento e doses ASBIA jan–{mf}/26 (cliente final, sem PS e sem exportação); Alta no mesmo período pelo Power BI. Efeito preço: Power BI, mesmo touro e tipo, preço de {per_b} contra {per_a} × doses de {per_b}.',
        {'t': 'duo', 'itens': [['Alta', pa['alta'] / max(pa['alta'], pa['conc']), rs2(pa['alta'])], ['Concorrência', pa['conc'] / max(pa['alta'], pa['conc']), rs2(pa['conc'])]], 'fmt': 'txt'},
        fontes='ASBIA × Power BI', se=efeito < 0 and pa['alta'] < pa['conc'])))

    # sexado: ASBIA × Power BI × programas
    td = tipo_doses(seed, 'leite')
    sx_sh, cv_sh = td[1][1] / td[1][0], td[0][1] / td[0][0]
    sx_mk = td[1][0] / (td[0][0] + td[1][0])
    sm = lambda df: (df[df.linha_a.isin(['eu_sex', 'tr_sex'])].qtd.sum() / df[df.pasta_a.isin(['eu', 'tr'])].qtd.sum())
    s25_, s26_ = sm(y25), sm(y26)
    pgs = next((a for a in V['prog']['achados'] if a['id'] == 'pg-sexado'), None)
    novos.append(('geral', card(
        'x-sexado', 'oportunidade', 'O sexado é onde o mercado vai e onde a Alta é mais fraca', pc1(sx_sh),
        f'de share da Alta no sexado ({per_as}/26), contra {pc1(cv_sh)} no convencional. O sexado já é {pc1(sx_mk)} das doses de leite do mercado',
        junta(f'Na carteira, o sexado foi {pc1(s26_)} das doses de sêmen de leite da Alta em {per_b} ({pc1(s25_)} em {per_a}).',
              f'Nem nos programas ele avança: {pgs["num"]} {pgs["num_txt"]}.' if pgs else ''),
        'Sexado é a dose cara e a que cresce no mercado: cada ponto de share ali vale mais em R$. Portfólio, preço e argumento de sexado nos estados de maior volume (aba Mercado ASBIA).',
        f'Mercado: doses ASBIA {per_as}/26 por tipo de sêmen (Market Share). Carteira: Power BI, doses de Europeu e Tropical sexado ÷ todas as doses de sêmen de leite.',
        {'t': 'duo', 'itens': [['Share no sexado', sx_sh / max(sx_sh, cv_sh), pc1(sx_sh)], ['Share no convencional', cv_sh / max(sx_sh, cv_sh), pc1(cv_sh)]], 'fmt': 'txt'},
        fontes='ASBIA × Power BI', se=sx_sh < cv_sh)))

    # calendário: ASBIA (share mensal) × fim de mês (Power BI)
    cal = next((c for c in AS['leite']['cards'] if c['tag'] == 'Calendário'), None)
    fm = next((a for a in geral['achados'] if a['id'] == 'g-fimmes'), None)
    if cal and fm:
        novos.append(('geral', card(
            'x-calendario', 'pergunta', 'O mercado compra todo mês; a Alta vende no fim do mês e em picos', fm['num'],
            fm['num_txt'] + f'. E o share mensal da Alta no leite oscila de {cal["num"].replace(" a ", " a ")} ({per_as}/26)',
            'O fazendeiro insemina o ano todo. Quando a venda da Alta se concentra no fechamento e em campanhas, o mês seguinte fica fraco e a compra vai para o concorrente.',
            'Olhar com o comercial se o fechamento do mês e as campanhas estão trazendo cliente novo ou só antecipando compra; e manter visita nos meses fracos.',
            'Fim de mês: Power BI, clientes finais, doses de sêmen de leite nos 5 últimos dias de cada mês. Share mensal: INDEX ASBIA mês a mês × Power BI.',
            fontes='ASBIA × Power BI', se=True)))

    novos.append(('geral', card(
        'x-neo-porta', 'oportunidade', 'Neonatos abre a porta onde o sêmen da Alta é fraco', n_(neo_sem['baixo']),
        f'das {n_(neo_sem["n"])} fazendas que compram Neonatos e não sêmen da Alta estão em estados com share abaixo da média ({pc1(sh_br)})',
        f'Juntas, gastaram {dinheiro(neo_sem["rs_baixo"])} em Neonatos em 12 meses. Paraná, Rio Grande do Sul, Santa Catarina, Goiás e São Paulo somam {n_(sum(cont_uf.get(u, 0) for u in ("PR", "RS", "SC", "GO", "SP")))} delas.',
        'É prospecção de sêmen com a porta aberta, exatamente nos estados onde a Alta precisa ganhar share. Passar a lista (com filtro por regional) para os gestores de Europeu e Tropical.',
        f'Power BI: fazendas com Neonatos e sem Europeu/Tropical nos últimos 12 meses. Share do estado: ASBIA × Alta {per_as}/26 (Market Share).',
        {'t': 'duo', 'itens': [[UFN[u], n / max(cont_uf.values()), n_(n)] for u, n in cont_uf.most_common(6) if u], 'fmt': 'txt'},
        'neo_sem_semen' if 'neo_sem_semen' in listas else None, 'Fazendas com Neonatos e sem sêmen da Alta (R$ Neonatos 12m)',
        fontes='ASBIA × Power BI', se=neo_sem['baixo'] >= 30)))

    # ---- onde agir: microrregiões (ASBIA por município × carteira Power BI) ----
    import microrregioes as MR
    mr = MR.calcular(D, FIM, dados, share_html)
    top6 = [x for x in mr['lista'] if (x['folga'] or 0) > 0][:6]
    if top6:
        t1 = top6[0]
        novos.append(('geral', card(
            'x-micro', 'oportunidade', f'Metade do espaço de share está em {n_(mr["n50"])} microrregiões', n_(mr['n50']),
            f'microrregiões concentram metade das {n_(mr["folga_tot"])} doses de leite que a Alta ganharia com o share médio do Brasil ({pc1(mr["shBR"])}) em cada uma ({per_as}/26)',
            f'A primeira é {t1["n"]} ({t1["u"]}): {n_(t1["A"])} doses no mercado e share da Alta de {pc1(t1["sh"] or 0)}. '
            f'Nessas {n_(len(top6))} primeiras, a carteira tem {n_(sum(x["perd_n"] for x in top6))} contas que não voltaram ({dinheiro(-sum(x["perd"] for x in top6))}) '
            f'e {n_(sum(x["neo_sem"] for x in top6))} fazendas que compram Neonatos e não sêmen da Alta.',
            'Começar o plano de 2027 pelas microrregiões do topo. Na aba Mercado ASBIA, em «Onde agir», cada microrregião abre os municípios e a lista de quem visitar, com motivo, distrital e vendedor.',
            f'Mercado: INDEX ASBIA, doses de sêmen de leite mês a mês por município, {per_as}/26 (a mesma base do Market Share), somadas por microrregião (Região Geográfica Imediata do IBGE, 2017). Alta: Power BI pelo município do cliente, em 2025 e 2026 (a mesma base da carteira; a base que a Alta envia à ASBIA deixou de fora a venda à Frísia em Carambeí, PR). Folga = doses do mercado × (share do Brasil − share da microrregião), só onde o mercado tem {n_(mr["lim"])} doses ou mais. Carteira: Power BI, Departamento, pelo município do cliente casado com a tabela do IBGE (ficaram sem casar {n_(mr["contas_sem_casar"])} contas, {dinheiro(mr["rs_sem_casar"])} de {per_b}). Só doses: a ASBIA não publica R$ por município.',
            {'t': 'duo', 'fmt': 'txt', 'itens': [[x['n'] + ' (' + x['u'] + ')', x['folga'] / top6[0]['folga'], n_(x['folga']) + ' doses'] for x in top6]},
            fontes='ASBIA × Power BI', se=mr['n50'] > 0)))
    _micro = mr

    # ---- aplica a regra se= e coloca os cartões nas abas ----
    cruz = []
    for vid, c in novos:
        if not c.pop('_se'):
            fora.append(V[vid]['nome'] + ': ' + c['titulo']); continue
        if vid == 'geral':
            cruz.append(c)
        else:
            V[vid].setdefault('extra', []).append(c)
    geral['cruzamentos'] = cruz
    geral['tabela_uf'] = tab_uf
    neo['tabela_uf'] = tab_neo
    neo['periodo_dash'] = per_n
    neo['conf_dash'] = conf
    neo['perguntas'] = neo.get('perguntas', []) + [p for p, dep in [
        ('O colostro tem espaço para subir preço de novo em 2027, ou o volume já está respondendo?', 'neo-kg'),
        ('Qual é o plano de Neonatos para o Sul, que compra 40% do sêmen de leite do país?', 'neo-asbia-leite'),
        ('Quem vende o SOS Beef na estação de monta: o mesmo time do sêmen de corte?', 'neo-asbia-corte')]
        if any(c['id'] == dep for c in V['neo'].get('extra', []))]
    geral['perguntas'] = geral.get('perguntas', []) + [p for p, dep in [
        ('Qual é a meta de share e a meta de retenção de cada regional para 2027?', 'x-mercado'),
        ('O que Minas faz que o Sul não faz?', 'x-sul')] if any(c['id'] == dep for c in cruz)]

    # manchetes que juntam as fontes
    vivos = {c['id']: c for c in cruz + V['neo'].get('extra', [])}
    if 'x-mercado' in vivos:
        geral['manchete'] += f' No mercado ASBIA, o share da Alta no leite foi de {pc1(sh25)} para {pc1(sh26)} com o mercado parado; o maior espaço é o Sul ({pc1(sul_sh)}).'
    if 'neo-kg' in vivos and 'neo-asbia-leite' in vivos:
        neo['manchete'] = junta(neo['manchete'], f'Nas bases dos dashs, o colostro cresceu no preço, não no volume (kg {vivos["neo-kg"]["num"]}), e o Sul, com {pc(sul_d)} do sêmen de leite do país, levou só {pc(sul_c)} do colostro.')
    dados['meta'].update({'asbia': AS.get('fonte'), 'colostro': colostro_html.split('/')[-1], 'altalyte': lyte_html.split('/')[-1]})

    # aba Mercado ASBIA (cartões do achados_asbia.py, leite e corte)
    ach['visoes'].insert(len(ach['visoes']), {
        'id': 'asbia', 'nome': 'Mercado ASBIA', 'publico': 'Gestores e coordenadores', 'cor': 'asbia',
        'share': {'leite': [sh25, sh26], 'corte': [sum(v[1] for v in C.values()) / sum(v[0] for v in C.values()), dc and sum(v[3] for v in C.values()) / dc]},
        'mes': md, 'mes_fat': mf, 'fonte': AS.get('fonte'), 'leite': AS['leite']['cards'], 'corte': AS['corte']['cards'],
        'manchete': '', 'achados': [], 'perguntas': [], 'micro': _micro})
    n_novos = len(cruz) + len(V['neo'].get('extra', []))
    ach['n_achados'] += n_novos
    ach['n_asbia'] = len(AS['leite']['cards']) + len(AS['corte']['cards'])
    ach['contas_listas'] = sorted(set(ach['contas_listas']))
    return {'conf_dash': conf, 'novos': n_novos}


def junta(*partes):
    return ' '.join(p for p in partes if p)
