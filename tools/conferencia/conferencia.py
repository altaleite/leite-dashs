"""Conferência automática dos números do Leite (BI x Painel x deck x dashs).

Uso: python3 conferencia.py <power_bi.xlsx|.pkl> <painel.html> <deck.pptx> <pasta_dashs> <saida_dir> [--corte AAAA-MM-DD]

O que faz:
 1. Recalcula do Power BI BRUTO, com regras simples e independentes do código do Painel, o realizado por linha e mês.
 2. Compara com o que está gravado no Painel (BI_DEPT_SNAPSHOT) mês a mês, 2025 e 2026.
 3. Procura meses zerados ou que caíram demais (ex.: assinatura do Cow Watch sem lançamento).
 4. Roda a conferência deck x Painel (conferencia_deck_painel.py) e confere os dashs CRIA/Integra/Cashback.
 5. Grava conferencia.json (para o slide e o Painel) e conferencia.md (leitura humana).
Regras (Fael): realizado = Power BI; 2024 fora; da Genex só sêmen; búfalos no Leite; Simental Leiteiro e Hércules/Herói = corte (segue o BI);
Colostro/Alta LYTE dos dashs = relatório do sistema sem doações (aqui conferimos o Painel, que usa o BI). Nada é estimado por proporção."""
import sys, os, re, json, subprocess, glob
import pandas as pd
sys.path.insert(0, '/mnt/project-files/dashs-leite/plataforma/tools'); import recortar as R

bi_path, painel, deck, pasta_dashs, out = sys.argv[1:6]
corte = sys.argv[sys.argv.index('--corte') + 1] if '--corte' in sys.argv else None
# --manual <json>: meses que não vieram no Power BI e foram informados à mão (ex.: out/nov/26 de assinatura
# Cow Watch, MyDC e Dairy Comp, Fael 08/12/2026). Entram como diferença explicada Power BI x Painel.
MANUAL = json.load(open(sys.argv[sys.argv.index('--manual') + 1], encoding='utf8')) if '--manual' in sys.argv else None
os.makedirs(out, exist_ok=True)
MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
br = lambda x, d=0: f'{x:,.{d}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
mi = lambda x: f'R$ {br(x / 1e6, 2)} mi'

# ---------- 1. Power BI bruto, regras simples ----------
d = pd.read_pickle(bi_path) if bi_path.endswith('.pkl') else pd.read_excel(bi_path)
d['DATA'] = pd.to_datetime(d.DATA)
if corte: d = d[d.DATA <= corte]
d = d[d.DATA.dt.year.isin([2025, 2026])].copy()
up = lambda s: s.fillna('').astype(str).str.strip().str.upper()
gl, raca, cli = up(d.GLCLASS), up(d.RACA).str[:2], up(d.CLIENTE)
cod = up(d.PRODUTO).str.split(' - ').str[0]
d['V'] = d.PRECO * d.QUANTIDADE; d['Q'] = d.QUANTIDADE; d['ANO'] = d.DATA.dt.year; d['MES'] = d.DATA.dt.month - 1
genex = cli.str.contains('GENEX')
nomep = up(d.PRODUTO); embr = gl.str.contains('EMBRY|EVOLUTION|EMBRIAO|PEAK')
# regra pelo NOME do produto (independe da lista de códigos do Painel, pega código novo como o Estrotect PCT C/55 de out/26)
cal24 = ~embr & (nomep.str.contains('CAL24|CALB24') | (gl == 'CAL24'))
altaid = ~embr & (nomep.str.contains('ESTROTEC|SCRATCHE|ALTA ID') | (gl == 'IDENTIFICADORES DE CIO'))
vas = ~embr & (nomep.str.contains('CONSULTORIA VAS|DAIRY ?COMP|MYDC') | (cod == '744645'))
semen = ((gl.str.startswith('LEITE') & (raca != 'SM')) | (raca == 'MT') | ((cod == '001HO15834') & (gl == 'OUTROS'))) & ~cod.isin(['511SD01045', '011SD01010'])
sex = gl.str.contains('SEXADO')
eur = semen & raca.isin(['HO', 'JE', 'BS']) & ~gl.str.contains('CONSIGNADO') & ~((cod == '001HO15834') & genex)
trop = semen & raca.isin(['GL', 'GO', 'SD', 'GT', 'GU'])
L = {
    'Sêmen leite (total)': semen,
    'Sêmen Leite Europeu': eur,
    'Sêmen Leite Tropical': trop,
    'Sêmen convencional': semen & ~sex,
    'Sêmen sexado': semen & sex,
    'Colostro (470 g + 4,7 kg + SOS Beef)': cod.isin(['X0092', 'X0168', '746834']) & ~genex,
    'Alta LYTE': (cod == '744637') & ~genex,
    'Reprodução & Transição (Alta ID + Cal24)': (cal24 | altaid) & ~genex,
    'Alta Cow Watch (equipamento + assinatura)': (gl == 'MONITORAMENTO DE ANIMAIS') & ~genex,
    'Cow Watch: só assinatura': (cod == 'NEDAPSUB') & ~genex,
    'VAS Software (Dairy Comp + MYDC)': vas & ~genex,
}
DOSES = {k for k in L if k.startswith('Sêmen')}
def serie(mask, col):
    g = d[mask].groupby(['ANO', 'MES'])[col].sum()
    return {y: [float(g.get((y, m), 0)) for m in range(12)] for y in (2025, 2026)}
