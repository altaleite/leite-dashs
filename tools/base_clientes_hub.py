"""Gera base_clientes_alta.csv: todos os clientes da Alta (vendas de 2025 em diante),
para a busca do "Novo cliente" no Alta CRIA Hub.

Faz parte da atualização mensal dos dashs: gere o CSV na mesma pasta dos HTMLs novos
(leite_alta_novas_versoes/) e rode tools/gerar.py. O gerar.py criptografa o CSV em
data/hub/<id>.bin (mesma chave todo mês, em chaves.json > hub > clientes), e o Hub lê
de lá sozinho. Nenhum passo manual no Hub.

Fontes (mesma regra dos dashs a partir de 02/12/2026):
  - Power BI (DadosGerenteVendasNew*.xlsx): referência. Dá a lista de nomes, valor
    vendido (PRECO x QUANTIDADE), última compra, distrital, regional, vendedor, cidade/UF.
  - Zip distrital (Vendas_distritais_*.zip): completa o que o Power BI não tem
    (CPF/CNPJ, perfil Leite/Corte, gerente regional, vendedor principal) e traz nomes
    que só aparecem nele.
  2024 fica fora.

Uso:
  python3 -I tools/base_clientes_hub.py POWERBI.xlsx ZIP_NOVO.zip [ZIP_ANTIGO.zip] SAIDA.csv
O zip antigo é opcional: dele só entra o Peixoto (2025+), que sumiu do zip de nov/26.

Mês que não está no Power BI (dez/26 em diante, tools/ssrs/LEIA-ME.md): somar o CSV do SSRS
(VendasPorPeriodoAnalitico) com --ssrs. Vale a mesma regra dos dashs: o Power BI fica até a véspera do
primeiro mês do CSV e o CSV entra dali em diante.
  python3 -I tools/base_clientes_hub.py POWERBI.xlsx ZIP_NOVO.zip ZIP_ANTIGO.zip SAIDA.csv --ssrs VENDAS_DEZ.csv [...]
De 27/12/2026 em diante o mês vem no Excel do BI (colunas do BI + NOTA FISCAL e PERFIL): --bi no lugar de --ssrs.
  python3 -I tools/base_clientes_hub.py POWERBI.xlsx ZIP_NOVO.zip ZIP_ANTIGO.zip SAIDA.csv --bi vendas-2026-12-fechado.xlsx [...]
O Excel não traz CPF/CNPJ: cliente que só existe nele entra sem CPF. PERFIL "Confirmar" fica em branco.
O tools/entradas_hub.py não deixa publicar se esta lista ficar mais velha que o dash Integra.
"""
import csv
import io
import re
import sys
import unicodedata
import zipfile

import pandas as pd


def norm(s):
    s = unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode()
    return re.sub(r'\s+', ' ', s).strip().upper()


def limpa(s):
    s = '' if s is None or (isinstance(s, float) and pd.isna(s)) else str(s)
    return re.sub(r'\s+', ' ', s).strip()


def ler_zip(path, so=None):
    out = []
    with zipfile.ZipFile(path) as z:
        for n in z.namelist():
            if not n.lower().endswith('.xlsx'):
                continue
            if so and so.lower() not in n.lower():
                continue
            df = pd.read_excel(io.BytesIO(z.read(n)), dtype=str)
            df.columns = [c.strip() for c in df.columns]
            out.append(df)
    return pd.concat(out, ignore_index=True) if out else pd.DataFrame()


def br(s):
    return pd.to_numeric(s.fillna('0').str.strip().str.replace('.', '', regex=False).str.replace(',', '.', regex=False), errors='coerce').fillna(0)


