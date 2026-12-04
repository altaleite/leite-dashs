"""Achados da Inteligência de Mercado: o que a IA aprendeu, por pasta e no geral.

Chamado pelo motor.py depois de montar a base. Tudo é calculado a partir das linhas
oficiais do Departamento (mesmo classificador do Painel). Os textos são montados aqui,
junto com os números, para que cada frase do dash tenha um número conferível por trás.

Comparação padrão: jan–<mês de fechamento> de 2026 contra o mesmo período de 2025.
Listas nominativas: só contas de fazenda (Cliente final e Cooperativa).
"""
import numpy as np
import pandas as pd

PASTAS = ['eu', 'tr', 'neo', 'pr', 'rt']
NOME = {'eu': 'Leite Europeu', 'tr': 'Leite Tropical', 'neo': 'Neonatos', 'rt': 'Reprodução & Transição', 'pr': 'Pecuária de Precisão'}
SEMEN = ['eu', 'tr']
MAX_LISTA = 400


# ---------- formatação pt-BR ----------
def n_(x):
    return f'{int(round(x)):,}'.replace(',', '.')


def mi(x, casas=2):
    s = f'{abs(x) / 1e6:,.{casas}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
    return ('−' if x < 0 else '') + 'R$ ' + s + ' mi'


def mil(x):
    return ('−' if x < 0 else '') + 'R$ ' + n_(abs(x) / 1000) + ' mil'


def rs(x, casas=2):
    s = f'{x:,.{casas}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
    return 'R$ ' + s


def pc(x, casas=0, sinal=False):
    v = x * 100
    s = f'{abs(v):.{casas}f}'.replace('.', ',') + '%'
    if sinal:
        return ('+' if v >= 0 else '−') + s
    return ('−' if v < 0 else '') + s


def dinheiro(x):
    return mi(x) if abs(x) >= 1e6 else mil(x)


MES = ['', 'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']


def card(id_, tag, titulo, num, num_txt, porque, acao, como, viz=None, lista=None, lista_txt=None, forca='alta', se=True):
    """se=False: o achado deixou de ser verdade neste fechamento e sai da tela."""
    return {'id': id_, 'tag': tag, 'titulo': titulo, 'num': num, 'num_txt': num_txt, 'porque': porque, 'acao': acao,
            'como': como, 'viz': viz, 'lista': lista, 'lista_txt': lista_txt, 'forca': forca, '_se': bool(se)}


def junta(*partes):
    """Junta só as frases que valem neste fechamento."""
    return ' '.join(p for p in partes if p)


def cresc(x, casas=0):
    return ('cresceu ' if x >= 0 else 'caiu ') + pc(abs(x), casas)


# ---------- cálculos de apoio ----------
def ponte(a, b):
    """Ponte de receita por conta: perdidos, novos, cresceram, caíram."""
    A = a.groupby('nome').valor.sum(); B = b.groupby('nome').valor.sum()
    df = pd.concat([A.rename('a'), B.rename('b')], axis=1).fillna(0)
    lost = df[(df.a > 0) & (df.b <= 0)]; new = df[(df.a <= 0) & (df.b > 0)]
    ret = df[(df.a > 0) & (df.b > 0)]; up = ret[ret.b > ret.a]; dn = ret[ret.b <= ret.a]
    resto = float(df.b.sum() - df.a.sum() - (-lost.a.sum() + new.b.sum() + (up.b - up.a).sum() + (dn.b - dn.a).sum()))
    return {'a': float(df.a.sum()), 'b': float(df.b.sum()),
            'perdidos_n': int(len(lost)), 'perdidos': -float(lost.a.sum()),
            'novos_n': int(len(new)), 'novos': float(new.b.sum()),
            'cresceram_n': int(len(up)), 'cresceram': float((up.b - up.a).sum()),
            'cairam_n': int(len(dn)), 'cairam': float((dn.b - dn.a).sum()), 'ajuste': resto,
            'meio_n': int(((ret.b < 0.5 * ret.a)).sum()), 'meio': float((ret.b - ret.a)[ret.b < 0.5 * ret.a].sum())}


def viz_ponte(p):
    return {'t': 'ponte', 'a': p['a'], 'b': p['b'], 'itens': [
        ['Não voltaram', p['perdidos'], n_(p['perdidos_n']) + ' contas'],
        ['Contas novas', p['novos'], n_(p['novos_n']) + ' contas'],
        ['Compraram mais', p['cresceram'], n_(p['cresceram_n']) + ' contas'],
        ['Compraram menos', p['cairam'] + p['ajuste'], n_(p['cairam_n']) + ' contas']]}


def preco_volume(a, b):
    ga = a.groupby(['raca', 'linha_a']).agg(q=('qtd', 'sum'), v=('valor', 'sum'))
    gb = b.groupby(['raca', 'linha_a']).agg(q=('qtd', 'sum'), v=('valor', 'sum'))
    g = ga.join(gb, lsuffix='25', rsuffix='26', how='outer').fillna(0)
    Q25, Q26, V25, V26 = g.q25.sum(), g.q26.sum(), g.v25.sum(), g.v26.sum()
    vol = (Q26 - Q25) * V25 / Q25
    g['p25'] = g.v25 / g.q25.replace(0, np.nan); g['p26'] = g.v26 / g.q26.replace(0, np.nan)
    preco = float(((g.p26 - g.p25) * g.q26).fillna(0).sum())
    return {'q25': float(Q25), 'q26': float(Q26), 'pm25': float(V25 / Q25), 'pm26': float(V26 / Q26),
            'dv': float(V26 - V25), 'vol': float(vol), 'preco': preco, 'mix': float(V26 - V25 - vol - preco)}


def fim_de_mes(b, linhas):
    """Clientes finais: participação dos 5 últimos dias e preço do mesmo touro nesses dias."""
    z = b[(b.tipo == 'Cliente final') & (b.qtd > 0) & b.linha_a.isin(linhas)].copy()
    z['ult'] = (z.d.dt.days_in_month - z.d.dt.day) < 5
    a = z[z.ult]; r = z[~z.ult]
    pr = r.groupby('produto').valor.sum() / r.groupby('produto').qtd.sum()
    pa = a.groupby('produto').agg(q=('qtd', 'sum'), v=('valor', 'sum'))
    pa = pa[pa.index.isin(pr.index)]
    esperado = float((pa.q * pr.reindex(pa.index)).sum())
    return {'share_doses': float(a.qtd.sum() / z.qtd.sum()), 'razao': float(pa.v.sum() / esperado) if esperado else 1.0,
            'desconto': float(esperado - pa.v.sum()), 'doses_fim': float(a.qtd.sum())}


def dispersao(b, linha, min_doses=2000):
    z = b[(b.linha_a == linha) & (b.qtd > 0)].copy(); z['pu'] = z.valor / z.qtd
    rows = []
    for t, g in z.groupby('produto'):
        q = g.qtd.sum()
        if q < min_doses or len(g) < 10: continue
        rows.append((t, float(q), float(g.pu.quantile(.1)), float(g.pu.quantile(.9)), float(g.valor.sum() / q)))
    df = pd.DataFrame(rows, columns=['touro', 'q', 'p10', 'p90', 'pm'])
    df['r'] = df.p90 / df.p10
    return df.sort_values('q', ascending=False)


def lista_contas(serie, contas_ok, extra=None):
    s = serie[serie.index.isin(contas_ok)].sort_values(ascending=False)
    out = []
    for n, v in s.head(MAX_LISTA).items():
        out.append([n, int(round(v))] + ([extra.get(n, '')] if extra is not None else []))
    return out