bi = {k: {'f': serie(m, 'V'), 'd': serie(m, 'Q')} for k, m in L.items()}
latest = str(d.DATA.max().date()); cut = int(d[d.ANO == 2026].MES.max()) + 1

# ---------- 2. Painel (o que está gravado) ----------
pt = open(painel, encoding='utf8').read()
S = R._find_literal(pt, 'BI_DEPT_SNAPSHOT')[2]; A = S['areas']
def ps(sel):
    o = {'f': {2025: [0.0] * 12, 2026: [0.0] * 12}, 'd': {2025: [0.0] * 12, 2026: [0.0] * 12}}
    for a, ids in A.items():
        for i, ys in ids.items():
            if not sel(a, i): continue
            for y in (2025, 2026):
                s = ys.get(str(y))
                if s:
                    for m in range(12): o['f'][y][m] += s['f'][m]; o['d'][y][m] += s['d'][m]
    return o
isconv = lambda a, i: (a == 'eu' and i.startswith('011')) or (a == 'tr' and i.endswith('c')) or (a == 'other' and i in ('purchased_conv', 'genex'))
issex = lambda a, i: (a == 'eu' and i.startswith('511')) or (a == 'tr' and i.endswith('s')) or (a == 'other' and i == 'purchased_sex')
P = {
    'Sêmen leite (total)': ps(lambda a, i: a in ('eu', 'tr', 'other')),
    'Sêmen Leite Europeu': ps(lambda a, i: a == 'eu'),
    'Sêmen Leite Tropical': ps(lambda a, i: a == 'tr'),
    'Sêmen convencional': ps(isconv),
    'Sêmen sexado': ps(issex),
    'Colostro (470 g + 4,7 kg + SOS Beef)': ps(lambda a, i: a == 'neo' and i != 'alta_lyte'),
    'Alta LYTE': ps(lambda a, i: i == 'alta_lyte'),
    'Reprodução & Transição (Alta ID + Cal24)': ps(lambda a, i: a == 'rt'),
    'Alta Cow Watch (equipamento + assinatura)': ps(lambda a, i: i == 'acw'),
    'Cow Watch: só assinatura': ps(lambda a, i: i == 'acw_sub'),
    'VAS Software (Dairy Comp + MYDC)': ps(lambda a, i: i in ('mydc', 'dairy_comp', 'vas_pendente')),
}
P_tot = ps(lambda a, i: i not in ('acw_sub', 'acw_direct'))

