"""Motor da Inteligência de Mercado Leite.

Uso:
  python3 motor.py <PowerBI.xlsx> <Painel.html> <CRIA.html> <Integra.html> <fechamento AAAA-MM-DD> <work_dir> \
                   <Colostro.html> <AltaLYTE.html> <MarketShare.html> <achados_asbia.json>
  (os quatro últimos ligam os cruzamentos com ASBIA e Neonatos: cruzamentos.py)

Passos:
  1. Copia o classificador oficial do Painel (extrair_classificador.py) e roda em node.
  2. Confere o realizado do Departamento contra o que o Painel calcula; para se não bater.
  3. Monta a base comportamental (contas de fazenda), perfis por regra, recompra
     atrasada, clientes novos, lacunas (perguntas para o técnico), associação e
     sequência de 90 dias, programas CRIA/Integra, validação temporal do risco e
     teste de previsão por trimestre.
  4. Grava <work_dir>/intel_dados.json para o montar_html.py.

Nada aqui substitui o Painel: o realizado oficial é o do Painel; o resto é estudo.
"""
import json, os, re, subprocess, sys, datetime as dt
from collections import defaultdict, Counter
import numpy as np
import pandas as pd

AQUI = os.path.dirname(os.path.abspath(__file__))
MOTOR_VERSAO = 'intel-2026.12.2'

# ---------- pastas e linhas (a partir do grupo/linha do classificador do Painel) ----------
PASTAS = ['eu', 'tr', 'neo', 'rt', 'pr']
PASTA_NOME = {'eu': 'Leite Europeu', 'tr': 'Leite Tropical', 'neo': 'Neonatos', 'rt': 'Reprodução & Transição', 'pr': 'Pecuária de Precisão'}
LINHAS = ['eu_conv', 'eu_sex', 'tr_conv', 'tr_sex', 'col_pac', 'col_bal', 'sos', 'lyte', 'estrotect', 'scratche', 'cal24', 'vas', 'acw']
LINHA_NOME = {'eu_conv': 'Europeu convencional', 'eu_sex': 'Europeu sexado', 'tr_conv': 'Tropical convencional', 'tr_sex': 'Tropical sexado',
              'col_pac': 'Colostro pacote 470 g', 'col_bal': 'Colostro balde 4,7 kg', 'sos': 'SOS Beef', 'lyte': 'AltaLYTE',
              'estrotect': 'Estrotect', 'scratche': 'ScratchE', 'cal24': 'Rumilife CAL24', 'vas': 'VAS (DairyComp/MyDC)', 'acw': 'Alta Cow Watch'}
LINHA_PASTA = {'eu_conv': 'eu', 'eu_sex': 'eu', 'tr_conv': 'tr', 'tr_sex': 'tr', 'col_pac': 'neo', 'col_bal': 'neo', 'sos': 'neo', 'lyte': 'neo',
               'estrotect': 'rt', 'scratche': 'rt', 'cal24': 'rt', 'vas': 'pr', 'acw': 'pr'}
RACA_NOME = {'HO': 'Holandês', 'JE': 'Jersey', 'BS': 'Pardo-Suíço', 'GL': 'Gir Leiteiro', 'GO': 'Girolando', 'GT': 'Guzerá', 'SD': 'Sindi'}


def linha_de(grupo, linha):
    if grupo == 'LEITE EUROPEU CONVENCIONAL': return 'eu_conv'
    if grupo == 'LEITE EUROPEU SEXADO': return 'eu_sex'
    if grupo == 'LEITE TROPICAL CONVENCIONAL': return 'tr_conv'
    if grupo == 'LEITE TROPICAL SEXADO': return 'tr_sex'
    if grupo == 'COLOSTRO':
        return {'PACOTE COLOSTRO': 'col_pac', 'BALDE COLOSTRO': 'col_bal', 'SOS BEEF': 'sos'}.get(linha)
    if grupo == 'ALTA LYTE': return 'lyte'
    if grupo == 'ALTA ID': return {'ESTROTECT': 'estrotect', 'SCRATCHE': 'scratche'}.get(linha)
    if grupo == 'CAL 24': return 'cal24'   # Rumilife, aplicador e 6 tratamentos
    if grupo == 'VAS': return 'vas'
    if grupo.startswith('COWWATCH'): return 'acw'
    return None   # Búfalos e Alta ID avulso: entram no total, não viram linha de análise


# ---------- tipo de conta ----------
RE_PUBLICO = re.compile(r'\bMUNICIPIO DE\b|PREFEITURA|INSTITUTO FEDERAL|UNIVERSIDADE|SECRETARIA|EMBRAPA|EMPRESA DE PESQUISA|EMPRESA DE ASSISTENCIA|\bESTADO D[OEA]\b|CIA DE DESENVOLVIMENTO|COMPANHIA DE DESENVOLVIMENTO|FUNDACAO|ESCOLA|INSTITUTO DE DESENVOLVIMENTO|CENTRO FEDERAL|AGENCIA ESTADUAL|EMATER|EPAGRI|EPAMIG|IDR-PARANA|CODEVASF')
RE_REVENDA = re.compile(r'ATACAD|VETERI|\bCOM PROD|\bCOM DE PROD|COMERCIO|COMERCIAL|REPRESENTAC|DISTRIBUI|AGROVET|VETERINARI|CONSULTORIA|INSUMOS|AGROPECUARIA E COMERCIO|PRODUTOS AGROPECUARIOS|CASA DO PRODUTOR|AGRO PECUARIA COMERCIAL')
RE_COOP = re.compile(r'\bCOOP|COOPERATIVA|\bCOOPE\b')
RE_IC = re.compile(r'GENEX|CIALE|URUS|TRUEBREED|ALTA GENETICS')
TIPOS = ['Cliente final', 'Cooperativa', 'Revenda/consultoria', 'Público/ensino', 'Exportação', 'Intercompany/Genex', 'Direct Sales']
TIPOS_COMPORTAMENTO = {'Cliente final', 'Cooperativa'}


