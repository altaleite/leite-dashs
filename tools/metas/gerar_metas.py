"""Dash "Metas 2027 por carteira" (pedido do Fael, 09/12/2026).

Monta Leite_Alta_Metas_<data>.html (versão completa) com, para cada técnico e distrital:
realizado mês a mês por linha (sêmen Leite Europeu e Tropical, Colostro + SOS Beef, Alta LYTE),
ano anterior, meta 2027 (quando houver) e os clientes da carteira com alerta de sem compra.

Regras (mesmas dos outros dashs):
- Sêmen: Power BI, classificação do Painel (tools/painel/painel_map.classify). Tropical inclui o
  consignado de raças tropicais; Hércules Porangaba (511SD01045) e Herói Bompasto (011SD01010) = corte.
- Colostro e Alta LYTE: extração do sistema que o Fael manda (sem doação), NÃO o Power BI.
- 2024 fica fora (só 2025 em diante).
- Carteira do técnico = clientes ativos do CRIA/Integra cadastrados com ele no Hub (--hub).
  Carteira do distrital = coluna DISTRITAL das vendas.
- Meta (regra do Fael, 09/12/2026): o Budget 2027 de cada produto se divide entre os clientes com o
  mesmo percentual de crescimento; a meta do técnico/distrital é a soma dos clientes da carteira.
  Período base padrão = 12 meses até o corte (em janeiro troca para 2026 fechado).
  Mês a mês = meta do ano × phasing oficial da linha (Budget 2027 do Painel).

Uso:
  python3 gerar_metas.py --bi <powerbi.xlsx|.pkl> --corte 2026-11-30 --colostro <xlsx> --altalyte <xlsx>
      --cria <Leite_Alta_CRIA_*.html> --integra <Leite_Alta_Integra_*.html> --painel <Leite_Alta_Painel_*.html>
      --hub <hub.json do tools/tecnicos_hub.py --guardar>   (técnico de cada cliente)
      [--base-ini AAAA-MM-DD --base-fim AAAA-MM-DD] --saida <Leite_Alta_Metas_AAAAMMDD.html>
      [--resumo <resumo_semanal.json>]

A versão por carteira (técnico/distrital) sai no tools/gerar.py com recortar() daqui.
"""
import os, sys, re, json, argparse, datetime, collections
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE)
import recortar as R

LINHAS = [
    {'id': 'eu_c', 'nome': 'Europeu convencional', 'grupo': 'Sêmen Leite Europeu', 'doses': True},
    {'id': 'eu_s', 'nome': 'Europeu sexado', 'grupo': 'Sêmen Leite Europeu', 'doses': True},
    {'id': 'tr_c', 'nome': 'Tropical convencional', 'grupo': 'Sêmen Leite Tropical', 'doses': True},
    {'id': 'tr_s', 'nome': 'Tropical sexado', 'grupo': 'Sêmen Leite Tropical', 'doses': True},
    {'id': 'col', 'nome': 'Colostro (+ SOS Beef)', 'grupo': 'Neonatos', 'doses': False},
    {'id': 'lyte', 'nome': 'Alta LYTE', 'grupo': 'Neonatos', 'doses': False},
]
IDS = [l['id'] for l in LINHAS]
LIN_DOSES = {l['id']: l['doses'] for l in LINHAS}
ANOS = [2025, 2026, 2027]
DIAS_ALERTA = 90


def lista_gs(nome):
    t = open(os.path.join(os.path.dirname(HERE), 'Codigo.gs'), encoding='utf8').read()
    m = re.search(r'var ' + nome + r'\s*=\s*\[(.*?)\];', t, re.S)
    return [a or b for a, b in re.findall(r"'([^']*)'|\"([^\"]*)\"", m.group(1))]


def vendas_bi(path, corte):
    import pandas as pd
    from painel_map import classify
    n = pd.read_pickle(path) if path.endswith('.pkl') else pd.read_excel(path, engine='openpyxl')
    n['DATA'] = pd.to_datetime(n['DATA'])
    n = n[(n.DATA >= '2025-01-01') & (n.DATA <= corte)].copy()
    a, _ = classify(n); n['area'] = a
    cod = n.PRODUTO.astype(str).str.split(' - ').str[0]
    cons = (n.GLCLASS == 'LEITE CONSIGNADO DE TERCEIROS (R$0,01)') & n.RACA.astype(str).str[:2].isin(['SD', 'GT', 'GO', 'GL'])
    n['linha'] = None
    n.loc[n.area == 'eu', 'linha'] = 'eu'
    n.loc[((n.area == 'tr') | cons) & ~cod.isin(['511SD01045', '011SD01010']), 'linha'] = 'tr'
    n = n[n.linha.notna()].copy()
    n['linha'] = n.linha + n.GLCLASS.str.contains('SEXADO').map({True: '_s', False: '_c'})
    return pd.DataFrame({'cliente': n.CLIENTE.astype(str).str.strip(), 'dist': n.DISTRITAL.astype(str).map(R.canon_dist),
                         'data': n.DATA, 'linha': n.linha, 'd': n.QUANTIDADE.astype(float), 'f': (n.PRECO * n.QUANTIDADE).astype(float)})


