"""Troca os anos fiscais da Margem de Produtos Leite V10 por uma exportação fiscal nova.

Uso: python3 tools/margem/atualizar_fiscal.py <Margem_V10_original.html> <saida.html> <fiscal.xlsx> [<fiscal2.xlsx> ...]

Rodar só na pasta privada (o HTML e as planilhas têm custo, margem e clientes). Depois: tools/margem/ajustar.py.

Regras (as mesmas do quadro "Como atualizar os dados fiscais" da Rev7, conferidas linha a linha em 21/12/2026):
- Exportação fiscal no formato "Export" (NF, SERIE, DT. EMISSAO, ORDERTYPE, GLCLASS, UF, COD. ITEM, DESC. ITEM,
  QUANTIDADE, CUSTO, COMISSÃO, IMPOSTO, VALOR, MARGEM). Só os ANOS presentes nos arquivos são trocados; os outros
  ficam como estão. Não precisa de Power BI.
- Entra toda linha cujo código está no catálogo do dash (produtos de Neonatos/Transição e Reprodução e todos os touros
  que já apareceram), em qualquer GLCLASS, tipos FI, VR, FX e FB. Na Rev7 isso reproduz 100% das linhas.
- Touro novo (fora do catálogo) entra pela raça do código (011/511 + HO/JE/BS = europeu; GL/GO/SD/GT/GU/GZ = tropical;
  511 = sexado) só com GLCLASS DR* ou SD* (sêmen leite). Outro código novo fica fora e é listado para revisão.
- Nota que já estava no dash (mesma NF, série, código, tipo, data, UF e quantidade) mantém a marcação (alerta técnico,
  extremo, observação) e a ligação com cliente/equipe do Power BI (C5). Valores (custo, comissão, imposto, receita)
  vêm sempre do arquivo novo.
- Nota nova: alerta técnico (1) se for FX ou FI com custo não positivo, como na Rev7. Não ganha cliente/equipe inferido.
- Triagem de extremos (marcação 2, regra do atualizador Rev7 que o Fael passou em 21/12/2026): por código e ano, com as
  vendas válidas (FI, quantidade, receita e custo positivos, sem alerta técnico) e pelo menos 10 delas, preço unitário
  ou custo unitário abaixo de 50% ou acima de 200% da mediana. Só nas notas novas: as antigas guardam a marcação que já
  tinham (refeita sobre a Rev7, essa regra acerta as 532 "triagem nova" e não as marcações anteriores à Rev7).
  O Radar "operações que distorcem o preço habitual" (20% da mediana, 5% do volume, 3x a quantidade mediana) é
  calculado pelo próprio dash ao abrir; não depende desta base.
"""
import statistics
import collections
import json
import re
import sys
from datetime import date, datetime, timezone

from openpyxl import load_workbook

SEMENTE = re.compile(r'^(?:011|511)(HO|JE|BS|GL|GO|SD|GT|GU|GZ)\d+[A-Z]*$')
EUROPEU = {'HO', 'JE', 'BS'}
FORA_SEMEN = {'511SD01045', '011SD01010'}
CAMPOS = ('NF', 'SERIE', 'DT. EMISSAO', 'ORDERTYPE', 'GLCLASS', 'UF', 'COD. ITEM', 'DESC. ITEM',
          'QUANTIDADE', 'CUSTO', 'COMISSÃO', 'IMPOSTO', 'VALOR')


def texto(v):
    return ' '.join(str(v or '').strip().split())


def codigo(v):
    sku = texto(v).upper().split(' - ', 1)[0]
    return '0' + sku if re.fullmatch(r'11[A-Z]{2}\d+[A-Z]*', sku) else sku


def num(v):
    if not isinstance(v, (int, float)):
        raise ValueError(f'valor numérico inválido na exportação: {v!r}')
    return float(v)


def linha_js(html, nome):
    m = re.search(r'(?m)^const ' + nome + r'=(\{.*\});$', html)
    if not m:
        raise SystemExit(f'Não achei const {nome}= no HTML.')
    return m


