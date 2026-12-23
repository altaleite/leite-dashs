#!/usr/bin/env python3
"""Técnico de cada cliente do CRIA e do Integra direto do Hub (pedido do Fael, 23/12/2026).

Uso: python3 -I tools/tecnicos_hub.py <pasta_htmls> <chaves.json> [--site .] [--intel] [--json hub.json] [--guardar hub.json]

O cadastro só muda no Hub, mas o HTML-fonte do CRIA e do Integra guarda o técnico da época em que foi feito. Antes de
gerar os dashs, o tools/atualizar.sh chama isto, que lê o Hub (ação hub_tecnicos, tools/HubTecnicos.gs) e troca SÓ o
campo "tecnico" nos HTMLs mais novos da pasta:
- CRIA: BASE_CLIENTS e BASE_SAIDAS, pelo código do cliente (o id do Hub);
- Integra: BASE_CLIENTS e BASE_SAIDAS, pelo nome do cliente (aba Integra do Hub);
- com --intel, a Inteligência de Mercado (campo "te" das contas, mesma regra do tools/inteligencia/motor.py). Se não
  há Inteligência na pasta, ou a da pasta não é a que está no ar, parte da publicada em <site>/data e grava uma nova.
Nada mais muda: vendas, valores, situação e lista de clientes ficam iguais (conferido no fim; se algo mais mudou, para).
Só cliente ATIVO no Hub troca de técnico; saída fica com o que o arquivo já tinha (é histórico). Cliente que não está
no Hub também fica como estava e aparece no aviso.
O tools/metas/gerar_metas.py usa o mesmo arquivo com --hub <hub.json> (sai do --guardar).
Se o Hub não responde ou responde pela metade, sai 1 e nada é trocado.
"""
import base64, datetime, glob, gzip, hashlib, hmac, json, os, re, sys, time, urllib.request
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import recortar as R
import trocar_chaves

MIN_ATIVOS = {'cria': 150, 'integra': 50}   # em 23/12/2026: 222 e 86. Menos que isto = leitura incompleta


def buscar(chaves):
    url = re.search(r"APPS_SCRIPT_URL\s*[:=]\s*'(https://script\.google\.com/[^']+)'",
                    open(os.path.join(AQUI, '..', 'auth.js'), encoding='utf8').read()).group(1)
    seg = trocar_chaves.segredo(chaves)
    erro = None
    for espera in (0, 5, 15):
        time.sleep(espera)
        ts = str(int(time.time() * 1000))
        prova = hmac.new(seg.encode(), ('hub_tecnicos|' + ts).encode(), hashlib.sha256).hexdigest()
        corpo = json.dumps({'action': 'hub_tecnicos', 'ts': ts, 'prova': prova}).encode()
        try:
            req = urllib.request.Request(url, corpo, {'Content-Type': 'text/plain;charset=utf-8'})
            with urllib.request.urlopen(req, timeout=90) as r:
                d = json.loads(r.read().decode('utf8'))
        except Exception as e:
            erro = str(e); continue
        if d.get('ok'):
            return d
        erro = d.get('error')
    raise SystemExit(f'Hub: não consegui ler os técnicos ({erro}). Nada foi trocado.')


def conferir(d):
    for prog, minimo in MIN_ATIVOS.items():
        at = [c for c in d[prog] if c['status'] == 'ativo']
        if len(at) < minimo:
            raise SystemExit(f'Hub: só {len(at)} clientes ativos no {prog} (esperado {minimo} ou mais). Nada foi trocado.')
        sem = [c['cliente'] for c in at if not c['tecnico']]
        if len(sem) > len(at) * 0.2:
            raise SystemExit(f'Hub: {len(sem)} de {len(at)} ativos do {prog} sem técnico. Nada foi trocado.')
        if sem:
            print(f'AVISO {prog}: {len(sem)} ativos sem técnico no Hub: {", ".join(sem[:8])}')
        fora = sorted({c['tecnico'] for c in at if c['tecnico'] and not R.canon_tec(c['tecnico'])})
        if fora:
            print(f'AVISO {prog}: técnico do Hub fora da lista TECNICOS (tools/recortar.py e Codigo.gs): {", ".join(fora)}')