linhas, diverg, explicadas = [], [], []
# diferenças já entendidas (valor em R$, motivo). Se o valor mudar, volta a aparecer como divergência.
EXPLICADAS = {('Reprodução & Transição (Alta ID + Cal24)', 2025, 'abr'): (803.25, 'o Painel conta o canudo Temp Assurance Straw (731296, R$ 803) como Alta ID; só abr/25, não afeta 2026')}
MAN_TOT = 0.0; MAN_MES = set()
if MANUAL:
    LMAP = {'acw_sub': ['Alta Cow Watch (equipamento + assinatura)', 'Cow Watch: só assinatura'],
            'mydc': ['VAS Software (Dairy Comp + MYDC)'], 'dairy_comp': ['VAS Software (Dairy Comp + MYDC)']}
    soma = {}
    for ln, meses in MANUAL['linhas'].items():
        for mes, v in meses.items():
            MAN_TOT += v
            for k in LMAP[ln]:
                soma[(k, 2026, MESES[int(mes) - 1])] = soma.get((k, 2026, MESES[int(mes) - 1]), 0) + v; MAN_MES.add((k, MESES[int(mes) - 1]))
    for key, v in soma.items(): EXPLICADAS[key] = (v, MANUAL['motivo'])
for k in L:
    for y in (2025, 2026):
        nm = 12 if y == 2025 else cut
        for m in range(nm):
            bf, pf = bi[k]['f'][y][m], P[k]['f'][y][m]
            bd, pd_ = bi[k]['d'][y][m], P[k]['d'][y][m]
            dif = pf - bf; difd = (pd_ - bd) if k in DOSES else 0
            if abs(dif) > max(1.0, abs(bf) * 0.0005) or abs(difd) > 0.5:
                exp = EXPLICADAS.get((k, y, MESES[m]))
                if exp and abs(dif - exp[0]) < 1: explicadas.append(dict(linha=k, ano=y, mes=MESES[m], dif=dif, motivo=exp[1])); continue
                diverg.append(dict(linha=k, ano=y, mes=MESES[m], bi=bf, painel=pf, dif=dif, doses_bi=bd, doses_painel=pd_))
    ytd_b = sum(bi[k]['f'][2026][:cut]); ytd_p = sum(P[k]['f'][2026][:cut])
    ly = sum(bi[k]['f'][2025][:cut])
    linhas.append(dict(linha=k, bi=ytd_b, painel=ytd_p, dif=ytd_p - ytd_b, ly=ly,
                       doses_bi=sum(bi[k]['d'][2026][:cut]) if k in DOSES else None,
                       doses_painel=sum(P[k]['d'][2026][:cut]) if k in DOSES else None))

dep_painel = sum(P_tot['f'][2026][:cut])
# ---------- 3. Meses zerados / quedas fortes ----------
alertas = []
for k in L:
    f26, f25 = bi[k]['f'][2026], bi[k]['f'][2025]
    for m in range(cut):
        ant = [x for x in f26[max(0, m - 6):m] if x > 0]
        base = sum(ant) / len(ant) if ant else 0
        if (k, MESES[m]) in MAN_MES: continue   # mês informado à mão (fora do Power BI): já explicado acima
        if len(ant) >= 3 and f26[m] <= 0:
            alertas.append(dict(linha=k, mes=f'{MESES[m]}/26', tipo='zerado', valor=f26[m], media6=base, ly=f25[m],
                                texto=f'{k}: {MESES[m]}/26 sem venda (média dos meses anteriores {mi(base)}; mesmo mês de 2025 {mi(f25[m])})'))
        elif len(ant) >= 3 and f26[m] < 0.25 * base and base > 20000 and f25[m] > 0.25 * base:
            alertas.append(dict(linha=k, mes=f'{MESES[m]}/26', tipo='queda', valor=f26[m], media6=base, ly=f25[m],
                                texto=f'{k}: {MESES[m]}/26 só {mi(f26[m])}, contra média de {mi(base)} nos meses anteriores'))