def identidade(r):
    return (r[6], r[7], r[3], r[5], r[1], r[2], round(float(r[8]), 4))


def ler(arquivos, produtos):
    linhas, rel, revisar = [], collections.OrderedDict(), collections.Counter()
    for arq in arquivos:
        wb = load_workbook(arq, read_only=True, data_only=True)
        it = wb.worksheets[0].iter_rows(values_only=True)
        cab = [texto(x).upper() for x in next(it)]
        ix = [cab.index(c) for c in CAMPOS]
        st = rel.setdefault(arq.split('/')[-1], collections.Counter())
        for r in it:
            if not r or len(r) <= max(ix) or r[ix[0]] in (None, '') or not r[ix[2]]:
                continue
            st['linhas'] += 1
            v = [r[i] for i in ix]
            d = v[2]
            dia = (d.date() if isinstance(d, datetime) else d).isoformat() if isinstance(d, (datetime, date)) else str(d)[:10]
            sku, gl, tipo = codigo(v[6]), texto(v[4]).upper(), texto(v[3]).upper()
            pid = produtos.get(sku)
            if pid is None:
                s = SEMENTE.fullmatch(sku)
                if s and sku not in FORA_SEMEN and gl[:2] in ('DR', 'SD'):
                    pid = (67 if s[1] in EUROPEU else 69) + sku.startswith('511')
                    st['touro novo'] += 1
                else:
                    continue
            if tipo not in ('FI', 'VR', 'FX', 'FB'):
                st['tipo fora do escopo'] += 1
                continue
            q, custo, com, imp, rec = (num(x) for x in v[8:13])
            linhas.append([pid, dia, texto(v[5]).upper(), sku, texto(v[7]) if pid >= 67 else '', tipo,
                           texto(v[0]), texto(v[1]), q, custo, com, imp, rec, 0, '', arq.split('/')[-1], ''])
            st['no escopo'] += 1
        wb.close()
    return linhas, rel