def mapas(d):
    """CRIA por código; Integra por nome. Técnico só dos ativos; None = está no Hub, mas não é ativo (não troca)."""
    cria = {str(c['id']).strip(): c['tecnico'] if c['status'] == 'ativo' else None for c in d['cria']}
    integra = {}
    for c in sorted(d['integra'], key=lambda c: c['status'] == 'ativo'):   # ativo por último: vale sobre o de mesmo nome
        integra[R.norm(c['cliente'])] = c['tecnico'] if c['status'] == 'ativo' else None
    return cria, integra


def chave(c, prog):
    return str(c.get('codigo', '')).strip() if prog == 'cria' else R.norm(c.get('cliente'))


def donos(d):
    """{cliente: técnico} para o Metas: um por cliente ativo; nos dois programas vale o do CRIA (Fael, 14/12/2026)."""
    out = {}
    for prog in ('integra', 'cria'):
        for c in d[prog]:
            t = R.canon_tec(c['tecnico'])
            if c['status'] == 'ativo' and t:
                out[R.norm(c['cliente'])] = t
    return out


def trocar_programa(t, prog, mapa):
    """Troca o tecnico em BASE_CLIENTS/BASE_SAIDAS. Devolve (html, trocas, não achados no Hub)."""
    trocas, sem = [], []
    for nome in ('BASE_CLIENTS', 'BASE_SAIDAS'):
        r = R._find_literal(t, nome)
        if not r:
            continue
        s, e, lista = r
        for c in lista:
            k = chave(c, prog)
            if k not in mapa:
                sem.append(c.get('cliente')); continue
            if not mapa[k]:                       # saída, ou ativo ainda sem técnico no Hub: fica como estava
                continue
            novo, velho = mapa[k], c.get('tecnico') or ''
            if novo != velho:
                if R.canon_tec(novo) != R.canon_tec(velho) or not R.canon_tec(novo):   # não só a grafia do nome
                    trocas.append((nome, c.get('cliente'), velho, novo))
                c['tecnico'] = novo
        t = t[:s] + R._dump(lista) + t[e:]
    return t, trocas, sem


def so_tecnico_mudou(a, b):
    """Fora do campo tecnico, os dois HTMLs têm de ser idênticos."""
    def limpo(t):
        for nome in ('BASE_CLIENTS', 'BASE_SAIDAS'):
            r = R._find_literal(t, nome)
            if r:
                t = t[:r[0]] + json.dumps([{k: v for k, v in c.items() if k != 'tecnico'} for c in r[2]]) + t[r[1]:]
        return t
    return limpo(a) == limpo(b)


def gravar(caminho, t):
    tmp = caminho + '.tmp'
    open(tmp, 'w', encoding='utf8').write(t); os.replace(tmp, caminho)


def ult(pasta, nome):
    fs = sorted(glob.glob(os.path.join(pasta, f'Leite_Alta_{nome}_*.html')))
    return fs[-1] if fs else None


def decifrar(site, did, e):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    b = open(os.path.join(site, 'data', did, e['f'] + '.bin'), 'rb').read()
    return gzip.decompress(AESGCM(base64.b64decode(e['k'])).decrypt(b[:12], b[12:], did.encode())).decode('utf8')


DADOS_RE = re.compile(r'(<script id="dados" type="application/json">)(.*?)(</script>)', re.S)


def contas_intel(D):
    """A lista de contas (dicts com n e te), onde quer que ela esteja no JSON."""
    fila = [D]
    while fila:
        x = fila.pop()
        if isinstance(x, list) and x and isinstance(x[0], dict) and 'te' in x[0] and 'n' in x[0]:
            return x
        fila += [v for v in (x.values() if isinstance(x, dict) else x if isinstance(x, list) else []) if isinstance(v, (dict, list))]
    raise SystemExit('Inteligência: não achei a lista de contas com técnico.')