def vendas_colyte(path, linha, corte):
    import pandas as pd
    x = pd.read_excel(path)
    x.columns = [str(c).strip() for c in x.columns]
    x = x.loc[:, ~x.columns.duplicated()]
    x['DT. FATURAMENTO'] = pd.to_datetime(x['DT. FATURAMENTO'])
    x = x[(x['DT. FATURAMENTO'] >= '2025-01-01') & (x['DT. FATURAMENTO'] <= corte)]
    x = x[~x['OPERAÇÃO'].astype(str).str.upper().str.contains('DOAC')]
    return pd.DataFrame({'cliente': x.CLIENTE.astype(str).str.strip(), 'dist': x.DISTRITAL.astype(str).str.strip().map(R.canon_dist),
                         'data': x['DT. FATURAMENTO'], 'linha': linha, 'd': x.QUANTIDADE.astype(float), 'f': x['VALOR VENDA'].astype(float)})


def clientes_tecnicos(paths, responsavel=None, cad_integra=None):
    """Um técnico por cliente (meta única, sem duplicar). Cliente no CRIA e no Integra com técnicos
    diferentes: vale o que estiver em `responsavel` {cliente: técnico}; sem isso, o do primeiro arquivo (CRIA)."""
    dono, conflitos = {}, []
    for p in paths:
        t = open(p, encoding='utf8').read()
        for c in R._find_literal(t, 'BASE_CLIENTS')[2]:
            tec = R.canon_tec(c.get('tecnico')); cn = R.norm(c.get('cliente'))
            if not tec:
                continue
            if cn in dono and dono[cn] != tec:
                conflitos.append((cn, dono[cn], tec))
                continue
            dono.setdefault(cn, tec)
    # cadastro do Integra salvo no servidor (aba Ajustes dos dashs): 'int' = no Integra com este técnico,
    # 'out' = saiu do Integra (volta para o técnico do CRIA, se estiver lá), 'cand' = candidato (fora)
    if cad_integra:
        cria = {}
        t = open(paths[0], encoding='utf8').read()
        for c in R._find_literal(t, 'BASE_CLIENTS')[2]:
            if R.canon_tec(c.get('tecnico')): cria[R.norm(c.get('cliente'))] = R.canon_tec(c.get('tecnico'))
        for nome, x in cad_integra.items():
            cn = R.norm(nome); onde = x.get('onde')
            tec = R.canon_tec((x.get('r') or {}).get('tecnico'))
            if onde == 'int' and tec and cn not in cria:
                dono[cn] = tec
            elif onde == 'out' and cn not in cria:
                dono.pop(cn, None)
    for cn, tec in (responsavel or {}).items():
        dono[R.norm(cn)] = R.canon_tec(tec)
    out = collections.defaultdict(set)
    for cn, tec in dono.items():
        out[tec].add(cn)
    return out, conflitos