def ler_ssrs(paths):
    """CSV do SSRS -> (layout do Power BI, layout do zip), só com as colunas usadas aqui."""
    c = pd.concat([pd.read_csv(p, dtype=str, encoding='utf-8-sig') for p in paths], ignore_index=True)
    c = c.apply(lambda s: s.str.strip())
    dt = pd.to_datetime(c['DATEISSUE'], format='%d/%m/%Y')
    cid = c['CITY'].fillna('').str.rsplit('-', n=1)
    vend = c['SRNAME'].fillna(c['DMNAME'])
    pb = pd.DataFrame({'DATA': dt, 'CLIENTE': c['CMNAME'], 'MUNICIPIO': cid.str[-1].str.strip() + ' ' + cid.str[0].str.strip(),
                       'REGIONAL': c['REVENUEBU1'].str.upper(), 'DISTRITAL': c['DMNAME'], 'VENDEDOR': vend,
                       'PRECO': br(c['PRICEPERUNIT']), 'QUANTIDADE': br(c['QUANTITYORDERED'])})
    z = pd.DataFrame({'Ano': dt.dt.year, 'Dt. Faturamento': dt, 'Valor  Venda': br(c['VALUEORDERED']), 'Nome Cliente': c['CMNAME'],
                      'Município': c['CITY'], 'Perfil': c['Textbox6'], 'CPF CNPJ': c['CPF_CNPJ'], 'Gerente Regional': c['RMNAME'],
                      'Regional': c['REVENUEBU1'], 'Gerente Distrital': c['DMNAME'], 'Vendedor Principal': c['NOME_VEND_PRINC']})
    return pb, z


def ler_bi(paths):
    d = pd.concat([pd.read_excel(p, sheet_name=0) for p in paths], ignore_index=True)
    d['DATA'] = pd.to_datetime(d['DATA'])
    return d


def juntar_perfil(a, b):
    v = {x for p in (a, b) for x in (('Leite', 'Corte') if p == 'Ambos' else (p,)) if x}
    return 'Ambos' if len(v) == 2 else (v.pop() if v else '')


