"""Trava de conferência da atualização mensal (prioridade 3 da auditoria de 16/12/2026).

Uso:
  python3 -I tools/conferir_publicacao.py retrato  <chaves.json> <pasta_site> <saida.json>
  python3 -I tools/conferir_publicacao.py conferir <chaves.json> <pasta_site> <antes.json> [--manual tools/conferencia/manual.json]
             [--aceitar painel,intel,...] [--relatorio arquivo.md]

"retrato" decifra a versão completa ('todos') de cada dash publicado em <pasta_site>/data e guarda os números-chave.
"conferir" roda depois do gerar.py / gerar_c360.py e só termina com código 0 se TUDO bater:
  1. Abertura: toda versão de todo dash (e a ficha 360° de cada uma) decifra com a chave do chaves.json.
  2. Meses fechados não mudam: nos meses que já estavam fechados na versão anterior, o faturamento mês a mês de
     Painel, CRIA, Integra, Cashback, Colostro e AltaLYTE e o total da Inteligência têm que ser os mesmos (R$ 1).
     Foi isso que faltou em 09/12, quando a Inteligência voltou para 90,32. Se a mudança for de propósito
     (ex.: base revisada), rode de novo com --aceitar <dash>.
  3. Números conversam: Leite 2026 nos meses fechados do Painel = CRIA = Integra (+ o informado à mão sem cliente,
     que o portal soma pelo notas-dados.js) = Inteligência. O valor à mão do notas-dados.js tem que ser o do manual.json.
  4. Carteira: nenhuma versão de técnico/distrital/regional do CRIA, Integra, Cashback, Colostro e AltaLYTE tem
     cliente (ou distrital) de fora da carteira.
  5. Data de corte: CRIA, Integra e Cashback com a mesma última venda (avisa se Colostro, AltaLYTE e Metas divergirem).
Não grava nada no site nem nas chaves. Nada é estimado: só compara números que estão nos próprios dashs."""
import os, sys, re, json, gzip, base64, glob, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import recortar as R

DASHS = ['painel', 'cria', 'integra', 'cashback', 'colostro', 'altalyte', 'neonatos', 'share', 'intel', 'metas']
C360 = ['cria', 'integra', 'cashback', 'colostro', 'altalyte']
TOL = 1.0
br = lambda x, d=2: f'{x:,.{d}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')


def decifrar(site, did, e, aad=None):
    b = open(os.path.join(site, 'data', *(aad or did).split('/'), e['f'] + '.bin'), 'rb').read()
    return gzip.decompress(AESGCM(base64.b64decode(e['k'])).decrypt(b[:12], b[12:], (aad or did).encode())).decode('utf8')


def lit(h, nome):
    r = R._find_literal(h, nome)
    return r[2] if r else None


def numeros(did, h):
    """Números-chave de um dash: séries mensais {'AAAA-MM': valor} e a data de corte."""
    o = {'serie': {}, 'corte': None}
    if did == 'painel':
        S = lit(h, 'BI_DEPT_SNAPSHOT')
        for ids in S['areas'].values():
            for i, ys in ids.items():
                if i in ('acw_sub', 'acw_direct'):   # já estão dentro de 'acw' (mesma regra do conferencia.py)
                    continue
                for y, s in ys.items():
                    for m, v in enumerate(s['f']):
                        k = f'{y}-{m + 1:02d}'; o['serie'][k] = o['serie'].get(k, 0) + v
        o['corte'] = S['latest'].get('2026'); o['meses_fechados_2026'] = S['cut']
    elif did in ('cria', 'integra', 'cashback'):
        E = lit(h, 'EMP_LEITE_DEP')
        for y, arr in E.items():
            for m, v in enumerate(arr):
                o['serie'][f'{y}-{m + 1:02d}'] = v
        o['corte'] = ultima_venda(h)
    elif did in ('colostro', 'altalyte'):
        D = lit(h, 'DB')
        for r in D['rows']:
            if r.get('op') == 'X':   # doação (se existir no arquivo, fica fora)
                continue
            k = f"{r['ano']}-{r['mes']:02d}"; o['serie'][k] = o['serie'].get(k, 0) + (r.get('fat') or 0)
        o['corte'] = D.get('ultima_data')
    elif did == 'intel':
        m = re.search(r'"total2026":([0-9.]+),"outros2026":([0-9.]+),"painel2026":([0-9.]+)', h)
        p = re.search(r'"periodo_dash":"jan–(\w+)"', h)
        o['total2026'] = float(m.group(1)) if m else None
        o['ate_mes'] = p.group(1) if p else None
    elif did == 'metas':
        m = re.search(r'"corte":"(\d{4}-\d{2}-\d{2})"', h); o['corte'] = m.group(1) if m else None
    return o