def budget_painel(path, ajustes=None):
    """Budget 2027 por produto do Painel publicado, com o phasing e a meta anual do Alta LYTE salvos no
    servidor ("Salvar alteração" do Painel, aba Ajustes dos dashs), igual aos dashs Colostro/AltaLYTE."""
    t = open(path, encoding='utf8').read()
    B = R._find_literal(t, 'BASE')[2]['b2027']; T = R._find_literal(t, 'TR_SNAPSHOT')[2]['b2027']
    N = R._find_literal(t, 'NEO_SNAPSHOT')[2]['b2027']
    aj = (ajustes or {}).get('painel|phasing_2027') or {}
    pcts, anual = aj.get('pcts') or {}, aj.get('annual') or {}
    def mp(src, keys, fmt):
        d = [0.0] * 12; f = [0.0] * 12
        for k in keys:
            o = src[k]
            for i in range(12):
                d[i] += o['d'][i]; f[i] += o['d'][i] * o['p'][i] if fmt == 'p' else o['f'][i]
        return d, f
    def com_phasing(d, f, linha_motor):
        p = pcts.get(linha_motor)
        if not p or len(p) != 12 or abs(sum(p) - 1) > 1e-4:
            return d, f
        sd, sf = sum(d), sum(f)
        return [sd * x for x in p], [sf * x for x in p]
    partes = {
        'eu_c': [com_phasing(*mp(B, [k for k in B if k.startswith('011')], 'p'), 'eu_conv')],
        'eu_s': [com_phasing(*mp(B, [k for k in B if k.startswith('511')], 'p'), 'eu_sex')],
        'tr_c': [com_phasing(*mp(T, [k for k in T if k.endswith('c')], 'f'), 'tr_conv')],
        'tr_s': [com_phasing(*mp(T, [k for k in T if k.endswith('s')], 'f'), 'tr_sex')],
        'col': [com_phasing(*mp(N, ['colostro_470g', 'colostro_47kg'], 'p'), 'colostro'),
                com_phasing(*mp(N, ['sos_beef'], 'p'), 'sos_beef')],
    }
    d, f = mp(N, ['alta_lyte'], 'p')
    if anual.get('alta_lyte'):
        u, pr = float(anual['alta_lyte']['units']), float(anual['alta_lyte']['price'])
        sd = sum(d) or 1
        d = [u * x / sd for x in d]; f = [x * pr for x in d]
    partes['lyte'] = [com_phasing(d, f, 'alta_lyte')]
    bud, ph = {}, {}
    for k, ps in partes.items():
        dm = [sum(p[0][i] for p in ps) for i in range(12)]; fm = [sum(p[1][i] for p in ps) for i in range(12)]
        s = sum(fm)
        bud[k] = {'d': round(sum(dm)), 'f': round(s, 2)}
        ph[k] = [x / s if s else 1 / 12 for x in fm]
    return bud, ph