def main(origem, destino, arquivos):
    html = open(origem, encoding='utf8').read()
    mm, mc = linha_js(html, 'M'), linha_js(html, 'C5')
    M, C = json.loads(mm.group(1)), json.loads(mc.group(1))
    D = M['d']
    produtos = {r[3]: r[0] for r in D if r[0] >= 67}
    produtos.update({sku: int(i) for i, p in M['p'].items() for sku in p[2]})
    novas, rel = ler(arquivos, produtos)
    anos = sorted({r[1][:4] for r in novas})
    if not novas:
        raise SystemExit('Nenhuma linha no escopo nos arquivos.')
    # notas antigas dos anos trocados: guardam marcação e ligação com o Power BI pela identidade da nota
    antigas = collections.defaultdict(list)
    amb, mism = set(C['amb']), set(C['mism'])
    for i, r in enumerate(D):
        if r[1][:4] in anos:
            antigas[identidade(r)].append(i)
    mantidas = [(i, r) for i, r in enumerate(D) if r[1][:4] not in anos]
    novas.sort(key=lambda r: r[1])
    D2, origem_idx = [], []
    for i, r in mantidas:
        D2.append(r); origem_idx.append(i)
    preservadas = 0
    for r in novas:
        fila = antigas.get(identidade(r))
        if fila:
            i = fila.pop(0)
            r[13], r[14], r[16] = D[i][13], D[i][14], D[i][16]
            origem_idx.append(i); preservadas += 1
        else:
            if r[5] == 'FX':
                r[13], r[16] = 1, 'Tipo de operação a validar: FX'
            elif r[5] == 'FI' and r[8] > 0 and r[12] > 0 and r[9] <= 0:
                r[13], r[16] = 1, 'Custo não positivo'
            origem_idx.append(None)
        D2.append(r)
    # triagem de extremos só nas notas novas (origem None) ainda sem marcação
    valida = lambda r: r[5] == 'FI' and r[8] > 0 and r[12] > 0 and r[9] > 0 and r[13] != 1
    grupos = collections.defaultdict(list)
    for k, r in enumerate(D2):
        if valida(r):
            grupos[(r[3], r[1][:4])].append(k)
    triagem = collections.Counter()
    for ks in grupos.values():
        if len(ks) < 10:
            continue
        mp = statistics.median(D2[k][12] / D2[k][8] for k in ks)
        mcu = statistics.median(D2[k][9] / D2[k][8] for k in ks)
        for k in ks:
            r = D2[k]
            if origem_idx[k] is not None or r[13]:
                continue
            p, c = r[12] / r[8], r[9] / r[8]
            motivo = ('Preço unitário atípico' if p < .5 * mp or p > 2 * mp else
                      'Custo unitário atípico' if c < .5 * mcu or c > 2 * mcu else '')
            if motivo:
                r[13], r[16] = 2, motivo + ' (triagem nova)'
                triagem[motivo] += 1
    ordem = sorted(range(len(D2)), key=lambda k: D2[k][1])
    D2 = [D2[k] for k in ordem]
    origem_idx = [origem_idx[k] for k in ordem]
    novo_de = {o: k for k, o in enumerate(origem_idx) if o is not None}
    C['match'] = {str(novo_de[int(i)]): v for i, v in C['match'].items() if int(i) in novo_de}
    C['amb'] = sorted(novo_de[i] for i in amb if i in novo_de)
    C['mism'] = sorted(novo_de[i] for i in mism if i in novo_de)
    sumidas = sum(len(v) for v in antigas.values())
    meta = M['meta']
    stats = {k: v for k, v in meta.get('stats', {}).items() if not any(a in k for a in anos)}
    for k, v in rel.items():
        stats[k] = {'linhas': v['linhas'], 'escopo': v['no escopo']}
    meta.update({'stats': stats, 'scope': len(D2), 'asof': max(r[1] for r in D2),
                 'base_em': datetime.now(timezone.utc).isoformat(timespec='minutes')})
    meta['base'] = sum(v['linhas'] for v in stats.values())
    meta['excluded'] = meta['base'] - len(D2)
    M['d'] = D2
    lit = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    html = html[:mc.start(1)] + lit(C) + html[mc.end(1):]
    html = html[:mm.start(1)] + lit(M) + html[mm.end(1):]
    open(destino, 'w', encoding='utf8').write(html)
    soma = lambda rs, a: sum(r[12] for r in rs if r[1][:4] == a)
    print(json.dumps({
        'anos_trocados': anos, 'linhas_no_dash': len(D2), 'notas_novas_ou_mudadas': len(novas) - preservadas,
        'notas_mantidas_com_marcacao': preservadas, 'notas_antigas_que_sumiram': sumidas,
        'triagem_notas_novas': dict(triagem),
        'alertas_notas_novas': dict(collections.Counter(r[16] for r, o in zip(D2, origem_idx) if o is None and r[13])),
        'ultima_nota': meta['asof'], 'ligacoes_power_bi': len(C['match']),
        'receita_por_ano_antes': {a: round(soma(D, a), 2) for a in anos},
        'receita_por_ano_depois': {a: round(soma(D2, a), 2) for a in anos},
        'arquivos': {k: dict(v) for k, v in rel.items()}}, ensure_ascii=False, indent=1))
    # Trava (22/12/2026, para rodar dentro do tools/atualizar.sh): nota antiga que some da exportação nova é sinal de
    # arquivo errado ou cortado. Até 0,5% (ou 20 notas) passa; acima disso para.
    if sumidas > max(20, preservadas * 0.005):
        print('PAROU: %d notas que já estavam no dash não vieram na exportação nova (mais de 0,5%%). '
              'Confira se o arquivo é a exportação completa dos anos trocados.' % sumidas, file=sys.stderr)
        sys.exit(3)


if __name__ == '__main__':
    if len(sys.argv) < 4:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