def ultima_venda(h):
    """Maior data das vendas embutidas (SALES e SALES_EXTRA, coluna 13), como o lastSaleLabel() do dash."""
    ds = []
    for rx, g in ((R.SALES_RE, 2), (R.EXTRA_RE, 6)):
        m = rx.search(h)
        if m:
            ds += [r[13] for r in json.loads(gzip.decompress(base64.b64decode(m.group(g)))) if len(r) > 13 and r[13]]
    return max(ds) if ds else None


def fechados(corte):
    """Primeiro mês NÃO fechado ('AAAA-MM'): corte 2026-12-15 -> '2026-12' (fechado até nov); corte 2026-11-30 -> '2026-12'."""
    if not corte: return None
    d = datetime.date.fromisoformat(corte[:10])
    if (d + datetime.timedelta(days=1)).month != d.month:
        d = d + datetime.timedelta(days=1)
    return f'{d.year}-{d.month:02d}'


def retrato(chaves, site):
    return {did: numeros(did, decifrar(site, did, chaves[did]['todos'])) for did in DASHS
            if did in chaves and 'todos' in chaves[did] and os.path.exists(os.path.join(site, 'data', did, chaves[did]['todos']['f'] + '.bin'))}


MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']


def conferir(chaves, site, antes, manual, aceitar):
    falhas, avisos, ok = [], [], []
    todos = {}
    # 1. tudo abre
    n = 0
    for did in DASHS:
        for esc, e in (chaves.get(did) or {}).items():
            p = os.path.join(site, 'data', did, e['f'] + '.bin')
            if not os.path.exists(p):
                if esc == 'todos': falhas.append(f'{did}: versão completa não existe em data/{did}/')
                continue
            try:
                h = decifrar(site, did, e); n += 1
                if esc == 'todos': todos[did] = h
                if did in C360 and os.path.exists(os.path.join(site, 'data', 'c360', did, e['f'] + '.bin')):
                    decifrar(site, did, e, 'c360/' + did)
            except Exception as x:
                falhas.append(f'{did} {esc}: não abre com a chave ({type(x).__name__})')
    ok.append(f'{n} versões de dash abrem com a chave do chaves.json')
    depois = {did: numeros(did, h) for did, h in todos.items()}

    # 2. meses fechados não mudam
    for did, d in depois.items():
        a = antes.get(did)
        if not a: continue
        if 'total2026' in d:
            if a.get('ate_mes') == d.get('ate_mes') and a.get('total2026') and abs(d['total2026'] - a['total2026']) > TOL:
                (avisos if did in aceitar else falhas).append(
                    f"{did}: Leite jan–{d['ate_mes']}/26 mudou de R$ {br(a['total2026'])} para R$ {br(d['total2026'])}" + (' (aceito)' if did in aceitar else ''))
            continue
        lim = min(filter(None, [fechados(a.get('corte')), fechados(d.get('corte'))]), default=None)
        if not lim or not d['serie']: continue
        dif = [(k, a['serie'].get(k, 0), v) for k, v in sorted(d['serie'].items()) if k < lim and abs(v - a['serie'].get(k, 0)) > TOL]
        dif += [(k, v, 0) for k, v in a['serie'].items() if k < lim and k not in d['serie'] and abs(v) > TOL]
        if dif:
            txt = '; '.join(f'{MESES[int(k[5:]) - 1]}/{k[2:4]} R$ {br(x)} → R$ {br(y)}' for k, x, y in dif[:6])
            (avisos if did in aceitar else falhas).append(f'{did}: {len(dif)} mês(es) fechado(s) mudaram: {txt}' + (' (aceito)' if did in aceitar else ''))
        else:
            ult = max(k for k in d['serie'] if k < lim)
            ok.append(f'{did}: meses fechados até {MESES[int(ult[5:]) - 1]}/{ult[2:4]} iguais à versão anterior')

    # 3. números conversam
    man = {}
    if manual:
        for ln in manual['linhas'].values():
            for mes, v in ln.items(): man[int(mes)] = man.get(int(mes), 0) + v
        js = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'notas-dados.js'), encoding='utf8').read()
        mj = re.search(r'MANUAL_2026 = (\{[^}]*\})', js)
        mjs = {int(k) + 1: v for k, v in json.loads(re.sub(r'(\d+):', r'"\1":', mj.group(1))).items()} if mj else {}
        if any(abs(mjs.get(k, 0) - v) > 0.01 for k, v in man.items()) or set(mjs) - set(man):
            falhas.append(f'notas-dados.js (MANUAL_2026) não é o manual.json: {mjs} x {man}')
    P = depois.get('painel')
    if P:
        nf = P.get('meses_fechados_2026') or 0
        ref = sum(P['serie'].get(f'2026-{m:02d}', 0) for m in range(1, nf + 1))
        per = f'jan–{MESES[nf - 1]}/26'
        for did in ('cria', 'integra'):
            if did not in depois: continue
            v = sum(depois[did]['serie'].get(f'2026-{m:02d}', 0) + man.get(m, 0) for m in range(1, nf + 1))
            (ok if abs(v - ref) <= TOL else falhas).append(f'{did} x Painel, Leite {per}: R$ {br(v)} x R$ {br(ref)}')
        if 'cashback' in depois:
            v = sum(depois['cashback']['serie'].get(f'2026-{m:02d}', 0) + man.get(m, 0) for m in range(1, nf + 1))
            avisos.append(f'cashback x Painel, Leite {per}: R$ {br(v)} x R$ {br(ref)} (o Cashback mantém Hércules/Herói no Leite)')
        I = depois.get('intel')
        if I and I.get('total2026') is not None:
            if I.get('ate_mes') == MESES[nf - 1]:
                (ok if abs(I['total2026'] - ref) <= TOL else falhas).append(f"intel x Painel, Leite {per}: R$ {br(I['total2026'])} x R$ {br(ref)}")
            else:
                (avisos if 'intel' in aceitar else falhas).append(f"intel vai até {I.get('ate_mes')}/26 e o Painel até {MESES[nf - 1]}/26: gerar a Inteligência de novo (e rodar o patch_intel_manual.py)")

    # 4. carteira
    tot_v, ruins = 0, []
    reg = set(l.strip() for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'regionais.txt'), encoding='utf8') if l.strip())
    for did in ('cria', 'integra', 'cashback'):
        if did not in todos: continue
        t0 = todos[did]
        for esc, e in chaves[did].items():
            if esc == 'todos' or e['f'] == chaves[did]['todos']['f']: continue
            p = os.path.join(site, 'data', did, e['f'] + '.bin')
            if not os.path.exists(p): continue
            modo, nome = ('tecnico', esc[2:]) if esc.startswith('T:') else (('regional' if esc in reg else 'distrital'), esc)
            perm = R.clientes_permitidos(t0, nome, modo)
            h = decifrar(site, did, e)
            sn = {R.norm(x) for x in (lit(h, 'SN') or [])}
            bc = {R.norm(c.get('cliente')) for c in (lit(h, 'BASE_CLIENTS') or [])}
            if modo == 'tecnico':   # versão não entregue: a linha somada, sem nome, pode ficar
                sn = {x for x in sn if 'DEMAIS CLIENTES' not in x}
            fora = {x for x in sn | bc if x and x not in perm}
            if modo != 'tecnico':   # nem somado, nem no total da empresa (Fael, 23/12/2026)
                fora |= {k for k in ('EMP_TOTAL', 'EMP_LEITE_DEP', 'EMP_SEM_LEITE') if lit(h, k)}
                if 'FORA DA CARTEIRA' in (lit(h, 'SR') or []): fora.add('FORA DA CARTEIRA')
                campo, SR = (11 if modo == 'regional' else 12), lit(h, 'SR') or []
                vd = json.loads(gzip.decompress(base64.b64decode(R.SALES_RE.search(h).group(2))))
                de_quem = {SR[r[11]] if campo == 11 else r[12] for r in vd if len(r) == 19}
                fora |= {'venda de ' + str(x) for x in de_quem if (R.norm if campo == 11 else R.canon_dist)(x) != R.norm(nome)}
            tot_v += 1
            if fora: ruins.append(f'{did} {esc}: {len(fora)} cliente(s) de fora, ex.: {sorted(fora)[:2]}')
    for did in ('colostro', 'altalyte'):
        if did not in todos: continue
        for esc, e in chaves[did].items():
            if esc == 'todos' or e['f'] == chaves[did]['todos']['f']: continue
            p = os.path.join(site, 'data', did, e['f'] + '.bin')
            if not os.path.exists(p): continue
            h = decifrar(site, did, e)
            D = lit(h, 'DB')
            campo = 'reg' if esc in reg else 'dist'
            # nada de outra carteira, nem somado (Fael, 23/12/2026)
            fora = {r.get('cli') or r.get(campo) for r in D['rows'] + (lit(h, 'DB_COMPLEMENTO') or [])
                    if R.norm(r.get(campo) or '') != R.norm(esc) or 'DEMAIS CLIENTES' in str(r.get('cli') or '')}
            if D.get('real_forecast_2026'): fora.add('realizado nacional (real_forecast_2026)')
            tot_v += 1
            if fora: ruins.append(f'{did} {esc}: linhas de {sorted(map(str, fora))[:2]}')
    if ruins: falhas += ['VAZAMENTO DE CARTEIRA ' + r for r in ruins]
    else: ok.append(f'carteira: {tot_v} versões de técnico/distrital/regional sem cliente, venda ou total de fora')

    # 5. data de corte
    cs = {did: depois[did].get('corte') for did in ('cria', 'integra', 'cashback', 'colostro', 'altalyte', 'metas') if did in depois}
    trio = {cs.get(d) for d in ('cria', 'integra', 'cashback') if d in cs}
    (ok if len(trio) == 1 else falhas).append('última venda CRIA/Integra/Cashback: ' + ', '.join(f'{d} {cs.get(d)}' for d in ('cria', 'integra', 'cashback') if d in cs))
    outros = {d: c for d, c in cs.items() if d in ('colostro', 'altalyte', 'metas') and c not in trio}
    if outros: avisos.append('data de corte diferente do CRIA: ' + ', '.join(f'{d} {c}' for d, c in outros.items()))
    return falhas, avisos, ok, depois