def montar(a):
    import pandas as pd
    corte = pd.Timestamp(a.corte)
    v = pd.concat([vendas_bi(a.bi, corte), vendas_colyte(a.colostro, 'col', corte), vendas_colyte(a.altalyte, 'lyte', corte)])
    v['cn'] = v.cliente.map(R.norm); v['ano'] = v.data.dt.year; v['mes'] = v.data.dt.month - 1
    nome_cli = v.groupby('cn').cliente.first().to_dict()
    ajustes = json.load(open(a.ajustes, encoding='utf8')) if a.ajustes else None
    resp = json.load(open(a.responsavel, encoding='utf8')) if a.responsavel else None
    cad = ((ajustes or {}).get('integra|cadastro') or {}).get('c')
    if a.hub:   # técnico direto do Hub (tools/tecnicos_hub.py --guardar), sem lista à parte (Fael, 23/12/2026)
        import tecnicos_hub as TH
        tec, conflitos = collections.defaultdict(set), []
        for cn, t in TH.donos(json.load(open(a.hub, encoding='utf8'))).items():
            tec[t].add(cn)
    else:
        tec, conflitos = clientes_tecnicos([a.cria, a.integra], resp, cad)
    if conflitos:
        print(len(conflitos), 'clientes com técnico diferente no CRIA e no Integra (vale o do CRIA, ou o de --responsavel)')
    bud, ph = budget_painel(a.painel, ajustes)
    # Meta por cliente (regra do Fael, 09/12/2026): crescimento do produto = Budget 2027 ÷ venda do
    # produto na base (todos os clientes); meta do cliente = venda dele na base × esse crescimento.
    base_ini, base_fim = pd.Timestamp(a.base_ini), pd.Timestamp(a.base_fim)
    vb = v[(v.data >= base_ini) & (v.data <= base_fim)]
    tot = vb.groupby('linha')[['d', 'f']].sum()
    cresc = {l: {'f': bud[l]['f'] / float(tot.loc[l, 'f']) if l in tot.index and tot.loc[l, 'f'] else None,
                 'd': bud[l]['d'] / float(tot.loc[l, 'd']) if l in tot.index and tot.loc[l, 'd'] else None} for l in IDS}
    # Base de cada cliente DENTRO da carteira (distrital: só as vendas feitas com ele), para o
    # mesmo cliente comprando de dois distritais não ter a meta contada duas vezes.
    def meta_cli(cn, base_cli):
        m = {}
        for l in IDS:
            d, f = base_cli.get((cn, l), (0, 0))
            if f > 0 and cresc[l]['f']:
                m[l] = {'f': round(f * cresc[l]['f'], 2), 'd': round(d * cresc[l]['d']) if LIN_DOSES[l] and cresc[l]['d'] else 0}
        return m

    def bloco(df, ncad=None):
        real = {}
        for ano in ANOS:
            real[str(ano)] = {l: {'d': [0.0] * 12, 'f': [0.0] * 12} for l in IDS}
        g = df.groupby(['ano', 'linha', 'mes'])[['d', 'f']].sum()
        for (ano, lin, mes), r in g.iterrows():
            if str(ano) in real:
                real[str(ano)][lin]['d'][mes] = round(float(r.d)); real[str(ano)][lin]['f'][mes] = round(float(r.f), 2)
        cl = []
        meta = {l: {'d': 0, 'f': 0.0} for l in IDS}
        dfb = df[(df.data >= base_ini) & (df.data <= base_fim)]
        base_cli = {(cn, l): (float(r.d), float(r.f)) for (cn, l), r in dfb.groupby(['cn', 'linha'])[['d', 'f']].sum().iterrows()}
        for cn, x in df.groupby('cn'):
            ult = x.data.max()
            o = {'c': nome_cli.get(cn, cn), 'u': ult.strftime('%Y-%m-%d')}
            for ano in (2025, 2026, 2027):
                xa = x[x.ano == ano]
                if len(xa):
                    o[str(ano)] = [round(float(xa[xa.mes == m].f.sum()), 2) for m in range(12)]
            o['l'] = sorted(set(x.linha))
            mc = meta_cli(cn, base_cli)
            if mc: o['m'] = {l: v_['f'] for l, v_ in mc.items()}
            for l, v_ in mc.items():
                meta[l]['f'] += v_['f']; meta[l]['d'] += v_['d']
            cl.append(o)
        cl.sort(key=lambda o: -sum(o.get('2026', [0])))
        meta = {l: {'d': round(x['d']), 'f': round(x['f'], 2)} for l, x in meta.items()}
        return {'real': real, 'clientes': cl, 'n_cad': ncad, 'n_compra': int(df.cn.nunique()), 'meta': meta}

    carteiras = []
    for t in lista_gs('TECNICOS'):
        cs = tec.get(t, set())
        b = bloco(v[v.cn.isin(cs)], len(cs))
        b.update({'tipo': 'Técnico', 'nome': t})
        carteiras.append(b)
    for d in lista_gs('DISTRITAIS'):
        b = bloco(v[v.dist == R.canon_dist(d)])
        b.update({'tipo': 'Distrital', 'nome': d})
        carteiras.append(b)
    hoje = datetime.date.today().strftime('%d/%m/%Y')
    return {
        'gerado': hoje, 'corte': corte.strftime('%Y-%m-%d'), 'ano_meta': 2027, 'dias_alerta': DIAS_ALERTA,
        'linhas': LINHAS, 'budget2027': bud, 'phasing2027': ph,
        'base_meta': {'ini': base_ini.strftime('%Y-%m-%d'), 'fim': base_fim.strftime('%Y-%m-%d')},
        'crescimento': {l: c['f'] for l, c in cresc.items()},
        'base_total': {l: {'d': round(float(tot.loc[l, 'd'])), 'f': round(float(tot.loc[l, 'f']), 2)} if l in tot.index else None for l in IDS},
        'fontes': [
            'Sêmen Leite Europeu e Tropical: Power BI (mesma regra do Painel Executivo). Tropical inclui o consignado de raças tropicais.',
            'Colostro (inclui SOS Beef) e Alta LYTE: relatório de vendas do sistema, sem doações.',
            'Carteira do técnico: clientes CRIA/Integra cadastrados com ele (mesma lista dos dashs CRIA e Integra). Carteira do distrital: vendas com ele na coluna distrital.',
            'Meta 2027: o Budget 2027 de cada produto (Painel Executivo) dividido entre os clientes com o mesmo percentual: meta do cliente = o que ele comprou do produto no período base × (Budget 2027 do produto ÷ venda total do produto no período base). Meta do técnico/distrital = soma dos clientes da carteira. Mês a mês = phasing oficial do Budget 2027. Cliente sem compra no período base não tem meta.',
            'Valores em R$ (preço × quantidade, igual ao Painel). 2024 fica fora.',
        ],
        'carteiras': carteiras, 'ranking': None, 'escopo': 'todos',
    }


# ---------- versão por carteira (chamada pelo tools/gerar.py) ----------
DATA_RE = re.compile(r'(const METAS_DATA\s*=\s*)(\{.*?\})(;\s*//FIM_METAS_DATA)', re.S)