def main(a, ssrs=(), bi=()):
    pb_path, zip_novo = a[0], a[1]
    zip_antigo = a[2] if len(a) == 4 else None
    saida = a[-1]

    # ---------- Power BI ----------
    pb = pd.read_excel(pb_path)
    pb['DATA'] = pd.to_datetime(pb['DATA'])
    pb = pb[pb['DATA'].dt.year >= 2025]
    z_ssrs = None
    if ssrs:
        novo, z_ssrs = ler_ssrs(ssrs)
        corte = novo['DATA'].min().replace(day=1)
        pb = pd.concat([pb[pb['DATA'] < corte], novo], ignore_index=True)
        print(f"SSRS: {len(novo)} linhas de {novo['DATA'].min():%d/%m/%Y} a {novo['DATA'].max():%d/%m/%Y}; Power BI até {corte - pd.Timedelta(days=1):%d/%m/%Y}")
    perfil_bi = {}
    if bi:
        novo = ler_bi(bi)
        corte = novo['DATA'].min().replace(day=1)
        pb = pd.concat([pb[pb['DATA'] < corte], novo[[c for c in pb.columns if c in novo.columns]]], ignore_index=True)
        for c, p in zip(novo['CLIENTE'], novo['PERFIL'].map(limpa).str.title()):
            if p in ('Leite', 'Corte', 'Ambos'):
                perfil_bi[norm(c)] = juntar_perfil(perfil_bi.get(norm(c), ''), p)
        print(f"BI: {len(novo)} linhas de {novo['DATA'].min():%d/%m/%Y} a {novo['DATA'].max():%d/%m/%Y}; Power BI até {corte - pd.Timedelta(days=1):%d/%m/%Y}")
    pb = pb.copy()
    pb['valor'] = pb['PRECO'].astype(float) * pb['QUANTIDADE'].astype(float)
    pb['k'] = pb['CLIENTE'].map(norm)
    pb = pb.sort_values('DATA')
    # linha sem distrital/vendedor (acontece no SSRS): vale o último preenchido do cliente
    cad = ['REGIONAL', 'DISTRITAL', 'VENDEDOR']
    pb[cad] = pb.groupby('k')[cad].ffill()
    base = {}
    for k, g in pb.groupby('k'):
        u = g.iloc[-1]
        mun = limpa(u['MUNICIPIO'])
        uf = mun[:2] if re.match(r'^[A-Z]{2} ', mun) else ''
        base[k] = {
            'cliente': limpa(u['CLIENTE']), 'cpfCnpj': '', 'municipio': mun[3:].title() if uf else mun.title(),
            'estado': uf, 'regional': limpa(u['REGIONAL']), 'distrital': limpa(u['DISTRITAL']).title(),
            'gerReg': '', 'vendedor': limpa(u['VENDEDOR']).title(), 'perfil': '',
            'ult': u['DATA'].strftime('%Y-%m-%d'), 'valor': float(g['valor'].sum()),
        }

    # ---------- Zip distrital ----------
    z = ler_zip(zip_novo)
    if zip_antigo:
        p = ler_zip(zip_antigo, 'Peixoto')
        if len(p):
            p = p[pd.to_numeric(p['Ano'], errors='coerce') >= 2025]
            z = pd.concat([z, p], ignore_index=True)
    if z_ssrs is not None:
        z = pd.concat([z, z_ssrs], ignore_index=True)
    z = z[pd.to_numeric(z['Ano'], errors='coerce') >= 2025].copy()
    z['dt'] = pd.to_datetime(z['Dt. Faturamento'], errors='coerce')
    z['v'] = pd.to_numeric(z['Valor  Venda'], errors='coerce').fillna(0)
    z['k'] = z['Nome Cliente'].map(norm)
    z = z.sort_values('dt')
    so_zip = 0
    for k, g in z.groupby('k'):
        u = g.iloc[-1]
        cid = limpa(u['Município'])
        m = re.match(r'^(.*)-([A-Z]{2})$', cid)
        perfis = set(g['Perfil'].dropna().map(limpa).str.upper())
        perfil = 'Ambos' if {'LEITE', 'CORTE'} <= perfis else ('Leite' if 'LEITE' in perfis else ('Corte' if 'CORTE' in perfis else ''))
        extra = {
            'cpfCnpj': re.sub(r'\D', '', limpa(u['CPF CNPJ'])),
            'gerReg': limpa(u['Gerente Regional']).title(),
            'perfil': perfil,
        }
        if k in base:
            for kk, vv in extra.items():
                if vv and not base[k][kk]:
                    base[k][kk] = vv
            continue
        so_zip += 1
        base[k] = {
            'cliente': limpa(u['Nome Cliente']), 'municipio': (m.group(1) if m else cid).title(),
            'estado': m.group(2) if m else '', 'regional': limpa(u['Regional']),
            'distrital': limpa(u['Gerente Distrital']).title(), 'vendedor': limpa(u['Vendedor Principal']).title(),
            'ult': u['dt'].strftime('%Y-%m-%d') if pd.notna(u['dt']) else '', 'valor': float(g['v'].sum()), **extra,
        }

    for k, p in perfil_bi.items():
        base[k]['perfil'] = juntar_perfil(base[k]['perfil'], p)

    # sem vendedor (Fael, 26/12/2026): a coluna fica, vazia, porque o Hub espera por ela. O gerente regional continua:
    # é por ele que o Hub sugere o responsável da regional no cliente novo (hub/js/novo-cliente.js).
    for r in base.values():
        r['vendedor'] = ''
    cols = ['cliente', 'cpfCnpj', 'municipio', 'estado', 'regional', 'distrital', 'gerReg', 'vendedor', 'perfil', 'ult', 'valor']
    rows = sorted(base.values(), key=lambda r: -r['valor'])
    with open(saida, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in rows:
            w.writerow([round(r[c]) if c == 'valor' else r.get(c, '') for c in cols])
    print(f'{len(rows)} clientes ({len(rows) - so_zip} do Power BI, {so_zip} só no zip) -> {saida}')


if __name__ == '__main__':
    arg = sys.argv[1:]
    extra, modo = [], '--bi' if '--bi' in arg else '--ssrs'
    if '--bi' in arg and '--ssrs' in arg:
        sys.exit('use --ssrs ou --bi, não os dois')
    if modo in arg:
        i = arg.index(modo)
        arg, extra = arg[:i], arg[i + 1:]
        if not extra:
            sys.exit(__doc__)
    if len(arg) not in (3, 4):
        sys.exit(__doc__)
    main(arg, **{modo[2:]: extra})