def main():
    acao, kf, site = sys.argv[1:4]
    chaves = json.load(open(kf, encoding='utf8'))
    if acao == 'retrato':
        json.dump(retrato(chaves, site), open(sys.argv[4], 'w', encoding='utf8'), ensure_ascii=False)
        print('retrato gravado em', sys.argv[4]); return
    antes = json.load(open(sys.argv[4], encoding='utf8'))
    arg = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else None
    manual = json.load(open(arg('--manual'), encoding='utf8')) if arg('--manual') else None
    aceitar = set(filter(None, (arg('--aceitar') or '').split(',')))
    falhas, avisos, ok, _ = conferir(chaves, site, antes, manual, aceitar)
    agora = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).strftime('%d/%m/%Y %H:%M')
    md = [f'# Conferência da publicação ({agora})', '', f"**{'PODE PUBLICAR' if not falhas else 'NÃO PUBLICAR: ' + str(len(falhas)) + ' falha(s)'}**", '']
    md += ['## Falhas', ''] + [f'- {x}' for x in falhas] + [''] if falhas else []
    md += ['## Avisos', ''] + [f'- {x}' for x in avisos] + [''] if avisos else []
    md += ['## Confere', ''] + [f'- {x}' for x in ok]
    txt = '\n'.join(md); print(txt)
    if arg('--relatorio'): open(arg('--relatorio'), 'w', encoding='utf8').write(txt + '\n')
    sys.exit(1 if falhas else 0)


if __name__ == '__main__':
    main()
