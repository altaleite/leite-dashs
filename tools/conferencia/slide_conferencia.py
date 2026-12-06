"""Acrescenta ao fim do deck 2 slides de anexo (ocultos na apresentação) com a conferência automática.
Uso: python3 slide_conferencia.py <deck.pptx> <conferencia.json> <saida.pptx>
Os slides são cópias do slide 10 (mesmo padrão visual); se já existirem slides de conferência, são trocados."""
import sys, copy, json
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Pt, Emu
src, cj, out = sys.argv[1:4]
C = json.load(open(cj)); p = Presentation(src)
br = lambda x, d=0: f'{x:,.{d}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
mi = lambda x: f'R$ {br(x / 1e6, 2)} mi'
VERDE, LARANJA, VERMELHO = RGBColor(0x2E, 0x7D, 0x32), RGBColor(0xE0, 0x7B, 0x00), RGBColor(0xC6, 0x28, 0x28)
KICK = 'ANEXO · CONFERÊNCIA DOS NÚMEROS'

# remove conferência anterior
lst = p.slides._sldIdLst
for sid, s in list(zip(list(lst), list(p.slides))):
    if any(x.name == '!!Kicker' and x.text_frame.text == KICK for x in s.shapes):
        p.part.drop_rel(sid.rId); lst.remove(sid)
base = [s for s in p.slides if any(x.name == '!!Kicker' and x.text_frame.text == 'RESULTADOS 2026 · JAN–NOV' for x in s.shapes)
        and any(x.has_table for x in s.shapes)][0]

def clonar():
    s = p.slides.add_slide(base.slide_layout)
    for ph in list(s.placeholders): ph._element.getparent().remove(ph._element)
    for sh in base.shapes:
        el = copy.deepcopy(sh._element); s.shapes._spTree.append(el)
    for rel in base.part.rels.values():
        if 'image' in rel.reltype:
            s.part.rels.get_or_add(rel.reltype, rel._target)
    # garante o mesmo rId da imagem do logo
    for rid, rel in base.part.rels.items():
        if 'image' in rel.reltype:
            nid = s.part.relate_to(rel._target, rel.reltype)
            for blip in s.shapes._spTree.iter('{http://schemas.openxmlformats.org/drawingml/2006/main}blip'):
                if blip.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed') == rid:
                    blip.set('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed', nid)
    s._element.set('show', '0')
    return s
def sh(s, nome): return [x for x in s.shapes if x.name == nome][0]
def put(tf_or_cell, txt, cor=None, bold=None):
    tf = tf_or_cell.text_frame
    pa = tf.paragraphs[0]; rs = pa.runs
    for r in rs[1:]: r._r.getparent().remove(r._r)
    for q in tf.paragraphs[1:]: q._p.getparent().remove(q._p)
    rs[0].text = txt
    if cor is not None: rs[0].font.color.rgb = cor
    if bold is not None: rs[0].font.bold = bold
def tabela(s, linhas, larguras):
    t = sh(s, 'Table 3').table
    while len(t.rows) - 1 < len(linhas): t._tbl.append(copy.deepcopy(t.rows[1]._tr))
    while len(t.rows) - 1 > len(linhas): t._tbl.remove(t.rows[len(t.rows) - 1]._tr)
    for i in range(2, len(t.rows)): pass
    tot = sum(larguras); W = sh(s, 'Table 3').width
    for c, w in zip(t.columns, larguras): c.width = int(W * w / tot)
    for i, r in enumerate(t.rows):
        if i > 0:  # corpo com o estilo da 1ª linha (a última do slide 10 é o TOTAL em negrito)
            src_tr = t.rows[1]._tr
            for j, c in enumerate(r.cells):
                c._tc.getparent().replace(c._tc, copy.deepcopy(src_tr.tc_lst[j]))
    return t
TEXTO = RGBColor(0x26, 0x32, 0x38)
def fill(t, i, vals, cor_ult=None, size=None, altura=None):
    for j, v in enumerate(vals):
        c = t.cell(i, j); ult = cor_ult is not None and j == len(vals) - 1
        put(c, v, cor_ult if ult else (TEXTO if i > 0 else None), True if ult else (None if i == 0 else False))
        if size:
            for r in c.text_frame.paragraphs[0].runs: r.font.size = Pt(size)
        c.margin_top = c.margin_bottom = Pt(2)
    if altura: t.rows[i].height = altura

L = {x['linha']: x for x in C['linhas']}
divl = {x['linha'] for x in C['divergencias']}
deck_err = [x['texto'] for x in C['deck_chk'] if not x['ok']]
def res(linhas_bi, chave_deck):
    if any(l in divl for l in linhas_bi) or any(any(k in e for k in chave_deck) for e in deck_err): return ('Divergência', VERMELHO)
    return ('Confere', VERDE)
pp_bi = L['Alta Cow Watch (equipamento + assinatura)']['bi'] + L['VAS Software (Dairy Comp + MYDC)']['bi']
pp_pa = L['Alta Cow Watch (equipamento + assinatura)']['painel'] + L['VAS Software (Dairy Comp + MYDC)']['painel']
sem = L['Sêmen leite (total)']
falta = next((x.split('falta líquida ')[1] for x in C['deck_info'] if 'falta líquida' in x), '—')
dash = C['dashs']; dash_ok = C['ok_dashs']
dash_txt = ' · '.join(f"{x['dash']} {br(x['dep'] / 1e6, 2)}" for x in dash)
dash_res = ('Confere' + (' (Cashback: diferença explicada)' if any(x['motivo'] for x in dash) else ''), VERDE) if dash_ok else ('Divergência', VERMELHO)
al = [a for a in C['alertas']]
def resumo_alertas():
    by = {}
    for a in al: by.setdefault(a['linha'].replace('Cow Watch: só assinatura', 'Assinatura Cow Watch').replace('VAS Software (Dairy Comp + MYDC)', 'VAS Software').replace('Alta Cow Watch (equipamento + assinatura)', 'Cow Watch total'), []).append(a['mes'].split('/')[0])
    return ' · '.join(f"{k}: {' e '.join(v)} {'zerados' if len(v) > 1 else 'baixo'}" for k, v in by.items())