# o mês de corte precisa ir até o fim
fim_mes = pd.Timestamp(2026, cut, 1) + pd.offsets.MonthEnd(0)
if pd.Timestamp(latest) < fim_mes - pd.Timedelta(days=1):
    alertas.append(dict(linha='Base', mes=f'{MESES[cut-1]}/26', tipo='corte', texto=f'Power BI vai só até {latest}: {MESES[cut-1]}/26 ainda não está fechado'))

# ---------- 4. Deck x Painel e dashs ----------
flat = os.path.join(out, '_painel_flat.html')
subprocess.run([sys.executable, '/mnt/project-files/apresentacao-q1-2027/painel_bi_flat.py', painel, flat], check=True)
r = subprocess.run([sys.executable, '/mnt/project-files/apresentacao-q1-2027/conferencia_deck_painel.py', deck, flat], capture_output=True, text=True)
deck_chk = [dict(ok=l.startswith('OK'), texto=l[5:].strip()) for l in r.stdout.splitlines() if l[:4] in ('OK  ', 'ERRO')]
deck_info = [l.strip() for l in r.stdout.splitlines() if l.startswith('     ')]
os.remove(flat)
# deck, linha a linha (slides 10, 15, 16, 17) x Painel
from pptx import Presentation
DK = Presentation(deck)
def tabela(titulo_kicker, nome):
    for s_ in DK.slides:
        if any(x.name == '!!Kicker' and titulo_kicker in x.text_frame.text for x in s_.shapes):
            for x in s_.shapes:
                if x.has_table and x.name == nome: return [[c.text.replace('\n', ' ') for c in r.cells] for r in x.table.rows]
    return None
pv = {x['linha']: x['painel'] for x in linhas}
pp = pv['Alta Cow Watch (equipamento + assinatura)'] + pv['VAS Software (Dairy Comp + MYDC)']
t10 = tabela('RESULTADOS 2026 · JAN–NOV', 'Table 3')
if t10:
    ref = {'Sêmen': pv['Sêmen leite (total)'], 'Colostro': pv['Colostro (470 g + 4,7 kg + SOS Beef)'], 'Alta LYTE': pv['Alta LYTE'],
           'Reprodução & Transição': pv['Reprodução & Transição (Alta ID + Cal24)'], 'Pecuária de Precisão': pp, 'TOTAL': dep_painel}
    for r_ in t10[1:]:
        if r_[0] in ref:
            esp = f'R${br(ref[r_[0]] / 1e6, 1)} mi'
            deck_chk.append(dict(ok=r_[1].replace(' ', '') == esp.replace(' ', ''), texto=f'slide 10 {r_[0]}: deck {r_[1]} | Painel {esp}'))
for kick, nome, rows in (('NEONATOS', 'Table 4', {'Colostro': pv['Colostro (470 g + 4,7 kg + SOS Beef)'], 'Alta LYTE': pv['Alta LYTE']}),
                         ('REPRODUÇÃO & TRANSIÇÃO', 'Table 4', {'Total': pv['Reprodução & Transição (Alta ID + Cal24)']}),
                         ('PECUÁRIA DE PRECISÃO', 'Table 4', {'Alta Cow Watch': pv['Alta Cow Watch (equipamento + assinatura)'], 'Total': pp})):
    t_ = tabela('RESULTADOS 2026 · ' + kick, nome)
    if not t_: continue
    for r_ in t_[1:]:
        k_ = r_[1] if r_[1] in rows else r_[0] if r_[0] in rows else None
        if k_:
            esp = mi(rows[k_]); dv = r_[2]
            deck_chk.append(dict(ok=dv == esp, texto=f'slide {kick.lower()} {k_}: deck {dv} | Painel {esp}'))