def calcular(D, FIM, prog_contas, dados):
    """D: linhas do Departamento com d, valor, qtd, produto, raca, linha_a, pasta_a, nome, tipo, uf."""
    ini25, fim25 = pd.Timestamp('2025-01-01'), pd.Timestamp(f'2025-{FIM:%m-%d}')
    y25 = D[(D.d >= ini25) & (D.d <= fim25)]
    y26 = D[(D.d >= '2026-01-01') & (D.d <= FIM)]
    contas = {c['n']: c for c in dados['contas']}
    fazendas = set(contas)
    F = D[D.nome.isin(fazendas)]
    f25 = F[(F.d >= ini25) & (F.d <= fim25)]; f26 = F[(F.d >= '2026-01-01') & (F.d <= FIM)]
    ini12 = pd.Timestamp(dados['meta']['janela12'][0])
    f12 = F[F.d >= ini12]
    of = dados['oficial']
    listas = {}
    per = {'a': f'jan–{MES[FIM.month][:3]}/2025', 'b': f'jan–{MES[FIM.month][:3]}/2026'}

    # ===== retenção (fazendas): por meses com compra e por linhas =====
    c25 = f25[f25.valor > 0]
    m25 = c25.groupby('nome').d.apply(lambda s: s.dt.month.nunique())
    l25 = c25.groupby('nome').linha_a.nunique()
    volta = set(f26[f26.valor > 0].nome)
    T = pd.DataFrame({'m': m25, 'l': l25}); T['v'] = T.index.isin(volta)
    faixas_m = [(1, 1, '1 mês'), (2, 2, '2 meses'), (3, 4, '3–4 meses'), (5, 6, '5–6 meses'), (7, 12, '7 ou mais')]
    ret_m = [[r, float(T[(T.m >= a) & (T.m <= b)].v.mean()), n_(((T.m >= a) & (T.m <= b)).sum()) + ' fazendas'] for a, b, r in faixas_m]
    faixas_l = [(1, 1, '1 linha'), (2, 2, '2 linhas'), (3, 3, '3 linhas'), (4, 99, '4 ou mais')]
    ret_l = [[r, float(T[(T.l >= a) & (T.l <= b)].v.mean()), n_(((T.l >= a) & (T.l <= b)).sum()) + ' fazendas'] for a, b, r in faixas_l]
    sem25 = set(c25[c25.pasta_a.isin(SEMEN)].nome); neo25 = set(c25[c25.pasta_a == 'neo'].nome)
    so_sem = T[T.index.isin(sem25) & ~T.index.isin(neo25)]; sem_neo = T[T.index.isin(sem25) & T.index.isin(neo25)]

    # perdidos com 1 mês de compra (todas as contas, ponte geral)
    pg = ponte(y25, y26)
    A = y25.groupby('nome').valor.sum(); B = y26.groupby('nome').valor.sum()
    G = pd.concat([A.rename('a'), B.rename('b')], axis=1).fillna(0)
    lost = G[(G.a > 0) & (G.b <= 0)]
    mm = y25[y25.valor > 0].groupby('nome').d.apply(lambda s: s.dt.month.nunique())
    lost1 = lost[mm.reindex(lost.index) == 1]

    # segunda compra: fazendas que entraram nos últimos 6 meses e ainda têm 1 mês de compra
    ini6 = FIM - pd.DateOffset(months=6)
    seg = {n: c['v12'] for n, c in contas.items() if c['pr1'] and pd.Timestamp(c['pr1']) > ini6 and c['m12'] == 1}
    listas['segunda'] = lista_contas(pd.Series(seg, dtype=float), fazendas); n_seg = len(seg)
    # novos 1º semestre 2025: linhas nos primeiros 90 dias x volta em 2026
    prim = F[F.valor > 0].groupby('nome').d.min()
    nh = prim[(prim >= ini25) & (prim < '2025-07-01')]
    g = F[F.nome.isin(nh.index) & (F.valor > 0)].join(nh.rename('p1'), on='nome')
    g90 = g[g.d <= g.p1 + pd.Timedelta(days=90)]
    nl90 = g90.groupby('nome').linha_a.nunique()
    fp = g.sort_values('d').groupby('nome').pasta_a.first()
    N = pd.DataFrame({'nl': nl90, 'fp': fp}); N['v'] = N.index.isin(volta)
    novos_l = [[r, float(N[(N.nl >= a) & (N.nl <= b)].v.mean()), n_(((N.nl >= a) & (N.nl <= b)).sum()) + ' fazendas'] for a, b, r in [(1, 1, '1 linha'), (2, 2, '2 linhas'), (3, 99, '3 ou mais')]]
    novos_p = {p: (float(N[N.fp == p].v.mean()), int((N.fp == p).sum())) for p in PASTAS if (N.fp == p).sum() >= 30}

    # queda silenciosa (fazendas), geral e por pasta
    def queda(a, b):
        A = a.groupby('nome').valor.sum(); B = b.groupby('nome').valor.sum()
        X = pd.concat([A.rename('a'), B.rename('b')], axis=1).fillna(0)
        X = X[(X.a > 0) & (X.b > 0) & (X.b < 0.5 * X.a)]
        return X
    Q = queda(f25, f26)
    listas['queda'] = lista_contas((Q.a - Q.b), fazendas)

    # fim de mês (sêmen, clientes finais)
    fm_eu = fim_de_mes(y26, ['eu_conv']); fm_tr = fim_de_mes(y26, ['tr_conv'])
    fm_all = fim_de_mes(y26, ['eu_conv', 'eu_sex', 'tr_conv', 'tr_sex'])
    fm_sex = fim_de_mes(y26, ['eu_sex', 'tr_sex'])

    # sazonalidade por pasta (participação de cada mês no ano)
    def saz(p):
        s = D[(D.pasta_a == p) & (D.d >= ini25) & (D.d <= FIM)]
        t = s.groupby([s.d.dt.year, s.d.dt.month]).valor.sum().unstack(0).fillna(0)
        return {y: (t[y] / t[y].sum()) for y in t.columns}

    # concentração
    def conc(p):
        v = y26[y26.pasta_a == p].groupby('nome').valor.sum(); v = v[v > 0].sort_values(ascending=False)
        k = max(1, int(len(v) * 0.1))
        return {'contas': int(len(v)), 'top10': float(v.head(k).sum() / v.sum()), 'top20': float(v.head(20).sum() / v.sum()), 'k': k}

    # perdidos por pasta (fazendas): compraram a pasta em 2025 e nada da pasta em 2026
    def perdidos_pasta(p):
        a = f25[f25.pasta_a == p].groupby('nome').valor.sum(); b = f26[f26.pasta_a == p].groupby('nome').valor.sum()
        a = a[a > 0]; x = a[~a.index.isin(b[b > 0].index)]
        return x

    visoes = []

    # ================= VISÃO GERAL =================
    tot25, tot26 = of['total2025'], of['total2026']
    giro = -pg['perdidos'] + pg['novos']
    sem26 = of['2026']['eu'] + of['2026']['tr']
    geral = {'id': 'geral', 'nome': 'Visão geral', 'publico': 'Gerente geral do Leite', 'cor': 'geral',
             'r25': tot25, 'r26': tot26,
             'manchete': f'O Leite {"cresceu" if tot26 >= tot25 else "caiu"} {dinheiro(abs(tot26 - tot25))} ({pc(tot26 / tot25 - 1, 1, True)}), e por baixo desse número {dinheiro(giro)} trocaram de mão: '
                         f'{n_(pg["perdidos_n"])} contas não voltaram e {n_(pg["novos_n"])} entraram. Sêmen é {pc(sem26 / tot26)} do faturamento.',
             'ponte': viz_ponte(pg), 'achados': [], 'perguntas': []}
    A_ = geral['achados']
    novo_volta_menos = ret_m[0][1] < ret_m[-1][1]
    tit_giro = (f'Para cada R$ 1 que cresceu, R$ {(-pg["perdidos"] / (tot26 - tot25)):.1f} saíram pela porta'.replace('.', ',') if tot26 - tot25 > 0
                else f'O Leite perdeu {dinheiro(-pg["perdidos"])} com contas que não voltaram')
    A_.append(card('g-giro', 'alerta', tit_giro,
                   dinheiro(-pg['perdidos']), f'em compras de {per["a"]} de contas que não compraram nada em {per["b"]}',
                   junta(f'A variação líquida de {dinheiro(tot26 - tot25)} esconde um giro grande. {n_(pg["perdidos_n"])} contas que compraram em 2025 não voltaram '
                         f'({dinheiro(-pg["perdidos"])}), e a reposição veio de {n_(pg["novos_n"])} contas novas ({dinheiro(pg["novos"])}).',
                         'E cliente novo volta menos que cliente antigo (veja a segunda compra).' if novo_volta_menos else ''),
                   'Tratar retenção como meta própria, ao lado da meta de faturamento: acompanhar por carteira quanto do R$ do ano anterior voltou a comprar.',
                   f'Ponte por conta: soma de cada conta em {per["a"]} contra {per["b"]}, todas as contas do Departamento (mesma base do Painel). O gráfico está no topo da página.',
                   se=-pg['perdidos'] >= 0.05 * tot25))
    share1 = -lost1.a.sum() / pg['perdidos'] if pg['perdidos'] else 0
    A_.append(card('g-segunda', 'aprendizado', 'A segunda compra decide o cliente',
                   pc(ret_m[0][1]), 'das fazendas que compraram em só 1 mês de 2025 voltaram em 2026',
                   f'Quem comprou em 2 meses voltou {pc(ret_m[1][1])}; em 5 a 6 meses, {pc(ret_m[3][1])}; em 7 ou mais, {pc(ret_m[4][1])}. '
                   f'Das contas que não voltaram, {n_(len(lost1))} tinham comprado em um único mês: {dinheiro(lost1.a.sum())}, {pc(share1)} de todo o R$ perdido.',
                   f'Criar uma rotina de "segunda compra" nos primeiros 90 dias do cliente novo. Hoje há {n_(n_seg)} fazendas que entraram nos últimos 6 meses e ainda compraram em um mês só.',
                   'Fazendas (Cliente final e Cooperativa) que compraram em 2025: volta = qualquer compra em 2026 até o fechamento.',
                   {'t': 'curva', 'itens': ret_m, 'rot': 'voltaram em 2026'}, 'segunda', 'Fazendas novas com uma compra só (últimos 6 meses)',
                   se=ret_m[-1][1] - ret_m[0][1] >= 0.15))
    sobe_l = all(ret_l[i + 1][1] > ret_l[i][1] for i in range(len(ret_l) - 1))
    A_.append(card('g-ancora', 'aprendizado', 'Cada linha a mais prende o cliente' if sobe_l else 'Quem compra mais linhas volta mais',
                   pc(ret_l[3][1]), 'das fazendas com 4 ou mais linhas voltaram, contra ' + pc(ret_l[0][1]) + ' das que compram 1 linha',
                   junta(f'Fazenda que compra só sêmen voltou {pc(so_sem.v.mean())} ({n_(len(so_sem))} fazendas). A que compra sêmen e Neonatos voltou {pc(sem_neo.v.mean())} '
                         f'({n_(len(sem_neo))} fazendas).', 'Não prova causa, mas o padrão se repete em todas as faixas de linhas.' if sobe_l else 'Não prova causa.'),
                   'Usar Neonatos e R&T como porta de fidelização do sêmen: a pergunta na visita deixa de ser "quantas doses" e passa a ser "o que mais a fazenda resolve com a Alta".',
                   'Fazendas que compraram em 2025, agrupadas pelo número de linhas de produto compradas em 2025.',
                   {'t': 'curva', 'itens': ret_l, 'rot': 'voltaram em 2026'}, se=ret_l[-1][1] - ret_l[0][1] >= 0.10))
    perd_faz = float(lost[lost.index.isin(fazendas)].a.sum()); qx = float((Q.a - Q.b).sum())
    rz_q = qx / perd_faz if perd_faz else 0
    A_.append(card('g-queda', 'alerta', 'A perda que ninguém vê: quem continua comprando, mas pela metade',
                   dinheiro(-(Q.a - Q.b).sum()), f'de {n_(len(Q))} fazendas que seguem ativas, mas compraram menos da metade de 2025',
                   'Essas fazendas não aparecem como "perdidas" em nenhum relatório, porque continuam comprando. ' +
                   ('Só que o buraco que deixam é quase do tamanho do que sai com as fazendas que pararam de vez.' if rz_q >= 0.7
                    else f'O buraco que deixam equivale a {pc(rz_q)} do que sai com as fazendas que pararam de vez ({dinheiro(perd_faz)}).'),
                   'Olhar a lista por carteira e entender o motivo: troca de fornecedor em parte do rebanho, preço, crise da fazenda ou mudança de manejo.',
                   f'Fazendas com compra nos dois períodos e {per["b"]} abaixo de 50% de {per["a"]}.',
                   None, 'queda', 'Fazendas que compraram menos da metade', se=len(Q) > 0 and rz_q >= 0.2))
    A_.append(card('g-fimmes', 'pergunta', 'O fechamento do mês está comprando volume com preço?',
                   pc(fm_all['share_doses']), 'das doses de sêmen para clientes finais saem nos 5 últimos dias do mês',
                   junta('Se as vendas fossem distribuídas, esses 5 dias teriam cerca de 16% das doses.',
                         (f'No convencional, o mesmo touro sai {pc(1 - fm_eu["razao"])} mais barato no fim do mês no Europeu '
                          f'e {pc(1 - fm_tr["razao"])} no Tropical: {dinheiro(fm_eu["desconto"] + fm_tr["desconto"])} a menos em {per["b"]}.') if fm_eu['razao'] < 1 and fm_tr['razao'] < 1
                         else f'No convencional, o mesmo touro sai {pc(fm_eu["razao"] - 1, 0, True)} no Europeu e {pc(fm_tr["razao"] - 1, 0, True)} no Tropical em relação ao resto do mês.',
                         f'No sexado a diferença é de {pc(fm_sex["razao"] - 1, 1, True)}.'),
                   'Discutir com os gerentes se a pressa de fechar o mês está virando desconto. Uma meta que não dependa só do último dia pode proteger o preço.',
                   'Clientes finais, linhas de sêmen. Preço comparado touro a touro: o que foi vendido nos 5 últimos dias contra o preço médio do mesmo touro no resto do mês.',
                   {'t': 'duo', 'var': True, 'd': 1, 'itens': [['Europeu convencional', fm_eu['razao'] - 1, ''], ['Tropical convencional', fm_tr['razao'] - 1, ''],
                                          ['Sexado', fm_sex['razao'] - 1, '']]}, forca='média',
                   se=fm_all['share_doses'] >= 0.25 and min(fm_eu['razao'], fm_tr['razao']) <= 0.97))

    # ================= PASTAS =================
    pastas_info = {}
    for p in PASTAS:
        a = y25[y25.pasta_a == p]; b = y26[y26.pasta_a == p]
        pp = ponte(a, b)
        pastas_info[p] = pp
        v = {'id': p, 'nome': NOME[p], 'publico': 'Gestor da pasta ' + NOME[p], 'cor': p,
             'r25': of['2025'][p], 'r26': of['2026'][p], 'ponte': viz_ponte(pp), 'achados': [], 'perguntas': []}
        x = perdidos_pasta(p)
        listas['perdidos_' + p] = lista_contas(x, fazendas)
        Qp = queda(f25[f25.pasta_a == p], f26[f26.pasta_a == p])
        listas['queda_' + p] = lista_contas(Qp.a - Qp.b, fazendas)
        v['_perdidos'] = (len(x), float(x.sum())); v['_queda'] = (len(Qp), float((Qp.a - Qp.b).sum()))
        visoes.append(v)
    V = {v['id']: v for v in visoes}

    def card_perdidos(p):
        n, s = V[p]['_perdidos']; nq, sq = V[p]['_queda']
        return card(p + '-perdidos', 'alerta', 'Quem saiu e quem encolheu, com nome',
                    n_(n), f'fazendas compraram {NOME[p]} em {per["a"]} e nada em {per["b"]}',
                    f'Elas somavam {dinheiro(s)} em 2025. Outras {n_(nq)} fazendas seguem comprando, mas menos da metade ({dinheiro(-sq)}).',
                    'Começar pelas maiores. A lista já vem ordenada pelo valor de 2025 e mostra distrital, regional e vendedor.',
                    f'Fazendas (Cliente final e Cooperativa), linhas da pasta {NOME[p]}, {per["a"]} contra {per["b"]}.',
                    None, 'perdidos_' + p, f'Fazendas que pararam de comprar {NOME[p]}', se=n > 0)

    def card_conc(p):
        c = conc(p)
        return card(p + '-conc', 'aprendizado', 'Poucas fazendas carregam a pasta',
                    pc(c['top10']), f'do faturamento de {per["b"]} vem de {n_(c["k"])} fazendas (10% das {n_(c["contas"])} contas)',
                    f'As 20 maiores contas sozinhas somam {pc(c["top20"])}. Perder uma delas pesa mais que perder centenas de pequenas.',
                    'Tratar as maiores como contas-chave: plano por conta, visita do gestor da pasta e alerta cedo quando o intervalo de compra passar do normal.',
                    f'Todas as contas da pasta em {per["b"]}, ordenadas por faturamento.', None, forca='alta', se=c['top10'] >= 0.4)

    def card_saz(p, titulo=None):
        s = saz(p); a = s.get(2025); b = s.get(2026)
        top = a.nlargest(3) if a is not None else None
        itens = [[MES[m][:3], float(b.get(m, 0)) if b is not None else 0, pc(float(b.get(m, 0)) if b is not None else 0)] for m in range(1, FIM.month + 1)]
        tb = b.nlargest(2)
        if titulo and not all(m <= 3 for m in tb.index): titulo = None   # título só vale se os picos forem no 1º trimestre
        return card(p + '-saz', 'aprendizado', titulo or 'O calendário de compra da pasta',
                    pc(tb.sum()), f'do ano saiu em {MES[tb.index[0]]} e {MES[tb.index[1]]} de 2026',
                    f'Em 2025 os meses mais fortes foram {", ".join(MES[m] for m in top.index)}. Saber quando o cliente compra ajuda a chegar antes do concorrente.',
                    'Montar a agenda de visitas e campanhas um mês antes dos picos, e não no pico.',
                    'Participação de cada mês no total do ano, todas as contas da pasta.',
                    {'t': 'meses', 'itens': itens}, se=FIM.month >= 6 and tb.sum() >= 2.2 / FIM.month)

    # ---------- Europeu ----------
    eu = V['eu']; pv = preco_volume(y25[y25.pasta_a == 'eu'], y26[y26.pasta_a == 'eu'])
    ho25 = y25[(y25.linha_a == 'eu_conv') & (y25.raca == 'HO') & (y25.qtd > 0)]; ho26 = y26[(y26.linha_a == 'eu_conv') & (y26.raca == 'HO') & (y26.qtd > 0)]
    def barato(z): return float(z[(z.valor / z.qtd) <= 15].qtd.sum() / z.qtd.sum())
    ho25n = y25[(y25.linha_a == 'eu_conv') & (y25.raca == 'HO')]; ho26n = y26[(y26.linha_a == 'eu_conv') & (y26.raca == 'HO')]
    tq = ho26n.groupby('produto').agg(q=('qtd', 'sum'), v=('valor', 'sum'))
    tq['p'] = tq.v / tq.q
    lider = tq.sort_values('q', ascending=False).index[0]
    lid25 = float(ho25n[ho25n.produto == lider].qtd.sum())
    sem_lider = ho26n[ho26n.produto != lider]
    p_sem = float(sem_lider.valor.sum() / sem_lider.qtd.sum()); p_ho25 = float(ho25n.valor.sum() / ho25n.qtd.sum())
    # quem comprou o touro líder em 2026 e já comprava HO convencional em 2025
    comp_lider = set(ho26[ho26.produto == lider].nome) & fazendas
    ja = comp_lider & set(ho25.nome)
    eu['manchete'] = (f'O Europeu vendeu {pc(pv["q26"] / pv["q25"] - 1, 1, True)} em doses, ' +
                      (f'mas o R$ por dose caiu de {rs(pv["pm25"])} para {rs(pv["pm26"])}. ' if pv['pm26'] < pv['pm25'] else f'e o R$ por dose foi de {rs(pv["pm25"])} para {rs(pv["pm26"])}. ') +
                      f'O volume {"trouxe" if pv["vol"] >= 0 else "tirou"} {dinheiro(abs(pv["vol"]))} e o preço {"levou" if pv["preco"] < 0 else "trouxe"} {dinheiro(abs(pv["preco"]))}.')
    tit_pv = lambda x: ('Crescemos em doses e devolvemos quase tudo no preço' if x['vol'] > 0 and -x['preco'] >= 0.6 * x['vol']
                        else 'Parte do que ganhamos em doses voltou no preço' if x['vol'] > 0 else 'Menos doses e preço em queda')
    mix_txt = lambda x: (f'O mix (raça e sexado) quase não mudou ({dinheiro(x["mix"])}).' if abs(x['mix']) < 0.25 * abs(x['preco'])
                         else f'O mix (raça e sexado) {"ajudou" if x["mix"] > 0 else "pesou"}: {dinheiro(x["mix"])}.')
    eu['achados'] += [
        card('eu-preco', 'alerta', tit_pv(pv),
             dinheiro(pv['preco']), 'de efeito preço no Europeu, touro a touro, contra ' + dinheiro(pv['vol']) + ' de efeito volume',
             f'Doses: {n_(pv["q25"])} → {n_(pv["q26"])}. R$ por dose: {rs(pv["pm25"])} → {rs(pv["pm26"])}. ' + mix_txt(pv),
             'Separar a meta da pasta em volume e preço médio, e acompanhar o preço por touro, não só o total.',
             'Decomposição do ΔR$ em volume (doses a preço de 2025), preço (variação de preço dentro de cada raça e linha) e mix (resto).',
             {'t': 'ponte_pv', 'itens': [['Volume', pv['vol']], ['Preço', pv['preco']], ['Mix', pv['mix']]], 'a': pv['q25'] * pv['pm25'], 'b': pv['q26'] * pv['pm26']},
             se=pv['preco'] < -0.01 * pv['q25'] * pv['pm25']),
        card('eu-lider', 'pergunta', f'Um touro mudou o preço do Holandês convencional: {lider.title()}',
             n_(tq.loc[lider, 'q']), f'doses de {lider.title()} em {per["b"]} a {rs(tq.loc[lider, "p"])} por dose ({n_(lid25)} em {per["a"]})',
             f'As doses de Holandês convencional a até R$ 15 passaram de {pc(barato(ho25))} para {pc(barato(ho26))} do total. Sem esse touro, o preço médio do Holandês convencional foi {rs(p_sem)} '
             f'(era {rs(p_ho25)} em 2025). Das {n_(len(comp_lider))} fazendas que compraram esse touro, {n_(len(ja))} já compravam Holandês convencional em 2025.',
             'Decidir se o touro de entrada está abrindo cliente novo ou ocupando o lugar de doses mais caras. A lista dessas fazendas responde em uma conversa de carteira.',
             'Holandês convencional, todas as contas. Preço = R$ ÷ doses de cada linha de venda.',
             {'t': 'duo', 'itens': [['Até R$ 15 em 2025', barato(ho25), pc(barato(ho25))], ['Até R$ 15 em 2026', barato(ho26), pc(barato(ho26))]]}, forca='média',
             se=barato(ho26) - barato(ho25) >= 0.05 and float(tq.loc[lider, 'p']) <= 15),
    ]
    listas['eu_lider'] = lista_contas(f26[(f26.produto == lider) & f26.nome.isin(ja)].groupby('nome').qtd.sum(), fazendas)
    eu['achados'][-1]['lista'] = 'eu_lider'; eu['achados'][-1]['lista_txt'] = f'Fazendas que já compravam Holandês convencional e levaram {lider.title()} (doses)'
    # sexado parado
    E = D[(D.pasta_a == 'eu') & (D.d >= ini25) & (D.d <= FIM)].copy(); E['tri'] = E.d.dt.to_period('Q')
    sx = E.groupby(['tri', 'linha_a']).qtd.sum().unstack().fillna(0); sx = (sx['eu_sex'] / sx.sum(1))
    cria_sex = dados['programas']['cria']['pen'].get('eu_sex', 0); cria_par = dados['programas']['cria_pares']['pen'].get('eu_sex', 0)
    conv_so = {n for n, c in contas.items() if 'eu_conv' in c['l12'] and 'eu_sex' not in c['la'] and c['vp'].get('eu', 0) >= 10000}
    listas['eu_sexado'] = lista_contas(pd.Series({n: contas[n]['vp'].get('eu', 0) for n in conv_so}, dtype=float), fazendas)
    sx_parado = float(sx.iloc[-4:].mean()) <= float(sx.iloc[:4].mean()) + 0.02
    eu['achados'].append(card('eu-sexado', 'oportunidade', 'O sexado não ganhou espaço desde 2025',
                              pc(float(sx.iloc[-1]), 0), f'das doses do Europeu foram sexadas no último trimestre (variou entre {pc(float(sx.min()))} e {pc(float(sx.max()))} desde 2025)',
                              junta('O sexado é onde está o maior R$ por dose da pasta, e a participação não cresceu.',
                                    f'Até no Alta CRIA a penetração de sexado é {pc(cria_sex)}, abaixo dos pares fora do programa ({pc(cria_par)}).' if cria_sex < cria_par else '',
                                    f'Há {n_(len(conv_so))} fazendas com {mil(10000)} ou mais em Europeu nos últimos 12 meses que nunca compraram sexado.'),
                              'Uma campanha de sexado para novilhas nessas fazendas é a alavanca de preço mais direta da pasta.',
                              'Participação do sexado nas doses do Europeu por trimestre, todas as contas. Lista: fazendas com Europeu convencional nos últimos 12 meses, sem sexado em nenhum momento.',
                              {'t': 'meses', 'itens': [[str(t).replace('Q', 'T'), float(v), pc(float(v))] for t, v in sx.items()]}, 'eu_sexado', 'Fazendas de Europeu que nunca compraram sexado (R$ Europeu 12m)',
                              se=sx_parado and len(conv_so) > 0))
    dsp = dispersao(y26, 'eu_conv')
    eu['achados'].append(card('eu-dispersao', 'pergunta', 'O mesmo touro, preços muito diferentes',
                              f'{dsp.r.median():.1f}x'.replace('.', ','), 'é a distância típica entre o preço alto e o baixo do mesmo touro convencional (90% contra 10% das vendas)',
                              'Exemplos de 2026: ' + '; '.join(f'{r.touro.title()} de {rs(r.p10, 0)} a {rs(r.p90, 0)}' for r in dsp.head(3).itertuples()) + '.',
                              'Ter uma faixa de preço por touro e por tipo de cliente. O desconto passa a ser decisão, e não costume.',
                              f'Touros de Europeu convencional com {n_(2000)} doses ou mais em {per["b"]}; preço por linha de venda.',
                              {'t': 'faixas', 'itens': [[r.touro.title(), r.p10, r.p90, r.pm] for r in dsp.head(6).itertuples()]}, forca='média', se=len(dsp) >= 3 and dsp.r.median() >= 1.4))
    eu['achados'] += [card_perdidos('eu'), card_saz('eu')]

    # ---------- Tropical ----------
    tr = V['tr']; pvt = preco_volume(y25[y25.pasta_a == 'tr'], y26[y26.pasta_a == 'tr'])
    tb = set(f12[f12.pasta_a == 'tr'].nome); hob = set(f12[f12.raca == 'HO'].nome)
    so_tr = {n for n in tb - hob if contas[n]['vp'].get('tr', 0) >= 5000}
    nt = novos_p.get('tr', (0, 0)); ne = novos_p.get('eu', (0, 0))
    gq_t, gq_e = pvt['q26'] / pvt['q25'] - 1, pv['q26'] / pv['q25'] - 1
    ruins = [x for x, ok in (('o cliente novo volta menos', nt[0] < ne[0]), ('o fim do mês pesa mais', fm_tr['share_doses'] > fm_eu['share_doses'])) if ok]
    tr['manchete'] = ((f'O Tropical foi o sêmen que mais cresceu em doses ({pc(gq_t, 1, True)})' if gq_t > gq_e and gq_t > 0
                       else f'O Tropical {cresc(gq_t, 1)} em doses') +
                      (f', mas é a pasta em que {" e ".join(ruins)}.' if ruins else '.'))
    tr['achados'] += [
        card('tr-volta', 'alerta', 'O cliente que chega pelo Tropical volta menos',
             pc(nt[0]), f'das {n_(nt[1])} fazendas novas do 1º semestre de 2025 que começaram pelo Tropical compraram de novo em 2026',
             f'Quem começou pelo Europeu voltou {pc(ne[0])}. Na pasta, {n_(pastas_info["tr"]["perdidos_n"])} contas não voltaram ({dinheiro(-pastas_info["tr"]["perdidos"])}) e '
             f'{n_(pastas_info["tr"]["novos_n"])} entraram ({dinheiro(pastas_info["tr"]["novos"])})' +
             (': a pasta cresce trocando cliente.' if pastas_info['tr']['perdidos_n'] >= 0.8 * pastas_info['tr']['novos_n'] else '.'),
             'Dar ao cliente novo do Tropical um acompanhamento de segunda compra (90 dias), com prioridade para quem comprou uma linha só.',
             'Fazendas cuja primeira compra (desde jan/2025) foi no 1º semestre de 2025, pela pasta da primeira compra.',
             {'t': 'curva', 'itens': [[NOME[p].replace('Leite ', ''), novos_p[p][0], n_(novos_p[p][1]) + ' fazendas'] for p in PASTAS if p in novos_p], 'rot': 'voltaram em 2026'},
             se=nt[1] > 0 and nt[0] < ne[0] - 0.05),
        card('tr-fimmes', 'pergunta', 'No Tropical, o mês é decidido nos últimos dias',
             pc(fm_tr['share_doses']), 'das doses de Tropical convencional para clientes finais saem nos 5 últimos dias do mês',
             f'Nesses dias, o mesmo touro sai {pc(1 - fm_tr["razao"])} mais barato: {dinheiro(fm_tr["desconto"])} a menos em {per["b"]}.',
             'Rever com distritais se o fechamento está sendo feito com desconto, e testar metas quinzenais em uma regional.',
             'Clientes finais, Tropical convencional; preço comparado touro a touro.', None, forca='média', se=fm_tr['share_doses'] >= 0.25 and fm_tr['razao'] <= 0.97),
        card('tr-cruzado', 'oportunidade', f'{pc(len(tb & hob) / len(tb))} de quem compra Tropical também usa Holandês',
             pc(len(tb & hob) / len(tb)), f'das {n_(len(tb))} fazendas que compraram Tropical nos últimos 12 meses também levaram Holandês',
             f'É o rebanho cruzado (F1, Girolando). Há {n_(len(so_tr))} fazendas com {mil(5000)} ou mais em Tropical que não levaram Holandês da Alta: o outro lado do cruzamento pode estar indo para o concorrente.',
             'Oferecer o plano de acasalamento completo (Gir/Girolando e Holandês) para essas fazendas, junto com a pasta Europeu.',
             'Fazendas, últimos 12 meses. Holandês = qualquer linha de raça HO.',
             {'t': 'duo', 'itens': [['Também Holandês', len(tb & hob) / len(tb), n_(len(tb & hob)) + ' fazendas'], ['Só Tropical', 1 - len(tb & hob) / len(tb), n_(len(tb - hob)) + ' fazendas']]},
             'tr_cruzado', 'Fazendas de Tropical sem Holandês da Alta (R$ Tropical 12m)', se=len(tb & hob) / len(tb) >= 0.2 and len(so_tr) > 0),
    ]
    listas['tr_cruzado'] = lista_contas(pd.Series({n: contas[n]['vp'].get('tr', 0) for n in so_tr}, dtype=float), fazendas)
    tr['achados'].append(card('tr-preco', 'alerta', 'Volume bom, preço em queda' if pvt['vol'] > 0 else 'Menos doses e preço em queda',
                              dinheiro(pvt['preco']), 'de efeito preço no Tropical, contra ' + dinheiro(pvt['vol']) + ' de efeito volume',
                              f'Doses: {n_(pvt["q25"])} → {n_(pvt["q26"])}. R$ por dose: {rs(pvt["pm25"])} → {rs(pvt["pm26"])}. ' + mix_txt(pvt),
                              'Acompanhar preço por touro junto com a meta de doses.', 'Mesma decomposição do Europeu.',
                              {'t': 'ponte_pv', 'itens': [['Volume', pvt['vol']], ['Preço', pvt['preco']], ['Mix', pvt['mix']]], 'a': pvt['q25'] * pvt['pm25'], 'b': pvt['q26'] * pvt['pm26']},
                              se=pvt['preco'] < -0.01 * pvt['q25'] * pvt['pm25']))
    dspt = dispersao(y26, 'tr_conv')
    tr['achados'].append(card('tr-dispersao', 'pergunta', 'O mesmo touro, preços muito diferentes',
                              f'{dspt.r.median():.1f}x'.replace('.', ','), 'é a distância típica entre o preço alto e o baixo do mesmo touro convencional',
                              'Exemplos de 2026: ' + '; '.join(f'{r.touro.title()} de {rs(r.p10, 0)} a {rs(r.p90, 0)}' for r in dspt.head(3).itertuples()) + '.',
                              'Faixa de preço por touro e por tipo de cliente.', f'Touros de Tropical convencional com {n_(2000)} doses ou mais em {per["b"]}.',
                              {'t': 'faixas', 'itens': [[r.touro.title(), r.p10, r.p90, r.pm] for r in dspt.head(6).itertuples()]}, forca='média', se=len(dspt) >= 3 and dspt.r.median() >= 1.4))
    tr['achados'] += [card_perdidos('tr'), card_saz('tr')]

    # ---------- Neonatos ----------
    neo = V['neo']
    nb = f12[f12.pasta_a == 'neo'].groupby('nome').valor.sum(); nb = nb[nb > 0]
    sb = set(f12[f12.pasta_a.isin(SEMEN) & (f12.valor > 0)].nome)
    ns = nb[~nb.index.isin(sb)]
    listas['neo_sem_semen'] = lista_contas(ns, fazendas)
    pn = pastas_info['neo']
    par = {f"{x['a']}>{x['b']}": x for x in dados['pares']}
    cl = par.get('col>lyte', {})
    ancora = sem_neo.v.mean() - so_sem.v.mean() >= 0.10
    neo['manchete'] = junta(f'Neonatos {cresc(of["2026"]["neo"] / of["2025"]["neo"] - 1, 1)} em {per["b"]}.',
                            'Fazenda que compra Neonatos e sêmen volta mais que a que compra só sêmen.' if ancora else '',
                            f'E {n_(len(ns))} fazendas compram Neonatos e não compraram sêmen da Alta em 12 meses.')
    repoe_mal = pn['novos'] < -pn['perdidos']
    unica = repoe_mal and all(pastas_info[q]['novos'] >= -pastas_info[q]['perdidos'] for q in PASTAS if q != 'neo')
    neo['achados'] += [
        card('neo-semen', 'oportunidade', 'Fazendas que confiam na Alta para o bezerro, mas compram sêmen de outro',
             n_(len(ns)), f'das {n_(len(nb))} fazendas com Neonatos nos últimos 12 meses não compraram sêmen da Alta ({pc(len(ns) / len(nb))})',
             f'Elas gastaram {dinheiro(ns.sum())} em Neonatos. Já existe relação, entrega e confiança, falta a conversa de genética.',
             'Passar essa lista para os gestores de Europeu e Tropical: é a prospecção de sêmen com a porta já aberta.',
             'Fazendas, últimos 12 meses. Sêmen = qualquer linha de Europeu ou Tropical.',
             {'t': 'duo', 'itens': [['Neonatos e sêmen', 1 - len(ns) / len(nb), n_(len(nb) - len(ns)) + ' fazendas'], ['Só Neonatos', len(ns) / len(nb), n_(len(ns)) + ' fazendas']]},
             'neo_sem_semen', 'Fazendas com Neonatos e sem sêmen da Alta (R$ Neonatos 12m)', se=len(ns) >= 30),
        card('neo-ancora', 'aprendizado', 'Neonatos segura o cliente de sêmen',
             pc(sem_neo.v.mean()), f'das fazendas com sêmen e Neonatos em 2025 voltaram em 2026, contra {pc(so_sem.v.mean())} das que compram só sêmen',
             'É o argumento de valor da pasta para a empresa: além do próprio faturamento, ela aumenta a chance de o cliente de sêmen continuar.',
             'Levar esse número para a conversa com o gerente geral e com os gestores de sêmen: Neonatos é ferramenta de retenção.',
             'Fazendas que compraram em 2025, separadas pelo que compraram em 2025. Associação, não prova de causa.',
             {'t': 'duo', 'itens': [['Sêmen + Neonatos', sem_neo.v.mean(), n_(len(sem_neo)) + ' fazendas'], ['Só sêmen', so_sem.v.mean(), n_(len(so_sem)) + ' fazendas']]}, se=ancora),
        card('neo-repoe', 'alerta', 'A pasta não está repondo quem sai',
             dinheiro(pn['novos']), f'vieram de {n_(pn["novos_n"])} contas novas, menos que os {dinheiro(-pn["perdidos"])} de {n_(pn["perdidos_n"])} contas que não voltaram',
             junta(f'O que segurou a pasta foi quem já era cliente e comprou mais ({dinheiro(pn["cresceram"])}).',
                   'É a única pasta em que a conta nova não cobre a saída.' if unica else ''),
             'Usar a lista de fazendas de sêmen sem Neonatos (perguntas de colostragem e hidratação) como prospecção da pasta.',
             f'Ponte por conta, {per["a"]} contra {per["b"]}, todas as contas da pasta (gráfico no topo).', se=repoe_mal),
    ]
    if cl and cl.get('vira_sinal'):
        lac = {n for n, c in contas.items() if any(s.get('k') == 'col>lyte' for s in c['si'])}
        listas['neo_lyte'] = lista_contas(pd.Series({n: contas[n]['vp'].get('neo', 0) for n in lac}, dtype=float), fazendas)
        neo['achados'].append(card('neo-lyte', 'oportunidade', 'Colostro sem AltaLYTE',
                                   n_(len(lac)), 'fazendas compram colostro e não compram AltaLYTE',
                                   f'Quem compra colostro tem {str(cl["lift"]).replace(".", ",")} vezes mais chance de comprar AltaLYTE do que a média. A pergunta para a visita: como a fazenda faz a hidratação dos bezerros com diarreia?',
                                   'Levar a pergunta, não a oferta. A resposta diz se há espaço.',
                                   'Associação entre linhas nas fazendas; só vira sinal quando a ordem de compra também confirma.',
                                   None, 'neo_lyte', 'Fazendas com colostro e sem AltaLYTE (R$ Neonatos 12m)', se=len(lac) > 0))
    neo['achados'] += [card_conc('neo'), card_perdidos('neo'), card_saz('neo')]

    # ---------- Precisão ----------
    prv = V['pr']; pp = pastas_info['pr']
    prc = set(F[(F.pasta_a == 'pr') & (F.valor > 0)].nome)
    s = lambda a, ps: a[a.pasta_a.isin(ps)].groupby('nome').valor.sum()
    S = pd.concat([s(f25, SEMEN).rename('a'), s(f26, SEMEN).rename('b')], axis=1).fillna(0); S = S[S.a >= 10000]
    g_pr = S[S.index.isin(prc)]; g_ot = S[~S.index.isin(prc)]
    # parecidas: fazendas sem Precisão com sêmen 12m >= mediana de quem tem Precisão e 3+ linhas
    sem12 = {n: c['vp'].get('eu', 0) + c['vp'].get('tr', 0) for n, c in contas.items()}
    med = float(np.median([sem12[n] for n in prc if n in sem12 and sem12[n] > 0])) if prc else 0
    pare = {n: sem12[n] for n, c in contas.items() if n not in prc and sem12[n] >= med and len(c['l12']) >= 3}
    listas['pr_parecidas'] = lista_contas(pd.Series(pare, dtype=float), fazendas)
    c_pr = conc('pr')
    r_pr = of['2026']['pr'] / of['2025']['pr'] if of['2025']['pr'] else 0
    d_pr = of['2026']['pr'] - of['2025']['pr']
    novos_puxam = d_pr > 0 and pp['novos'] >= 0.7 * d_pr
    pr_mais_semen = len(g_pr) >= 10 and (g_pr.b.sum() / g_pr.a.sum()) - (g_ot.b.sum() / g_ot.a.sum()) >= 0.10
    prv['manchete'] = junta(('A pasta mais que dobrou' if r_pr >= 2 else f'A pasta {cresc(r_pr - 1)}') + f' ({dinheiro(of["2025"]["pr"])} → {dinheiro(of["2026"]["pr"])})' +
                            (f', e quase todo o crescimento veio de {n_(pp["novos_n"])} contas novas.' if novos_puxam else '.'),
                            'As fazendas com Precisão também compram mais sêmen.' if pr_mais_semen else '')
    prv['achados'] += [
        card('pr-novos', 'aprendizado', 'Crescimento feito de conta nova' if novos_puxam else 'Contas novas da pasta',
             dinheiro(pp['novos']), f'vieram de {n_(pp["novos_n"])} contas que não compravam Precisão em {per["a"]}',
             f'As 20 maiores contas somam {pc(c_pr["top20"])} da pasta. Cada nova fazenda pesa muito, e cada saída também.',
             'Ter um plano de implantação e acompanhamento por conta nos primeiros 6 meses (uso do sistema, treinamento, suporte).',
             f'Ponte por conta, {per["a"]} contra {per["b"]} (gráfico no topo).', se=novos_puxam),
        card('pr-semen', 'aprendizado', 'Fazenda com Precisão compra mais sêmen',
             pc(g_pr.b.sum() / g_pr.a.sum() - 1, 0, True), f'foi a variação do sêmen nas fazendas com Precisão (de {mil(10000)}+ em sêmen em 2025)',
             f'No mesmo porte, as fazendas sem Precisão ficaram em {pc(g_ot.b.sum() / g_ot.a.sum() - 1, 0, True)}. A retenção foi {pc((g_pr.b > 0).mean())} contra {pc((g_ot.b > 0).mean())}. '
             'Não prova causa (fazenda mais tecnificada tende a comprar as duas coisas), mas a Precisão está nas fazendas que ficam e crescem.',
             'Usar esse dado no argumento de venda conjunto com os gestores de sêmen.',
             f'Fazendas com {mil(10000)} ou mais em sêmen em {per["a"]}; comparação do sêmen em {per["b"]}.',
             {'t': 'duo', 'itens': [['Com Precisão', g_pr.b.sum() / g_pr.a.sum() - 1, pc(g_pr.b.sum() / g_pr.a.sum() - 1, 0, True) + f' ({n_(len(g_pr))} fazendas)'],
                                    ['Sem Precisão', g_ot.b.sum() / g_ot.a.sum() - 1, pc(g_ot.b.sum() / g_ot.a.sum() - 1, 0, True) + f' ({n_(len(g_ot))} fazendas)']], 'var': True},
             se=pr_mais_semen),
        card('pr-parecidas', 'oportunidade', 'Fazendas com cara de cliente de Precisão',
             n_(len(pare)), 'fazendas compram sêmen como os clientes de Precisão, usam 3 ou mais linhas e ainda não têm Precisão',
             f'Critério: sêmen nos últimos 12 meses acima de {mil(med)} (o meio dos clientes de Precisão) e 3 ou mais linhas de produto.',
             'Começar a prospecção por elas: já são tecnificadas e já confiam na Alta.',
             'Fazendas, últimos 12 meses.', None, 'pr_parecidas', 'Fazendas parecidas com clientes de Precisão (R$ sêmen 12m)', forca='média', se=len(pare) > 0),
        card_saz('pr', 'A pasta vende no começo do ano'), card_perdidos('pr'),
    ]

    # ---------- R&T ----------
    rt = V['rt']; prt = pastas_info['rt']
    es = par.get('estrotect>scratche', {})
    nr = novos_p.get('rt', (0, 0))
    rt_melhor = 'rt' in novos_p and all(nr[0] >= novos_p[q][0] + 0.05 for q in SEMEN if q in novos_p)   # R&T segura mais que o sêmen
    rt['manchete'] = (f'R&T {cresc(of["2026"]["rt"] / of["2025"]["rt"] - 1)} em {per["b"]}' +
                      (' e, como porta de entrada, segura o cliente novo melhor que o sêmen.' if rt_melhor else '.'))
    rt['achados'] += [
        card('rt-entrada', 'aprendizado', 'Quem entra por R&T fica',
             pc(nr[0]), f'das {n_(nr[1])} fazendas novas que começaram por R&T no 1º semestre de 2025 voltaram em 2026',
             'Quem entra pelo sêmen volta entre ' + ' e '.join(pc(x) for x in sorted(novos_p[p][0] for p in SEMEN if p in novos_p)) + '.',
             'Usar Estrotect e ScratchE como produto de abertura em fazenda nova, com a visita técnica junto.',
             'Fazendas cuja primeira compra foi no 1º semestre de 2025, pela pasta da primeira compra.',
             {'t': 'curva', 'itens': [[NOME[p].replace('Leite ', '').replace('Reprodução & Transição', 'R&T').replace('Pecuária de Precisão', 'Precisão'), novos_p[p][0], n_(novos_p[p][1]) + ' fazendas'] for p in PASTAS if p in novos_p], 'rot': 'voltaram em 2026'},
             se=rt_melhor),
    ]
    if es and es.get('vira_sinal'):
        lac = {n for n, c in contas.items() if any(s_.get('k') == 'estrotect>scratche' for s_ in c['si'])}
        listas['rt_scratche'] = lista_contas(pd.Series({n: contas[n]['vp'].get('rt', 0) for n in lac}, dtype=float), fazendas)
        rt['achados'].append(card('rt-scratche', 'oportunidade', 'Estrotect sem ScratchE',
                                  n_(len(lac)), 'fazendas usam Estrotect e não compram ScratchE',
                                  f'Quem usa Estrotect tem {str(es["lift"]).replace(".", ",")} vezes mais chance de usar ScratchE que a média. Pergunta: qual método de detecção de cio usa no resto do rebanho?',
                                  'Levar a pergunta na próxima visita.', 'Associação entre linhas e ordem de compra.',
                                  None, 'rt_scratche', 'Fazendas com Estrotect e sem ScratchE (R$ R&T 12m)', se=len(lac) > 0))
    rt['achados'] += [card_conc('rt'), card_perdidos('rt'), card_saz('rt')]

    # ================= PROGRAMAS =================
    pr_ = dados['programas']
    Sx = pd.concat([f25.groupby('nome').valor.sum().rename('a'), f26.groupby('nome').valor.sum().rename('b')], axis=1).fillna(0)
    Sx = Sx[Sx.a >= 20000]
    def grupo(n):
        if n in prog_contas['integra']: return 'Integra'
        if n in prog_contas['cria']: return 'CRIA'
        return 'Fora'
    Sx['g'] = [grupo(n) for n in Sx.index]
    cg = {k: (float(z.b.sum() / z.a.sum() - 1), float((z.b > 0).mean()), int(len(z))) for k, z in Sx.groupby('g')}
    cand = {n: c['v12'] for n, c in contas.items() if any(s_['t'] == 'candidato' for s_ in c['si'])}
    listas['candidatos'] = lista_contas(pd.Series(cand, dtype=float), fazendas)
    risco = {n: c['v12'] for n, c in contas.items() if c['pg'] and any(s_['t'] in ('atraso', 'parado') for s_ in c['si'])}
    listas['prog_risco'] = lista_contas(pd.Series(risco, dtype=float), fazendas)
    lacp = {}
    for n, c in contas.items():
        if c['pg']:
            k = [s_ for s_ in c['si'] if s_['t'] == 'lacuna']
            if k: lacp[n] = c['v12']
    listas['prog_lacunas'] = lista_contas(pd.Series(lacp, dtype=float), fazendas)
    v_cria = pr_['cria']['v12']; v_int = pr_['integra']['v12']
    rec_ok = pr_['cria']['recompra'] - pr_['cria_pares']['recompra'] >= 0.05 and pr_['integra']['recompra'] - pr_['integra_pares']['recompra'] >= 0.05
    fora_g = cg.get('Fora', (0, 0, 0)); prog_g = [cg[k][0] for k in ('Integra', 'CRIA') if k in cg]
    porte_ok = bool(prog_g) and fora_g[0] <= min(prog_g) - 0.10
    pen = lambda g, l: pr_[g]['pen'].get(l, 0)
    neo_rt_ok = [nm for nm, ls in (('Neonatos', ('col_bal', 'col_pac', 'lyte')), ('R&T', ('estrotect', 'scratche')))
                 if all(pen('cria', l) > pen('cria_pares', l) for l in ls)]
    lg = [m for m in dados['validacao']['modelos'] if 'log' in m['nome'].lower()][0]
    prog = {'id': 'prog', 'nome': 'Programas', 'publico': 'Gerente de Programas e Projetos', 'cor': 'prog',
            'manchete': (f'Os clientes dos programas voltam muito mais ({pc(pr_["cria"]["recompra"])} no CRIA e {pc(pr_["integra"]["recompra"])} no Integra, contra {pc(pr_["cria_pares"]["recompra"])} e {pc(pr_["integra_pares"]["recompra"])} em fazendas parecidas fora). '
                         'O que os programas fazem dá para levar para toda a carteira.') if rec_ok else
                        (f'Recompra dos programas: {pc(pr_["cria"]["recompra"])} no CRIA e {pc(pr_["integra"]["recompra"])} no Integra, contra {pc(pr_["cria_pares"]["recompra"])} e {pc(pr_["integra_pares"]["recompra"])} em fazendas parecidas fora. '
                         'Neste fechamento a diferença para os pares ficou pequena.'),
            'r25': None, 'r26': v_cria + v_int, 'achados': [], 'perguntas': []}
    prog['achados'] += [
        card('pg-recompra', 'aprendizado', 'Programa segura cliente',
             pc(pr_['integra']['recompra']), f'dos clientes do Integra que compraram em 2025 voltaram em 2026; no CRIA, {pc(pr_["cria"]["recompra"])}',
             f'Fazendas parecidas fora dos programas (mesmo perfil de compra): {pc(pr_["integra_pares"]["recompra"])} e {pc(pr_["cria_pares"]["recompra"])}. No Departamento inteiro, {pc(pr_["dept"]["recompra"])}.',
             'Esse é o resultado mais forte para defender os programas. A comparação com pares tira boa parte do efeito "o programa escolheu os melhores".',
             'Pares = fazendas fora do programa com a mesma combinação de pasta principal e faixa de compra.',
             {'t': 'curva', 'itens': [['Integra', pr_['integra']['recompra'], ''], ['Pares do Integra', pr_['integra_pares']['recompra'], ''],
                                      ['CRIA', pr_['cria']['recompra'], ''], ['Pares do CRIA', pr_['cria_pares']['recompra'], ''], ['Departamento', pr_['dept']['recompra'], '']], 'rot': 'voltaram em 2026'},
             se=rec_ok),
        card('pg-porte', 'aprendizado', 'Fazendas grandes fora dos programas encolheram; dentro, quase não',
             pc(cg.get('Fora', (0,))[0], 0, True), f'foi a variação de compra das {n_(cg.get("Fora", (0, 0, 0))[2])} fazendas com {mil(20000)}+ em 2025 que estão fora dos programas',
             f'No mesmo porte, Integra: {pc(cg.get("Integra", (0,))[0], 0, True)} (retenção {pc(cg.get("Integra", (0, 0))[1])}); CRIA: {pc(cg.get("CRIA", (0,))[0], 0, True)} '
             f'(retenção {pc(cg.get("CRIA", (0, 0))[1])}). Fora: retenção {pc(cg.get("Fora", (0, 0))[1])}.',
             'Levar para a diretoria junto com o custo do programa por fazenda.',
             f'Fazendas com {mil(20000)} ou mais em {per["a"]}; total de todas as pastas em {per["b"]}. Quem está nos dois programas conta no Integra.',
             {'t': 'duo', 'itens': [[k, cg[k][0], pc(cg[k][0], 0, True) + f' ({n_(cg[k][2])} fazendas)'] for k in ('Integra', 'CRIA', 'Fora') if k in cg], 'var': True},
             se=porte_ok),
        card('pg-licoes', 'aprendizado', 'Três coisas dos programas que dá para fazer em toda a carteira',
             '3', 'hábitos que a base geral mostra que funcionam',
             f'1) Segunda compra em até 90 dias: fazenda nova com 3+ linhas nos primeiros 90 dias voltou {pc(novos_l[2][1])}, com 1 linha {pc(novos_l[0][1])}. '
             f'2) Frequência: quem compra em 5+ meses do ano quase não sai ({pc(ret_m[3][1])}+). '
             f'3) Neonatos junto com sêmen: {pc(sem_neo.v.mean())} de retenção contra {pc(so_sem.v.mean())}.',
             'Transformar isso em rotina dos técnicos e distritais fora dos programas: agenda de 90 dias para cliente novo e visita por calendário de compra.',
             'Base geral de fazendas; as mesmas contas usadas nas outras abas.',
             {'t': 'curva', 'itens': novos_l, 'rot': 'fazendas novas que voltaram'},
             se=novos_l[2][1] - novos_l[0][1] >= 0.10 and ret_m[3][1] >= 0.8 and ancora),
        card('pg-sexado', 'oportunidade', 'O CRIA está atrás dos pares em sexado',
             pc(pr_['cria']['pen'].get('eu_sex', 0)), f'dos clientes do CRIA compram Europeu sexado; nos pares fora do programa, {pc(pr_["cria_pares"]["pen"].get("eu_sex", 0))}',
             junta(f'No Integra são {pc(pr_["integra"]["pen"].get("eu_sex", 0))} contra {pc(pr_["integra_pares"]["pen"].get("eu_sex", 0))}.',
                   f'O programa entrega bem em {" e ".join(neo_rt_ok)}, mas a genética de maior valor ficou para trás.' if neo_rt_ok else ''),
             'Incluir uma meta de sexado nas fazendas do CRIA, com o técnico do programa e o gestor do Europeu.',
             'Penetração = fazendas do grupo que compraram a linha nos últimos 12 meses.',
             {'t': 'duo', 'itens': [['CRIA', pr_['cria']['pen'].get('eu_sex', 0), pc(pr_['cria']['pen'].get('eu_sex', 0))], ['Pares do CRIA', pr_['cria_pares']['pen'].get('eu_sex', 0), pc(pr_['cria_pares']['pen'].get('eu_sex', 0))],
                                    ['Integra', pr_['integra']['pen'].get('eu_sex', 0), pc(pr_['integra']['pen'].get('eu_sex', 0))], ['Pares do Integra', pr_['integra_pares']['pen'].get('eu_sex', 0), pc(pr_['integra_pares']['pen'].get('eu_sex', 0))]]},
             se=pen('cria', 'eu_sex') < pen('cria_pares', 'eu_sex') - 0.03),
        card('pg-candidatos', 'oportunidade', 'Quem deveria estar no programa',
             n_(len(cand)), 'fazendas fora dos programas compram como os clientes do CRIA e do Integra',
             'Mesmo porte, mesmas linhas e mesma frequência dos clientes atuais. São a fila natural para novas vagas.',
             'Validar a lista com os técnicos antes de abrir vaga.', 'Regra do motor: perfil de compra igual ao dos programas.',
             None, 'candidatos', 'Fazendas candidatas aos programas (R$ 12m)', se=len(cand) > 0),
        card('pg-risco', 'alerta', 'Clientes dos programas com compra atrasada',
             n_(len(risco)), 'fazendas dos programas estão sem comprar há mais tempo que o normal delas',
             junta(f'O modelo de chance de compra acerta melhor dentro dos programas (AUC {str(lg["auc_cria"]).replace(".", ",")} no CRIA, {str(lg["auc"]).replace(".", ",")} no geral).' if lg['auc_cria'] > lg['auc'] else '',
                   'Uma ligação do técnico agora custa menos que recuperar depois.'),
             'Mandar a lista para os técnicos do programa nesta semana.', 'Sinais de atraso e parada do motor.',
             None, 'prog_risco', 'Fazendas dos programas com compra atrasada (R$ 12m)', se=len(risco) > 0),
        card('pg-lacunas', 'oportunidade', 'Perguntas para a próxima visita do técnico',
             n_(len(lacp)), 'fazendas dos programas têm uma lacuna de produto que outras fazendas parecidas preenchem',
             'Exemplos: colostro sem AltaLYTE, Estrotect sem ScratchE, Europeu convencional sem sexado. A ficha de cada fazenda traz a pergunta pronta.',
             'Levar como pergunta de manejo, não como oferta.', 'Associação entre linhas confirmada pela ordem de compra.',
             None, 'prog_lacunas', 'Fazendas dos programas com lacuna (R$ 12m)', forca='média', se=len(lacp) > 0),
    ]

    # ---------- perguntas (provocações): cada uma só aparece se o achado que a sustenta estiver na tela ----------
    geral['perguntas'] = [
        ('Quanto custa para a Alta ganhar um cliente novo, comparado ao custo de uma visita de segunda compra?', 'g-segunda'),
        ('Se a meta fosse "R$ de 2025 que voltou a comprar", quem lideraria o ranking das carteiras?', 'g-giro'),
        ('O desconto de fim de mês está trazendo cliente novo ou só antecipando a compra de quem já compraria?', 'g-fimmes'),
        ('Neonatos e Precisão aparecem nas fazendas que ficam. Estamos usando isso na venda de sêmen?', 'neo-ancora'),
    ]
    eu['perguntas'] = [('O touro de entrada está abrindo fazenda nova ou substituindo dose mais cara?', 'eu-lider'),
                       ('Por que o sexado não cresce: preço, taxa de concepção, ou ninguém ofereceu?', 'eu-sexado'),
                       ('Qual é a faixa de preço aceitável para cada touro e tipo de cliente?', 'eu-dispersao')]
    tr['perguntas'] = [('O que o cliente novo do Tropical precisa nos primeiros 90 dias para comprar de novo?', 'tr-volta'),
                       ('Quem está vendendo o Holandês para as fazendas cruzadas que compram Tropical da Alta?', 'tr-cruzado'),
                       ('O fechamento do mês no Tropical depende de desconto?', 'tr-fimmes')]
    neo['perguntas'] = [('Como transformar o cliente de Neonatos em cliente de sêmen sem perder a relação?', 'neo-semen'),
                        ('Por que contas novas não estão repondo as que saem?', 'neo-repoe')]
    prv['perguntas'] = [('O que faz uma fazenda de Precisão continuar no segundo ano?', None),
                        ('Precisão pode ser oferecida junto com o pacote de sêmen das maiores contas?', 'pr-semen')]
    rt['perguntas'] = [('R&T pode ser a porta de entrada padrão em fazenda nova?', 'rt-entrada'),
                       ('Quais regionais vendem Estrotect sem ScratchE e por quê?', 'rt-scratche')]
    prog['perguntas'] = [('Quanto da diferença de retenção vem do programa e quanto da escolha da fazenda? Um piloto com grupo de comparação responde.', 'pg-recompra'),
                         ('Quais rotinas do técnico do programa cabem na agenda do vendedor comum?', 'pg-licoes'),
                         ('Qual é a fila de entrada dos programas para 2027?', 'pg-candidatos')]

    for v in visoes:
        v.pop('_perdidos', None); v.pop('_queda', None)
    ordem = sorted(visoes, key=lambda v: -v['r26'])
    # sêmen primeiro (Europeu e Tropical) e depois as demais por faturamento
    ordem = [v for v in ordem if v['id'] in SEMEN] + [v for v in ordem if v['id'] not in SEMEN]
    todas = [geral] + ordem + [prog]
    # tira da tela o que deixou de ser verdade e as perguntas que dependiam disso
    fora = []
    for v in todas:
        fora += [v['nome'] + ': ' + a['titulo'] for a in v['achados'] if not a['_se']]
        v['achados'] = [a for a in v['achados'] if a['_se']]
        for a in v['achados']: a.pop('_se')
    vivos = {a['id'] for v in todas for a in v['achados']}
    for v in todas:
        v['perguntas'] = [q for q, dep in v['perguntas'] if dep is None or dep in vivos]
    for nome in [k for k in listas if not any(a.get('lista') == k for v in todas for a in v['achados'])]:
        listas.pop(nome)
    nachados = sum(len(v['achados']) for v in todas)
    nomes_lista = sorted({x[0] for l in listas.values() for x in l})
    return {'periodo': per, 'visoes': todas, 'listas': listas, 'n_achados': nachados, 'contas_listas': nomes_lista, 'fora_da_tela': fora}