def _pct(c, ano, corte_mes):
    """Métrica do ranking: % da meta acumulada até o mês (se houver meta) ou crescimento sobre o ano anterior."""
    soma = lambda a: sum(sum(c['real'].get(str(a), {}).get(l, {'f': [0] * 12})['f'][:corte_mes + 1]) for l in IDS)
    r, ra = soma(ano), soma(ano - 1)
    return r, ra


def ranking(D):
    corte = datetime.date.fromisoformat(D['corte'])
    ano, m = corte.year, corte.month - 1
    out = {}
    for tipo in ('Técnico', 'Distrital'):
        lst = []
        for c in D['carteiras']:
            if c['tipo'] != tipo:
                continue
            r, ra = _pct(c, ano, m)
            met = None
            if c.get('meta') and ano == D['ano_meta']:
                mt = sum(c['meta'].get(l, {}).get('f', 0) * sum(D['phasing2027'][l][:m + 1]) for l in IDS)
                met = r / mt if mt else None
            if r == 0 and ra == 0:
                continue
            lst.append({'nome': c['nome'], 'valor': met if met is not None else (r / ra - 1 if ra else None),
                        'tipo_valor': 'meta' if met is not None else 'cresc'})
        lst.sort(key=lambda x: -(x['valor'] if x['valor'] is not None else -9))
        out[tipo] = lst
    return out


def recortar(html, tipo, nome):
    """Versão só com a carteira da pessoa: os outros nomes e números saem; do ranking fica só a posição dela."""
    m = DATA_RE.search(html)
    D = json.loads(m.group(2))
    rk = ranking(D)
    c = next((x for x in D['carteiras'] if x['tipo'] == tipo and R.norm(x['nome']) == R.norm(nome)), None)
    if c is None:
        return None
    pos = None
    lst = rk.get(tipo, [])
    for i, x in enumerate(lst):
        if R.norm(x['nome']) == R.norm(nome):
            pos = {'pos': i + 1, 'de': len(lst), 'valor': x['valor'], 'tipo_valor': x['tipo_valor']}
    D['carteiras'] = [c]; D['escopo'] = tipo + '|' + c['nome']; D['ranking'] = {'proprio': pos}
    novo = json.dumps(D, ensure_ascii=False, separators=(',', ':'))
    h = html[:m.start(2)] + novo + html[m.end(2):]
    outros = [n for n in lista_gs('TECNICOS') + lista_gs('DISTRITAIS') if R.norm(n) != R.norm(nome)]
    # conferência de vazamento: nome de outro técnico/distrital fora da lista de clientes
    # (um ex-distrital pode ser cliente da carteira, ex.: compra em nome próprio)
    sem_cli = json.dumps(dict(D, carteiras=[dict(c, clientes=[])]), ensure_ascii=False)
    vaz = [n for n in outros if n in sem_cli]
    return h, vaz


def main():
    p = argparse.ArgumentParser()
    for k in ('bi', 'corte', 'colostro', 'altalyte', 'cria', 'integra', 'painel', 'saida'):
        p.add_argument('--' + k, required=True)
    p.add_argument('--base-ini', dest='base_ini', help='início do período base da meta (padrão: 12 meses até o corte)')
    p.add_argument('--base-fim', dest='base_fim'); p.add_argument('--hub', help='hub.json do tools/tecnicos_hub.py --guardar: técnico de cada cliente direto do Hub (dispensa --responsavel)'); p.add_argument('--responsavel'); p.add_argument('--ajustes', help='json da aba Ajustes dos dashs {dash|chave: valor}'); p.add_argument('--resumo')
    a = p.parse_args()
    import pandas as pd
    if not a.base_fim: a.base_fim = a.corte
    if not a.base_ini: a.base_ini = (pd.Timestamp(a.base_fim) - pd.DateOffset(years=1) + pd.Timedelta(days=1)).strftime('%Y-%m-%d')
    D = montar(a)
    D['ranking'] = ranking(D)
    tpl = open(os.path.join(HERE, 'metas_template.html'), encoding='utf8').read()
    html = tpl.replace('/*METAS_DATA*/{}', json.dumps(D, ensure_ascii=False, separators=(',', ':')))
    open(a.saida, 'w', encoding='utf8').write(html)
    print('ok', a.saida, len(html), 'bytes;', len(D['carteiras']), 'carteiras; metas:', sum(1 for c in D['carteiras'] if any(x['f'] for x in c['meta'].values())))
    if a.resumo:
        import resumo_semanal
        json.dump(resumo_semanal.montar(D), open(a.resumo, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print('resumo', a.resumo)


if __name__ == '__main__':
    main()