hm = cod.isin(['511SD01045', '011SD01010']) & (d.ANO == 2026) & (d.MES < cut); herc = float(d[hm].V.sum())
dashs = []
for nome in ('CRIA', 'Integra', 'Cashback'):
    fs = sorted(glob.glob(os.path.join(pasta_dashs, f'Leite_Alta_{nome}_2026*.html')))
    if not fs: continue
    t = open(fs[-1], encoding='utf8').read()
    m = re.search(r'const EMP_LEITE_DEP\s*=\s*', t)
    stamp = re.search(r"const EMBED_STAMP='([^']*)'", t)
    if not m: continue
    v, _ = json.JSONDecoder().raw_decode(t, m.end())
    tot = sum(v['2026'][:cut])
    motivo = ''
    if MANUAL and abs(tot - (dep_painel - MAN_TOT) - (herc if nome == 'Cashback' else 0)) < 1:
        motivo = f'o dash usa só o Power BI; o Painel soma R$ {br(MAN_TOT)} informados à mão (sem cliente: ' + MANUAL['curto'] + ')' + (f' · e o Cashback mantém Hércules/Herói no Leite (R$ {br(herc)})' if nome == 'Cashback' else '')
    elif nome == 'Cashback' and abs(tot - dep_painel - herc) < 1:
        motivo = f'diferença = Hércules Porangaba sexado e Herói Bompasto (R$ {br(herc)}), que o Cashback mantém no Leite para não mexer no saldo de clientes no meio do resgate (decisão 03/12)'
    dashs.append(dict(dash=nome, arquivo=os.path.basename(fs[-1]), stamp=stamp.group(1) if stamp else '', dep=tot, dif=tot - dep_painel,
                      ok=abs(tot - dep_painel) < 1 or bool(motivo), motivo=motivo))

# ---------- 5. Números-chave para conferência humana ----------
sem = next(x for x in linhas if x['linha'] == 'Sêmen leite (total)')
chave = [
    dict(n='Faturamento Leite jan–nov/26', v=mi(dep_painel), quem='Finanças / gerente', como='Total do Power BI do departamento, com a regra da Genex' + (f' + R$ {br(MAN_TOT)} informados à mão (' + MANUAL['curto'] + ')' if MANUAL else '')),
    dict(n='Doses de sêmen leite jan–nov/26', v=br(sum(x['doses_painel'] for x in linhas if x['linha'] in ('Sêmen Leite Europeu', 'Sêmen Leite Tropical'))),
         quem='Gerentes Europeu e Tropical', como=f"Europeu + Tropical no Power BI (com os búfalos: {br(sem['doses_painel'])})"),
    dict(n='Sêmen leite jan–nov/26', v=mi(sem['painel']), quem='Gerentes Europeu e Tropical', como='Faturamento de sêmen no Power BI'),
    dict(n='Colostro jan–nov/26', v=mi(next(x for x in linhas if x['linha'].startswith('Colostro'))['painel']), quem='Coordenação de Programas', como='Relatório do sistema sem doações'),
    dict(n='Alta Cow Watch jan–nov/26', v=mi(next(x for x in linhas if x['linha'].startswith('Alta Cow'))['painel']), quem='Gerente de Pecuária de Precisão', como='Equipamento + assinatura' + ('; out e nov/26 informados à mão' if MANUAL else '; conferir meses de assinatura')),
]
for x in deck_info:
    m = re.search(r'falta líquida (R\$ [\d,]+ mi)', x)
    if m: chave.append(dict(n='Falta para o Forecast 2026 em dezembro', v=m.group(1), quem='Finanças', como='Forecast do ano (Finanças) − realizado jan–nov (Power BI)'))

res = dict(gerado=pd.Timestamp.now().strftime('%Y-%m-%d %H:%M'), base=os.path.basename(bi_path), latest=latest, cut=cut,
           painel=os.path.basename(painel), deck=os.path.basename(deck), linhas=linhas, divergencias=diverg, alertas=alertas,
           explicadas=explicadas, mensal={k: [round(x, 2) for x in bi[k]['f'][2026][:cut]] for k in L}, mensal25={k: [round(x, 2) for x in bi[k]['f'][2025][:cut]] for k in L}, deck_chk=deck_chk, deck_info=deck_info, dashs=dashs, dep_painel=dep_painel, chave=chave,
           ok_bi=not diverg, ok_deck=all(x['ok'] for x in deck_chk) and bool(deck_chk), ok_dashs=all(x['ok'] for x in dashs))