cut = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][C['cut'] - 1]
rows = [
    ['Faturamento Leite jan–' + cut, mi(sum(L[k]['bi'] for k in ('Sêmen leite (total)', 'Colostro (470 g + 4,7 kg + SOS Beef)', 'Alta LYTE', 'Reprodução & Transição (Alta ID + Cal24)')) + pp_bi), mi(C['dep_painel']), 'slides 9 e 10', *res(list(L), ['slide 10 TOTAL', 'slide 10 total'])],
    ['Sêmen: faturamento e doses', f"{mi(sem['bi'])} · {br(sem['doses_bi'])} doses", f"{mi(sem['painel'])} · {br(sem['doses_painel'])} doses", 'slides 10 a 13, 33 e 34', *res([k for k in L if k.startswith('Sêmen')], ['slide 1', 'slide 33', 'slide 34', 'slide 9 '])],
    ['Colostro + Alta LYTE', f"{mi(L['Colostro (470 g + 4,7 kg + SOS Beef)']['bi'])} + {mi(L['Alta LYTE']['bi'])}", f"{mi(L['Colostro (470 g + 4,7 kg + SOS Beef)']['painel'])} + {mi(L['Alta LYTE']['painel'])}", 'slides 10 e 15', *res(['Colostro (470 g + 4,7 kg + SOS Beef)', 'Alta LYTE'], ['Colostro', 'LYTE'])],
    ['Reprodução & Transição', mi(L['Reprodução & Transição (Alta ID + Cal24)']['bi']), mi(L['Reprodução & Transição (Alta ID + Cal24)']['painel']), 'slides 10 e 16', *res(['Reprodução & Transição (Alta ID + Cal24)'], ['Reprodução', 'reprodução'])],
    ['Pecuária de Precisão', mi(pp_bi), mi(pp_pa), 'slides 10 e 17', *res(['Alta Cow Watch (equipamento + assinatura)', 'VAS Software (Dairy Comp + MYDC)'], ['Pecuária', 'pecuária'])],
    ['Falta para o Forecast 2026', '—', falta, 'slides 33 e 34', *res([], ['slide 33', 'slide 34', 'forecast'])],
    ['Dashs CRIA · Integra · Cashback (R$ mi)', '—', mi(C['dep_painel']), dash_txt, *dash_res],
    ['Meses sem dado ou com queda no BI', resumo_alertas() or 'nenhum', '', '', *(('Atenção', LARANJA) if al else ('Confere', VERDE))],
]
# ---- slide A ----
A = clonar()
put(sh(A, '!!Kicker'), KICK)
ok_all = C['ok_bi'] and C['ok_deck'] and C['ok_dashs']
put(sh(A, '!!Titulo'), ('Conferência automática: BI, Painel, deck e dashs batem' if ok_all else 'Conferência automática: há números que não batem') + (f'; {len(al)} meses a olhar' if al else ''))
t = tabela(A, rows, [3.1, 3.3, 3.3, 2.6, 2.0])
fill(t, 0, ['Checagem', 'Power BI (arquivo bruto)', 'Painel Executivo', 'Deck / dashs', 'Resultado'], size=14, altura=Emu(460000))
for i, r in enumerate(rows, 1):
    fill(t, i, r[:5], cor_ult=r[5], size=12, altura=Emu(470000))
sh(A, 'Table 3').height = Emu(460000 + 470000 * len(rows))
mz = t.rows[len(rows)]; mz.cells[1].merge(mz.cells[3])
nlin = len(C['linhas']); nchk = len(C['deck_chk'])
put(sh(A, 'Fonte/base'), f"Gerado automaticamente em {C['gerado'][8:10]}/{C['gerado'][5:7]}/{C['gerado'][:4]} (conferencia/conferencia.py) | Power BI {C['base'].replace('.pkl', '')} até {C['latest'][8:10]}/{C['latest'][5:7]} | "
    f"Power BI x Painel: {nlin} linhas de produto, mês a mês, jan/25 a {cut}/26, com regras próprias (não usa o código do Painel) | deck x Painel: {nchk} checagens | Detalhe: conferencia/conferencia.md")
# ---- slide B ----
B = clonar()
put(sh(B, '!!Kicker'), KICK)
put(sh(B, '!!Titulo'), f'Antes de apresentar: {len(C["chave"])} números para alguém do negócio conferir')
rb = [[str(i), x['n'], x['v'], x['quem'], '☐'] for i, x in enumerate(C['chave'], 1)]
t = tabela(B, rb, [0.5, 4.2, 2.2, 3.6, 1.7])
fill(t, 0, ['#', 'Número', 'Valor', 'Quem confere', 'Conferido'], size=15, altura=Emu(480000))
for i, r in enumerate(rb, 1): fill(t, i, r, size=14, altura=Emu(560000))
sh(B, 'Table 3').height = Emu(480000 + 560000 * len(rb))
put(sh(B, 'Fonte/base'), 'A conta é conferida pela máquina; a leitura do negócio, por gente. Se algum valor não bater com o que a área conhece, a fonte (Power BI ou planilha) é revista antes do deck. '
    'Como cada número é calculado: conferencia/conferencia.md, seção 5')
for s in (A, B):
    put(sh(s, '!!Pagina'), str(list(p.slides).index(s) + 1))
p.save(out); print('ok', len(p.slides), 'slides')