def trocar_intel(t, programas):
    m = DADOS_RE.search(t)
    if not m:
        raise SystemExit('Inteligência: não achei os dados no HTML.')
    por_nome = {}
    for lista in programas:                       # mesma regra do motor.py: cliente, nome2 e nome3
        for c in lista:
            if not c.get('tecnico'): continue
            for n in {R.norm(c.get(k)) for k in ('cliente', 'nome2', 'nome3')} - {'', '.'}:
                por_nome.setdefault(n, {}).setdefault(R.canon_tec(c['tecnico']) or c['tecnico'], c['tecnico'])
    bruto = m.group(2); D = json.loads(bruto); mud = []
    for c in contas_intel(D):
        achou = por_nome.get(R.norm(c['n']), {}) if c.get('pg') else {}
        novo = sorted(achou.values())             # nome como está no Hub, sem repetir a mesma pessoa
        if not achou:                             # só saídas (ou fora dos programas): fica como estava
            continue
        if sorted({R.canon_tec(x) or x for x in c['te']}) != sorted(achou):
            mud.append((c['n'], c['te'], novo))
        c['te'] = novo
    return t[:m.start(2)] + R._dump(D).replace('</', '<\\/') + t[m.end(2):], mud


def main():
    a = sys.argv[1:]
    def opc(nome, padrao=None):
        if nome not in a: return padrao
        i = a.index(nome); v = a[i + 1]; del a[i:i + 2]; return v
    site, arq, guardar = opc('--site', '.'), opc('--json'), opc('--guardar')
    intel = '--intel' in a
    a = [x for x in a if x != '--intel']
    if len(a) != 2: raise SystemExit(__doc__)
    pasta, chaves = a[0], json.load(open(a[1], encoding='utf8'))
    d = json.load(open(arq, encoding='utf8')) if arq else buscar(chaves)
    conferir(d)
    if guardar: json.dump(d, open(guardar, 'w', encoding='utf8'), ensure_ascii=False)
    m = dict(zip(('cria', 'integra'), mapas(d)))
    listas, prontos = {}, []
    for prog, nome in (('cria', 'CRIA'), ('integra', 'Integra')):
        f = ult(pasta, nome)
        # sem HTML novo na pasta, a Inteligência usa a lista publicada (e só ela)
        t0 = open(f, encoding='utf8').read() if f else (decifrar(site, prog, chaves[prog]['todos']) if intel else None)
        if t0 is None:
            print(f'{nome}: sem HTML na pasta, nada a trocar'); continue
        t1, trocas, sem = trocar_programa(t0, prog, m[prog])
        if not so_tecnico_mudou(t0, t1):
            raise SystemExit(f'{nome}: mudou mais do que o técnico. Nada foi gravado.')
        listas[prog] = [c for c in R._find_literal(t1, 'BASE_CLIENTS')[2] if m[prog].get(chave(c, prog))]
        if f:
            print(f'{nome}: {len(trocas)} clientes com técnico trocado pelo do Hub ({os.path.basename(f)})')
            for onde, c, v, n in trocas:
                print(f'   {c}: {v or "(vazio)"} -> {n or "(vazio)"}' + (' [saída]' if onde == 'BASE_SAIDAS' else ''))
            if t1 != t0: prontos.append((f, t1))
        if sem: print(f'AVISO {nome}: {len(sem)} fora do Hub, ficam como estavam: {", ".join(map(str, sem[:8]))}')
    if intel:
        t0 = decifrar(site, 'intel', chaves['intel']['todos'])
        t1, mud = trocar_intel(t0, listas.values())
        print(f'Inteligência: {len(mud)} contas com técnico trocado')
        for n, v, x in mud: print(f'   {n}: {", ".join(v) or "(vazio)"} -> {", ".join(x) or "(vazio)"}')
        if mud:
            base = os.path.join(pasta, 'Leite_Alta_Inteligencia_' + (datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3)))).strftime('%Y%m%d'))
            saida = next(base + s + '.html' for s in [''] + list('bcdefghijklmnopqrstuvwxyz') if not os.path.exists(base + s + '.html'))
            u = ult(pasta, 'Inteligencia')
            if u and saida < u: raise SystemExit(f'Inteligência: {os.path.basename(u)} é mais novo que hoje; confira a pasta.')
            prontos.append((saida, t1))
    for f, t in prontos:                          # só grava depois de tudo conferido
        gravar(f, t)
    print('técnicos do Hub: ok (' + str(len(prontos)) + ' arquivo(s) atualizado(s))')


if __name__ == '__main__':
    main()