def tipo_conta(nome, dist, reg, exportacao):
    n = nome.upper()
    if RE_IC.search(n): return 'Intercompany/Genex'
    if n in exportacao or 'EXPORTA' in (dist + ' ' + reg).upper(): return 'Exportação'
    if 'CARRARA' in dist.upper(): return 'Direct Sales'
    if RE_PUBLICO.search(n): return 'Público/ensino'
    if RE_COOP.search(n): return 'Cooperativa'
    if RE_REVENDA.search(n): return 'Revenda/consultoria'
    return 'Cliente final'


def norm(s):
    return re.sub(r'\s+', ' ', str(s or '').strip()).upper()


def dias(a, b):
    return (pd.Timestamp(b) - pd.Timestamp(a)).days


# ---------- 1. classificação oficial ----------
def classificar(xlsx, painel, closing, work):
    subprocess.run([sys.executable, os.path.join(AQUI, 'extrair_classificador.py'), painel, work], check=True)
    df = pd.read_excel(xlsx, engine='openpyxl')
    df.columns = [norm(c) for c in df.columns]
    df['DATA'] = pd.to_datetime(df['DATA']).dt.strftime('%Y-%m-%d')
    df = df.fillna('')
    aoa = [list(df.columns)] + df.values.tolist()
    json.dump(aoa, open(os.path.join(work, 'bi_aoa.json'), 'w'), ensure_ascii=False, default=str)
    subprocess.run(['node', '--max-old-space-size=6000', os.path.join(AQUI, 'classificar.js'), work, closing], check=True)
    cols = ['cliente', 'date', 'codigo', 'produto', 'categoria', 'raca', 'subraca', 'qtd', 'valor', 'grupo', 'linha', 'dept', 'genexExcl',
            'dist', 'regional', 'vendedor', 'uf', 'municipio', 'glclass', 'pasta_bi']
    rows = pd.DataFrame(json.load(open(os.path.join(work, 'rows_cls.json'))), columns=cols)
    painel_actual = json.load(open(os.path.join(work, 'painel_actual.json')))
    return rows, painel_actual


# ---------- programas (listas dos dashs CRIA e Integra) ----------
def programas(cria_html, integra_html):
    out = {}
    for prog, f in (('cria', cria_html), ('integra', integra_html)):
        s = open(f, encoding='utf8').read()
        for v in ('BASE_CLIENTS', 'BASE_SAIDAS'):
            i = s.index('const ' + v + '=') + len('const ' + v + '=')
            obj, _ = json.JSONDecoder().raw_decode(s[i:])
            out[prog + ('' if v == 'BASE_CLIENTS' else '_saidas')] = obj
    return out