json.dump(res, open(os.path.join(out, 'conferencia.json'), 'w'), ensure_ascii=False, indent=1)

# ---------- relatório ----------
M = [f'# Conferência automática dos números do Leite', '',
     f'Gerado em {res["gerado"]} · Power BI: `{res["base"]}` (até {latest}) · Painel: `{res["painel"]}` · Deck: `{res["deck"]}`', '',
     '## Resumo', '',
     f'- Power BI bruto x Painel, mês a mês: **{"confere" if res["ok_bi"] else str(len(diverg)) + " diferença(s)"}**',
     f'- Deck x Painel ({len(deck_chk)} checagens): **{"confere" if res["ok_deck"] else "HÁ DIVERGÊNCIAS"}**',
     f'- Dashs CRIA/Integra/Cashback x Painel: **{"confere" if res["ok_dashs"] else "HÁ DIVERGÊNCIAS"}**',
     f'- Meses para olhar com atenção: **{len(alertas)}**', '',
     '## 1. Power BI bruto x Painel (jan–' + MESES[cut - 1] + '/26)', '',
     '| Linha | Power BI | Painel | Diferença | Doses BI | Doses Painel | vs 2025 |', '|---|---:|---:|---:|---:|---:|---:|']
for x in linhas:
    M.append(f"| {x['linha']} | {mi(x['bi'])} | {mi(x['painel'])} | {br(x['dif'], 0)} | {br(x['doses_bi']) if x['doses_bi'] is not None else ''} | "
             f"{br(x['doses_painel']) if x['doses_painel'] is not None else ''} | {br((x['bi'] / x['ly'] - 1) * 100, 1) + '%' if x['ly'] else ''} |")
if diverg:
    M += ['', 'Diferenças por mês:', '']
    M += [f"- {x['linha']} {x['mes']}/{str(x['ano'])[2:]}: BI {br(x['bi'], 2)} x Painel {br(x['painel'], 2)} (dif. {br(x['dif'], 2)}; doses {br(x['doses_bi'])} x {br(x['doses_painel'])})" for x in diverg]
if explicadas:
    M += ['', 'Diferenças já explicadas:', ''] + [f"- {x['linha']} {x['mes']}/{str(x['ano'])[2:]}: {br(x['dif'], 2)}: {x['motivo']}" for x in explicadas]
M += ['', '## 2. Meses zerados, quedas e corte', ''] + ([f"- {x['texto']}" for x in alertas] or ['- Nenhum mês zerado ou com queda forte.'])
M += ['', '## 3. Deck x Painel', ''] + [f"- {'OK' if x['ok'] else '**ERRO**'} {x['texto']}" for x in deck_chk] + [f'- {x}' for x in deck_info]
M += ['', '## 4. Dashs x Painel (departamento Leite jan–' + MESES[cut - 1] + '/26)', '']
M += [f"- {x['dash']} ({x['arquivo']}, base {x['stamp']}): {mi(x['dep'])} · diferença {br(x['dif'], 0)} · {('OK, explicada: ' + x['motivo']) if x['motivo'] else 'OK' if x['ok'] else '**ERRO**'}" for x in dashs]
M += ['', '## 5. Antes de apresentar: 5 ou 6 números para alguém do negócio conferir', '']
M += [f"{i}. **{x['n']}: {x['v']}** · quem confere: {x['quem']} · {x['como']}" for i, x in enumerate(chave, 1)]
open(os.path.join(out, 'conferencia.md'), 'w').write('\n'.join(M) + '\n')
print('\n'.join(M))
