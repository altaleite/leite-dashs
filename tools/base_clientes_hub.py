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


def main(a):
    pb_path, zip_novo = a[0], a[1]
    zip_antigo = a[2] if len(a) == 4 else None
    saida = a[-1]

    # ---------- Power BI ----------
    pb = pd.read_excel(pb_path)
    pb['DATA'] = pd.to_datetime(pb['DATA'])
    pb = pb[pb['DATA'].dt.year >= 2025].copy()
    pb['valor'] = pb['PRECO'].astype(float) * pb['QUANTIDADE'].astype(float)
    pb['k'] = pb['CLIENTE'].map(norm)
    pb = pb.sort_values('DATA')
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

    cols = ['cliente', 'cpfCnpj', 'municipio', 'estado', 'regional', 'distrital', 'gerReg', 'vendedor', 'perfil', 'ult', 'valor']
    rows = sorted(base.values(), key=lambda r: -r['valor'])
    with open(saida, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in rows:
            w.writerow([round(r[c]) if c == 'valor' else r.get(c, '') for c in cols])
    print(f'{len(rows)} clientes ({len(rows) - so_zip} do Power BI, {so_zip} só no zip) -> {saida}')


if __name__ == '__main__':
    if len(sys.argv) not in (4, 5):
        sys.exit(__doc__)
    main(sys.argv[1:])