def main(xlsx, painel, cria_html, integra_html, closing, work, *extras):
    os.makedirs(work, exist_ok=True)
    rows, painel_actual = classificar(xlsx, painel, closing, work)
    known = json.load(open(os.path.join(work, 'known.json')))
    exportacao = set(norm(x) for x in known.get('exportacao', []))
    FIM = pd.Timestamp(closing)
    ini12 = (FIM - pd.DateOffset(months=12) + pd.Timedelta(days=1)).normalize()   # 12 meses móveis
    rows['d'] = pd.to_datetime(rows['date'])
    rows = rows[rows.d <= FIM]
    D = rows[rows.dept == 1].copy()

    # ---- conferência com o Painel (trava) ----
    real26 = D[(D.d >= '2026-01-01')].valor.sum()
    real25 = D[(D.d >= '2025-01-01') & (D.d <= '2025-12-31')].valor.sum()
    if abs(real26 - painel_actual['actual']['2026']) > 0.5:
        raise SystemExit(f'Realizado 2026 não bate com o Painel: {real26} x {painel_actual["actual"]["2026"]}')
    print(f'Conferência OK: Departamento jan–{FIM:%m}/2026 = R$ {real26:,.2f}')

    D['linha_a'] = [linha_de(g, l) for g, l in zip(D.grupo, D.linha)]
    D['pasta_a'] = D.linha_a.map(LINHA_PASTA)
    D.loc[D.grupo == 'ALTA ID', 'pasta_a'] = 'rt'
    D['nome'] = D.cliente.map(norm)

    # ---- contas e tipo ----
    info = D.sort_values('d').groupby('nome')[['dist', 'regional', 'vendedor', 'uf', 'municipio']].last()
    info['tipo'] = [tipo_conta(n, r.dist, r.regional, exportacao) for n, r in info.iterrows()]
    D = D.join(info[['tipo']], on='nome')

    # ---- realizado oficial por pasta (todas as contas, como o Painel) ----
    def soma_pasta(df):
        return {p: round(float(df[df.pasta_a == p].valor.sum()), 2) for p in PASTAS}
    jan_nov = lambda y: D[(D.d >= f'{y}-01-01') & (D.d <= f'{y}-{FIM:%m-%d}')]
    oficial = {'2025': soma_pasta(jan_nov(2025)), '2026': soma_pasta(jan_nov(2026)),
               'total2025': round(float(jan_nov(2025).valor.sum()), 2), 'total2026': round(float(real26), 2),
               'outros2026': round(float(jan_nov(2026)[jan_nov(2026).pasta_a.isna()].valor.sum()), 2),
               'painel2026': painel_actual['actual']['2026'], 'painel2025': painel_actual['actual']['2025']}
    por_tipo = D[D.d >= '2026-01-01'].groupby('tipo').agg(valor=('valor', 'sum'), contas=('nome', 'nunique'))
    oficial['por_tipo'] = {t: {'valor': round(float(r.valor), 2), 'contas': int(r.contas)} for t, r in por_tipo.iterrows()}

    # ---- base comportamental ----
    B = D[D.tipo.isin(TIPOS_COMPORTAMENTO) & D.linha_a.notna()].copy()
    V = B[B.valor > 0]   # compras (datas de compra); devoluções entram só no valor líquido
    contas = sorted(set(B.nome))
    idx = {n: i for i, n in enumerate(contas)}

    # ---- programas ----
    P = programas(cria_html, integra_html)
    todos_nomes = set(D.nome)
    prog_contas = {}
    vinculo = {}
    tecnico = {}
    for prog in ('cria', 'integra'):
        lig, sem = set(), []
        for c in P[prog]:
            nomes = {norm(c.get(k)) for k in ('cliente', 'nome2', 'nome3')} - {'', '.'}
            achou = nomes & todos_nomes
            if achou:
                lig |= achou
                for n in achou:
                    if c.get('tecnico'): tecnico.setdefault(n, set()).add(str(c['tecnico']).strip())
            else:
                sem.append(c.get('cliente'))
        prog_contas[prog] = lig
        said = set()
        for c in P[prog + '_saidas']:
            said |= ({norm(c.get(k)) for k in ('cliente', 'nome2', 'nome3')} - {'', '.'}) & todos_nomes
        prog_contas[prog + '_saidas'] = said - lig
        vinculo[prog] = {'cadastros': len(P[prog]), 'cadastros_ligados': len(P[prog]) - len(sem), 'contas': len(lig),
                         'sem_compra_ou_nome_diferente': sorted([s for s in sem if s])}
    compartilhadas = prog_contas['cria'] & prog_contas['integra']
    vinculo['compartilhadas'] = len(compartilhadas)
    vinculo['uniao'] = len(prog_contas['cria'] | prog_contas['integra'])

    # ---- features por conta ----
    j12 = V[V.d >= ini12]
    v12 = B[B.d >= ini12].groupby('nome').valor.sum()
    v12_pasta = B[B.d >= ini12].groupby(['nome', 'pasta_a']).valor.sum().unstack(fill_value=0)
    ytd26 = B[B.d >= '2026-01-01'].groupby('nome').valor.sum()
    ytd25 = B[(B.d >= '2025-01-01') & (B.d <= f'2025-{FIM:%m-%d}')].groupby('nome').valor.sum()
    meses12 = j12.groupby('nome').d.apply(lambda s: s.dt.to_period('M').nunique())
    ult = V.groupby('nome').d.max()
    prim = V.groupby('nome').d.min()
    linhas12 = j12.groupby('nome').linha_a.apply(set)
    linhas_all = V.groupby('nome').linha_a.apply(set)
    racas12 = j12[j12.pasta_a.isin(['eu', 'tr'])].groupby('nome').apply(lambda x: x.groupby('raca').qtd.sum().to_dict())
    doses12 = j12[j12.pasta_a.isin(['eu', 'tr'])].groupby('nome').qtd.sum()

    # perfil por regra: pasta predominante (>= 60% do R$ 12m) x relacionamento
    def perfil(n):
        if n not in v12_pasta.index or v12.get(n, 0) <= 0:
            return None, None
        row = v12_pasta.loc[n].clip(lower=0)
        tot = row.sum()
        if tot <= 0: return None, None
        top = row.idxmax()
        pasta = top if row[top] / tot >= 0.6 else 'div'
        m = meses12.get(n, 0); nl = len(linhas12.get(n, ()))
        nivel = 'fiel' if (m >= 6 and nl >= 2) or m >= 9 else 'recorrente' if m >= 3 else 'pontual'
        return pasta, nivel

    # intervalos habituais por linha (todas as datas de compra distintas)
    datas = V.groupby(['nome', 'linha_a']).d.apply(lambda s: sorted(set(s)))

    sinais = defaultdict(list)
    habitos = {}
    for (n, l), ds in datas.items():
        if len(ds) < 3: continue
        gaps = np.diff([x.value // 86400_000_000_000 for x in ds])
        g = float(np.median(gaps))
        if g < 7: g = 7.0
        d_ult = dias(ds[-1], FIM)
        habitos[(n, l)] = (g, d_ult, len(ds))
        if d_ult > 2 * g and d_ult > g + 45 and d_ult <= 365:
            sinais[n].append({'t': 'atraso', 'l': l, 'g': round(g), 'd': d_ult, 'n': len(ds),
                              'txt': f'{LINHA_NOME[l]}: comprava a cada {round(g)} dias, está há {d_ult} dias sem comprar.'})
        elif g <= d_ult <= 2 * g and d_ult <= 365:
            sinais[n].append({'t': 'previsto', 'l': l, 'g': round(g), 'd': d_ult, 'n': len(ds),
                              'txt': f'{LINHA_NOME[l]}: compra a cada {round(g)} dias; a próxima compra deve vir agora (última há {d_ult} dias).'})

    # conta inteira parada: comprava com frequência e sumiu
    meses_all = V.groupby('nome').d.apply(lambda s: s.dt.to_period('M').nunique())
    for n in contas:
        if n not in ult.index: continue
        d_ult = dias(ult[n], FIM)
        if d_ult > 180 and meses_all.get(n, 0) >= 3:
            sinais[n].append({'t': 'parado', 'l': None, 'd': d_ult, 'n': int(meses_all.get(n, 0)),
                              'txt': f'Comprou em {int(meses_all.get(n, 0))} meses desde jan/2025 e está há {d_ult} dias sem comprar nada do Leite.'})

    # cliente novo sem segunda compra
    novos = [n for n in contas if n in prim.index and prim[n] >= pd.Timestamp('2026-01-01')]
    datas_conta = V.groupby('nome').d.apply(lambda s: sorted(set(s)))
    novos_seg = {'total': len(novos), 'com_segunda_90d': 0, 'elegiveis_90d': 0}
    for n in novos:
        ds = datas_conta[n]
        if dias(ds[0], FIM) < 90: continue
        novos_seg['elegiveis_90d'] += 1
        if len(ds) > 1 and dias(ds[0], ds[1]) <= 90:
            novos_seg['com_segunda_90d'] += 1
        elif len(ds) == 1:
            sinais[n].append({'t': 'novo', 'l': None, 'd': dias(ds[0], FIM),
                              'txt': f'Cliente novo: primeira compra em {ds[0]:%d/%m/%Y} e nenhuma outra desde então.'})

    # ---- lacunas (perguntas para o técnico) e associação ----
    PARES = [
        ('col', 'lyte', 'complemento', 'Compra colostro e não compra AltaLYTE. Como faz a hidratação dos bezerros com diarreia?'),
        ('lyte', 'col', 'complemento', 'Compra AltaLYTE e não compra colostro da Alta. Como garante a colostragem?'),
        ('estrotect', 'scratche', 'alternativa', 'Usa Estrotect e não ScratchE. Qual método de detecção de cio usa no restante do rebanho?'),
        ('acw', 'vas', 'complemento', 'Tem Alta Cow Watch e não tem VAS. Qual software de gestão usa?'),
        ('vas', 'acw', 'complemento', 'Tem VAS e não tem Alta Cow Watch. Como monitora cio e saúde?'),
        ('eu_conv', 'eu_sex', 'adoção', 'Compra só Europeu convencional. Já avaliou sexado nas novilhas?'),
        ('tr_conv', 'tr_sex', 'adoção', 'Compra só Tropical convencional. Já avaliou sexado nas novilhas?'),
    ]

    def tem(linhas, chave):
        if chave == 'col': return bool(linhas & {'col_pac', 'col_bal', 'sos'})
        if chave == 'sexado': return bool(linhas & {'eu_sex', 'tr_sex'})
        return chave in linhas
    NOME_CHAVE = dict(LINHA_NOME, col='Colostro (qualquer)', sexado='Sêmen sexado (qualquer)')

    univ12 = [n for n in contas if n in linhas12.index]
    pares_out = []
    # sequência de 90 dias: corte = FIM - 90 dias
    corte = FIM - pd.Timedelta(days=91)
    jan_seq = V[(V.d > corte - pd.DateOffset(months=12)) & (V.d <= corte)].groupby('nome').linha_a.apply(set)
    depois = V[V.d > corte].groupby('nome').linha_a.apply(set)
    for a, b, tipo, pergunta in PARES:
        nA = sum(1 for n in univ12 if tem(linhas12[n], a))
        nB = sum(1 for n in univ12 if tem(linhas12[n], b))
        nAB = sum(1 for n in univ12 if tem(linhas12[n], a) and tem(linhas12[n], b))
        conf = nAB / nA if nA else 0
        base = nB / len(univ12)
        # sequência
        semB = [n for n in jan_seq.index if not tem(jan_seq[n], b)]
        semB_A = [n for n in semB if tem(jan_seq[n], a)]
        adq = lambda ns: sum(1 for n in ns if n in depois.index and tem(depois[n], b))
        sA, s0 = adq(semB_A), adq(semB)
        lacunas = [n for n in univ12 if tem(linhas12[n], a) and not tem(linhas12[n], b)]
        if a in ('eu_conv', 'tr_conv'):   # só quem compra com alguma frequência
            lacunas = [n for n in lacunas if meses12.get(n, 0) >= 3]
        apoio = (conf / base if base else 0) >= 1.1 and (sA / len(semB_A) if semB_A else 0) > (s0 / len(semB) if semB else 0)
        for n in (lacunas if apoio else []):
            sinais[n].append({'t': 'lacuna', 'l': b if b not in ('col',) else 'col_pac', 'k': f'{a}>{b}', 'tipo': tipo, 'txt': pergunta})
        pares_out.append({'a': a, 'b': b, 'an': NOME_CHAVE[a], 'bn': NOME_CHAVE[b], 'tipo': tipo, 'pergunta': pergunta,
                          'nA': nA, 'nB': nB, 'nAB': nAB, 'conf': round(conf, 4), 'base': round(base, 4),
                          'lift': round(conf / base, 2) if base else None,
                          'seq_nA': len(semB_A), 'seq_adqA': sA, 'seq_n0': len(semB), 'seq_adq0': s0,
                          'lacunas': len(lacunas), 'vira_sinal': bool(apoio), 'baixa_evidencia': nAB < 30 or sA < 10})

    # matriz de associação entre linhas (12 meses)
    M = pd.DataFrame([{l: (l in linhas12[n]) for l in LINHAS} for n in univ12], index=univ12)
    freq = M.mean()
    assoc = []
    for a in LINHAS:
        for b in LINHAS:
            if a == b: continue
            nA = int(M[a].sum()); nAB = int((M[a] & M[b]).sum())
            if nA == 0: continue
            conf = nAB / nA
            assoc.append([a, b, nA, nAB, round(conf, 4), round(conf / freq[b], 2) if freq[b] else None])

    # ---- tabela de contas ----
    def prioridade(n, ss):
        v = float(v12.get(n, 0))
        risco = any(s['t'] in ('atraso', 'parado') for s in ss)
        if risco and v >= 20000: return 1
        if (risco or any(s['t'] in ('lacuna', 'novo') for s in ss)) and v >= 10000: return 2
        if ss: return 3
        return 4
    contas_out = []
    perfis_cont = Counter()
    for n in contas:
        pasta, nivel = perfil(n)
        ss = sinais.get(n, [])
        pr = prioridade(n, ss)
        progs = ''.join(k for k, p in (('C', 'cria'), ('I', 'integra')) if n in prog_contas[p])
        if pasta: perfis_cont[(pasta, nivel)] += 1
        r = info.loc[n]
        contas_out.append({
            'n': n, 'ti': r.tipo, 'di': r.dist, 're': r.regional, 've': r.vendedor, 'uf': r.uf, 'mu': r.municipio,
            'pg': progs, 'ps': 'C' if n in prog_contas['cria_saidas'] else ('I' if n in prog_contas['integra_saidas'] else ''),
            'te': sorted(tecnico.get(n, [])), 'pf': pasta, 'nv': nivel,
            'v12': round(float(v12.get(n, 0))), 'a26': round(float(ytd26.get(n, 0))), 'a25': round(float(ytd25.get(n, 0))),
            'vp': {p: round(float(v12_pasta.loc[n, p])) for p in PASTAS if n in v12_pasta.index and p in v12_pasta.columns and v12_pasta.loc[n, p] != 0},
            'm12': int(meses12.get(n, 0)), 'ul': ult[n].strftime('%Y-%m-%d') if n in ult.index else None,
            'pr1': prim[n].strftime('%Y-%m-%d') if n in prim.index else None,
            'l12': sorted(linhas12.get(n, set())), 'la': sorted(linhas_all.get(n, set())),
            'rc': {k: int(v) for k, v in (racas12.get(n, {}) if n in racas12.index else {}).items()}, 'ds': int(doses12.get(n, 0)),
            'si': ss, 'pri': pr})

    # histórico mensal por conta e pasta (ficha do cliente)
    B['mes'] = B.d.dt.strftime('%Y-%m')
    meses_lista = sorted(B.mes.unique())
    hist = B.groupby(['nome', 'mes', 'pasta_a']).valor.sum().round(0)
    hist_out = defaultdict(list)
    mi = {m: i for i, m in enumerate(meses_lista)}
    pi = {p: i for i, p in enumerate(PASTAS)}
    for (n, m, p), v in hist.items():
        if v: hist_out[n].append([mi[m], pi[p], int(v)])

    # ---- programas x departamento x pares ----
    def grupo_stats(ns):
        ns = [n for n in ns if n in idx]
        if not ns: return None
        c = [contas_out[idx[n]] for n in ns]
        com12 = [x for x in c if x['v12'] > 0]
        comprou25 = [x for x in c if x['a25'] > 0]
        voltou = [x for x in comprou25 if x['a26'] > 0]
        pen = {l: round(sum(1 for x in com12 if l in x['l12']) / len(com12), 4) if com12 else 0 for l in LINHAS}
        return {'contas': len(c), 'ativas12': len(com12), 'v12': sum(x['v12'] for x in c),
                'v12_medio': round(np.mean([x['v12'] for x in com12])) if com12 else 0,
                'v12_mediana': round(float(np.median([x['v12'] for x in com12]))) if com12 else 0,
                'linhas_medias': round(float(np.mean([len(x['l12']) for x in com12])), 2) if com12 else 0,
                'compraram25': len(comprou25), 'voltaram26': len(voltou),
                'recompra': round(len(voltou) / len(comprou25), 4) if comprou25 else None,
                'atraso': sum(1 for x in c if any(s['t'] in ('atraso', 'parado') for s in x['si'])),
                'pen': pen,
                'perfis': Counter(f"{x['pf']}|{x['nv']}" for x in com12 if x['pf'])}
    prog_stats = {'dept': grupo_stats(contas)}
    for p in ('cria', 'integra'):
        g = grupo_stats(prog_contas[p])
        prog_stats[p] = g
        # pares: mesmo perfil, fora dos programas, peso igual ao do programa
        perf = Counter(f"{contas_out[idx[n]]['pf']}|{contas_out[idx[n]]['nv']}" for n in prog_contas[p] if n in idx and contas_out[idx[n]]['pf'])
        fora = [x for x in contas_out if not x['pg'] and x['v12'] > 0]
        pares_pen = {l: 0.0 for l in LINHAS}; pares_rec_num = 0.0; pares_rec_den = 0.0; peso_tot = 0
        pares_n = 0
        for k, w in perf.items():
            grp = [x for x in fora if f"{x['pf']}|{x['nv']}" == k]
            if len(grp) < 20: continue
            pares_n += len(grp)
            peso_tot += w
            for l in LINHAS:
                pares_pen[l] += w * sum(1 for x in grp if l in x['l12']) / len(grp)
        # recompra dos pares: mesma faixa de compra em jan–nov/25, fora dos programas
        # (sem exigir compra nos últimos 12 meses, senão a comparação fica viciada)
        faixa = lambda v: 0 if v < 2000 else 1 if v < 10000 else 2 if v < 50000 else 3
        prog25 = Counter(faixa(contas_out[idx[n]]['a25']) for n in prog_contas[p] if n in idx and contas_out[idx[n]]['a25'] > 0)
        fora25 = [x for x in contas_out if not x['pg'] and not x['ps'] and x['a25'] > 0]
        for fx, w in prog25.items():
            grp25 = [x for x in fora25 if faixa(x['a25']) == fx]
            if grp25:
                pares_rec_num += w * sum(1 for x in grp25 if x['a26'] > 0) / len(grp25); pares_rec_den += w
        prog_stats[p + '_pares'] = {'pen': {l: round(v / peso_tot, 4) for l, v in pares_pen.items()} if peso_tot else None,
                                    'recompra': round(pares_rec_num / pares_rec_den, 4) if pares_rec_den else None,
                                    'contas': pares_n, 'cobertura': round(peso_tot / max(1, sum(perf.values())), 3)}
    for k, v in list(prog_stats.items()):
        if v and 'perfis' in v: v['perfis'] = dict(v['perfis'])

    # candidatos parecidos (fora dos programas): perfil "fiel" com 2+ linhas de Neonatos/R&T/Precisão e sêmen
    tec = {'col_pac', 'col_bal', 'lyte', 'estrotect', 'scratche', 'cal24', 'vas', 'acw'}
    candidatos = [x['n'] for x in contas_out if not x['pg'] and not x['ps'] and x['v12'] >= 20000
                  and len(set(x['l12']) & tec) >= 2 and set(x['l12']) & {'eu_conv', 'eu_sex', 'tr_conv', 'tr_sex'}]
    for n in candidatos:
        x = contas_out[idx[n]]
        x['si'].append({'t': 'candidato', 'l': None, 'txt': 'Perfil parecido com clientes Alta CRIA/Integra (sêmen + 2 ou mais produtos de Neonatos, R&T ou Precisão, R$ 20 mil+ em 12 meses). Avaliar convite.'})

    # ---- validação temporal do risco (90 dias) ----
    from sklearn.linear_model import LogisticRegression
    from sklearn.ensemble import GradientBoostingClassifier
    from sklearn.metrics import roc_auc_score

    def feats(c):
        w = V[(V.d > c - pd.DateOffset(months=12)) & (V.d <= c)]
        g = w.groupby('nome')
        f = pd.DataFrame({'valor': g.valor.sum(), 'meses': g.d.apply(lambda s: s.dt.to_period('M').nunique()),
                          'dias_ult': g.d.max().rsub(c).dt.days, 'linhas': g.linha_a.nunique(), 'pastas': g.pasta_a.nunique()})
        # atraso relativo: dias desde a última compra / intervalo habitual (mediana)
        def rel(s):
            ds = sorted(set(s))
            if len(ds) < 3: return np.nan
            gm = max(7, float(np.median(np.diff([x.value // 86400_000_000_000 for x in ds]))))
            return (c - ds[-1]).days / gm
        f['atraso_rel'] = g.d.apply(rel)
        f['log_valor'] = np.log1p(f.valor.clip(lower=0))
        return f

    def alvo(f, c):
        nxt = set(V[(V.d > c) & (V.d <= c + pd.Timedelta(days=90))].nome)
        return np.array([0 if n in nxt else 1 for n in f.index])   # 1 = não comprou em 90 dias

    c_tr, c_te = FIM - pd.Timedelta(days=183), FIM - pd.Timedelta(days=91)
    Ftr, Fte = feats(c_tr), feats(c_te)
    ytr, yte = alvo(Ftr, c_tr), alvo(Fte, c_te)
    cols_m = ['log_valor', 'meses', 'dias_ult', 'linhas', 'pastas']
    Xtr = Ftr[cols_m].copy(); Xtr['atraso_rel'] = Ftr.atraso_rel.fillna(Ftr.dias_ult / 90); Xtr['tem_habito'] = Ftr.atraso_rel.notna().astype(int)
    Xte = Fte[cols_m].copy(); Xte['atraso_rel'] = Fte.atraso_rel.fillna(Fte.dias_ult / 90); Xte['tem_habito'] = Fte.atraso_rel.notna().astype(int)
    lr = LogisticRegression(max_iter=2000).fit((Xtr - Xtr.mean()) / Xtr.std(), ytr)
    p_lr = lr.predict_proba((Xte - Xtr.mean()) / Xtr.std())[:, 1]
    gb = GradientBoostingClassifier(random_state=1, max_depth=3, n_estimators=200, learning_rate=0.05).fit(Xtr, ytr)
    p_gb = gb.predict_proba(Xte)[:, 1]
    regras = {'Recência (dias sem comprar)': Fte.dias_ult.values,
              'Recompra atrasada (dias ÷ intervalo habitual)': Xte.atraso_rel.values,
              'Regressão logística': p_lr, 'Gradient boosting': p_gb}

    def topk(score, y, frac=0.1):
        k = max(1, int(len(y) * frac)); o = np.argsort(-score)[:k]
        return float(y[o].mean())
    prog_te = {p: np.array([n in prog_contas[p] for n in Fte.index]) for p in ('cria', 'integra')}
    alto = np.array([x > 20000 for x in Fte.valor])
    valid = {'corte_treino': c_tr.strftime('%Y-%m-%d'), 'corte_teste': c_te.strftime('%Y-%m-%d'),
             'n_treino': int(len(ytr)), 'n_teste': int(len(yte)), 'taxa_teste': round(float(yte.mean()), 4), 'modelos': []}
    for nome, sc in regras.items():
        r = {'nome': nome, 'auc': round(float(roc_auc_score(yte, sc)), 3), 'top10': round(topk(sc, yte), 4)}
        for p, msk in list(prog_te.items()) + [('acima20mil', alto)]:
            if msk.sum() >= 30 and len(set(yte[msk])) > 1:
                r['auc_' + p] = round(float(roc_auc_score(yte[msk], sc[msk])), 3)
                r['n_' + p] = int(msk.sum()); r['taxa_' + p] = round(float(yte[msk].mean()), 4)
        valid['modelos'].append(r)
    # calibração da regressão por faixa
    cal = pd.DataFrame({'p': p_lr, 'y': yte}); cal['faixa'] = pd.qcut(cal.p, 5, labels=False, duplicates='drop')
    valid['calibracao'] = [[round(float(g.p.mean()), 3), round(float(g.y.mean()), 3), int(len(g))] for _, g in cal.groupby('faixa')]


    # ---- chance de compra nos próximos 90 dias (regressão logística, EM HOMOLOGAÇÃO) ----
    # treina no corte mais recente com resultado conhecido e aplica na data de fechamento
    lr2 = LogisticRegression(max_iter=2000).fit((Xte - Xte.mean()) / Xte.std(), yte)
    Fn = feats(FIM)
    Xn = Fn[cols_m].copy(); Xn['atraso_rel'] = Fn.atraso_rel.fillna(Fn.dias_ult / 90); Xn['tem_habito'] = Fn.atraso_rel.notna().astype(int)
    pc = 1 - lr2.predict_proba((Xn - Xte.mean()) / Xte.std())[:, 1]   # chance de comprar
    chance = dict(zip(Fn.index, pc))
    valid['faixas'] = {'alta': '>= 40%', 'media': '20% a 40%', 'baixa': '< 20%'}
    # conferência das faixas no teste (modelo do treino aplicado ao corte de teste)
    pt = 1 - p_lr
    for nomef, lo, hi in (('alta', .4, 1.01), ('media', .2, .4), ('baixa', 0, .2)):
        m_ = (pt >= lo) & (pt < hi)
        valid.setdefault('faixas_teste', {})[nomef] = {'contas': int(m_.sum()), 'compraram': round(float(1 - yte[m_].mean()), 4) if m_.sum() else None}
    for x in contas_out:
        c_ = chance.get(x['n'])
        x['ch'] = None if c_ is None else round(float(c_), 3)
        x['fx'] = None if c_ is None else ('alta' if c_ >= .4 else 'media' if c_ >= .2 else 'baixa')
        if x['fx'] == 'baixa' and x['m12'] >= 6 and x['v12'] >= 20000 and x['pri'] > 1:
            x['si'].append({'t': 'queda', 'l': None, 'txt': f"Comprou em {x['m12']} dos últimos 12 meses, mas o padrão recente indica chance baixa de compra nos próximos 90 dias."})
            x['pri'] = 1

    # ---- previsão por trimestre (teste com origem respeitada) ----
    Dm = D[D.pasta_a.notna()].copy(); Dm['q'] = Dm.d.dt.to_period('Q')
    qt = Dm.groupby(['pasta_a', 'q']).valor.sum().unstack(0).fillna(0)
    fc = []
    for q in [pd.Period('2026Q1'), pd.Period('2026Q2'), pd.Period('2026Q3')]:
        origem = q.start_time - pd.Timedelta(days=1)
        for p in PASTAS:
            base = qt.loc[q - 4, p] if (q - 4) in qt.index else 0
            # crescimento acumulado do ano até a origem (sem olhar o trimestre previsto)
            a = Dm[(Dm.pasta_a == p) & (Dm.d >= '2026-01-01') & (Dm.d <= origem)].valor.sum()
            b = Dm[(Dm.pasta_a == p) & (Dm.d >= '2025-01-01') & (Dm.d <= origem - pd.DateOffset(years=1))].valor.sum()
            g = a / b if b > 0 and a > 0 else 1.0
            real = qt.loc[q, p]
            fc.append({'q': str(q), 'pasta': p, 'ingenuo': round(float(base)), 'previsto': round(float(base * g)), 'real': round(float(real)), 'cresc_origem': round(float(g), 3)})
    fcd = pd.DataFrame(fc)
    wape = {}
    for p in PASTAS + ['todas']:
        x = fcd if p == 'todas' else fcd[fcd.pasta == p]
        wape[p] = {'wape': round(float((x.previsto - x.real).abs().sum() / x.real.abs().sum()), 4),
                   'vies': round(float((x.previsto - x.real).sum() / x.real.abs().sum()), 4),
                   'wape_ingenuo': round(float((x.ingenuo - x.real).abs().sum() / x.real.abs().sum()), 4)}
    # mensal: erro do mesmo método, para mostrar por que não prometemos mês
    Dm['m'] = Dm.d.dt.to_period('M')
    mt = Dm.groupby('m').valor.sum()
    errs = []
    for m in pd.period_range('2026-02', FIM.to_period('M'), freq='M'):
        origem = m.start_time - pd.Timedelta(days=1)
        a = Dm[(Dm.d >= '2026-01-01') & (Dm.d <= origem)].valor.sum(); b = Dm[(Dm.d >= '2025-01-01') & (Dm.d <= origem - pd.DateOffset(years=1))].valor.sum()
        prev = mt.get(m - 12, 0) * (a / b if b else 1)
        errs.append((abs(prev - mt[m]), mt[m]))
    wape['mensal_todas'] = round(sum(e for e, _ in errs) / sum(r for _, r in errs), 4)

    # ---- série mensal oficial por pasta (todas as contas) ----
    serie = Dm.groupby([Dm.d.dt.strftime('%Y-%m'), 'pasta_a']).valor.sum().unstack(fill_value=0).round(0)
    serie_out = {'meses': list(serie.index), 'pastas': {p: [int(v) for v in serie[p]] if p in serie else [] for p in PASTAS}}

    # ---- raças por pasta (12 meses, contas da base) ----
    racas = j12[j12.pasta_a.isin(['eu', 'tr'])].groupby(['pasta_a', 'raca']).agg(doses=('qtd', 'sum'), valor=('valor', 'sum'), contas=('nome', 'nunique'))
    sexado = j12[j12.pasta_a.isin(['eu', 'tr'])].assign(sex=lambda x: x.linha_a.str.endswith('sex')).groupby(['pasta_a', 'raca', 'sex']).qtd.sum()
    racas_out = []
    for (p, r), x in racas.iterrows():
        s = float(sexado.get((p, r, True), 0)); tot = float(x.doses)
        racas_out.append({'pasta': p, 'raca': r, 'nome': RACA_NOME.get(r, r), 'doses': int(tot), 'valor': round(float(x.valor)), 'contas': int(x.contas),
                          'pct_sexado': round(s / tot, 4) if tot else 0})

    # ---- distribuição de perfis ----
    perfis_out = defaultdict(lambda: {'contas': 0, 'v12': 0})
    for x in contas_out:
        if x['pf']:
            k = f"{x['pf']}|{x['nv']}"; perfis_out[k]['contas'] += 1; perfis_out[k]['v12'] += x['v12']

    meta = {'versao_motor': MOTOR_VERSAO, 'gerado_em': dt.datetime.now().strftime('%Y-%m-%d %H:%M'),
            'fonte': os.path.basename(xlsx), 'painel': os.path.basename(painel), 'cria': os.path.basename(cria_html), 'integra': os.path.basename(integra_html),
            'fechamento': closing, 'janela12': [ini12.strftime('%Y-%m-%d'), closing], 'linhas_bi': int(len(rows)),
            'contas_base': len(contas), 'contas_ativas12': len(univ12), 'tipos_base': sorted(TIPOS_COMPORTAMENTO)}
    dados = {'meta': meta, 'oficial': oficial, 'pastas': PASTAS, 'pasta_nome': PASTA_NOME, 'linhas': LINHAS, 'linha_nome': LINHA_NOME,
             'linha_pasta': LINHA_PASTA, 'meses': meses_lista, 'contas': contas_out, 'hist': {n: hist_out[n] for n in contas},
             'pares': pares_out, 'assoc': assoc, 'freq': {l: round(float(freq[l]), 4) for l in LINHAS}, 'programas': prog_stats, 'vinculo': vinculo,
             'novos': novos_seg, 'validacao': valid, 'previsao': {'trimestres': fc, 'erro': wape}, 'serie': serie_out,
             'racas': racas_out, 'perfis': dict(perfis_out), 'candidatos': len(candidatos)}
    # ---- achados (o que a IA aprendeu, por pasta e no geral) ----
    sys.path.insert(0, AQUI)
    import achados as AC
    ach = AC.calcular(D, FIM, prog_contas, dados)
    # ---- cruzamentos: Power BI × ASBIA × dashs Colostro e AltaLYTE (aba Mercado ASBIA, Neonatos, Geral) ----
    if extras:
        import cruzamentos as CZ
        cz = CZ.calcular(D, FIM, dados, ach, *extras)
        print('cruzamentos:', cz)
    manter = set(ach.pop('contas_listas'))   # o dash leva só as fazendas citadas nas listas
    dados['contas'] = [c for c in contas_out if c['n'] in manter]
    dados['hist'] = {n: hist_out[n] for n in contas if n in manter}
    dados['achados'] = ach
    json.dump(dados, open(os.path.join(work, 'intel_dados.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print('contas na base:', len(contas), '| ativas 12m:', len(univ12), '| candidatos:', len(candidatos))
    print('vínculo:', {k: (v if not isinstance(v, dict) else {kk: vv for kk, vv in v.items() if kk != 'sem_compra_ou_nome_diferente'}) for k, v in vinculo.items()})
    print('validação:', json.dumps(valid['modelos'], ensure_ascii=False))
    print('previsão:', wape)


if __name__ == '__main__':
    if len(sys.argv) not in (7, 11):
        raise SystemExit(__doc__)
    main(*sys.argv[1:11])
