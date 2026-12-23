#!/usr/bin/env python3
"""Troca as chaves de todos os dashs. Rodar SEMPRE que alguém sair da equipe (Fael, 23/12/2026).

  python3 -I tools/trocar_chaves.py trocar  <chaves.json> [--tirar "T:Nome da Pessoa"]... [--sem-publicar]
  python3 -I tools/trocar_chaves.py limpar  <chaves.json>      # 1 hora depois: tira do site os arquivos antigos
  python3 -I tools/trocar_chaves.py desfazer <chaves.json>     # antes da limpeza: volta às chaves de antes

Antes: a pessoa já tem de estar com ativo = NÃO na planilha de Acessos (é isso que corta a entrada; a troca invalida as
chaves que ela possa ter guardado). --tirar apaga a versão da carteira dela, se houver.

O que "trocar" faz, sem refazer nenhum dash (o conteúdo não muda):
  1. baixa o que está publicado e confere que o servidor do login e o chaves.json têm as mesmas chaves;
  2. recifra cada arquivo (dashs, ficha 360° e base do Hub) com chave e nome novos, ao lado dos antigos, e confere;
  3. publica e espera todos os arquivos novos aparecerem no site;
  4. só então avisa o servidor (tools/TrocaChaves.gs), que calcula as mesmas chaves novas e passa a entregá-las;
  5. confere no servidor e só aí troca o chaves.json (o anterior fica ao lado, chaves_antes_<lote>.json).
Quem está com a página aberta continua: os arquivos antigos ficam no site até o "limpar".
Se tools/regionais_publicadas.json mudar, levar para a main num PR. Enquanto roda, ninguém pode publicar dados.
Nenhuma chave é impressa, colada ou enviada. O chaves.json nunca vai ao GitHub.
"""
import base64, concurrent.futures, glob, hashlib, hmac, json, os, re, secrets, subprocess, sys, time, urllib.error, urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://altaleite.github.io/leite-dashs/'
SO_LOCAL = ('hub', 'metas_resumo')   # não ficam no servidor do login


def segredo(chaves):
    """Igual ao trocaSegredo_ do tools/TrocaChaves.gs: todas as chaves de carteira juntas (texto base64)."""
    linhas = set()
    for d, escs in chaves.items():
        if d in SO_LOCAL:
            continue
        geral = (escs.get('todos') or {}).get('f')
        linhas |= {f"{d}|{e['f']}|{e['k']}" for esc, e in escs.items() if esc != 'todos' and e['f'] != geral}
    if len(linhas) < 20:
        raise SystemExit('chaves de carteira de menos para o segredo')
    return base64.b64encode(hashlib.sha256('\n'.join(sorted(linhas)).encode()).digest()).decode()


def _hmac(texto, seg):
    return hmac.new(seg.encode(), texto.encode(), hashlib.sha256)


def nova(seg, lote, dash, f):
    fim = f'{lote}|{dash}|{f}'
    return {'k': base64.b64encode(_hmac('k|' + fim, seg).digest()).decode(), 'f': _hmac('f|' + fim, seg).hexdigest()[:16]}


def derivar(chaves, lote, tirar=()):
    seg, out = segredo(chaves), {}
    for d, escs in chaves.items():
        if d == 'metas_resumo':
            out[d] = escs      # só o servidor tem essa (RESUMO_KEY); nunca foi para navegador
            continue
        out[d] = {esc: nova(seg, lote, d, e['f']) for esc, e in escs.items() if esc == 'todos' or esc not in tirar}
    return out


def recifrar(site, velhas, novas):
    """Escreve os arquivos novos ao lado dos antigos. Devolve os caminhos novos (a partir de data/)."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    feitos = {}
    for d, escs in velhas.items():
        if d == 'metas_resumo':
            continue
        for esc, e in escs.items():
            n = novas[d].get(esc)
            if not n or (d, e['f']) in feitos:
                continue
            feitos[(d, e['f'])] = []
            for pasta, fim, aad in ((d, '', d), ('c360/' + d, '', 'c360/' + d), (d, '-vendas', d)):
                if fim and d != 'hub':
                    continue
                de = os.path.join(site, 'data', pasta, e['f'] + fim + '.bin')
                if not os.path.exists(de):
                    if pasta == d and not fim:
                        raise SystemExit(f'{d} {esc}: falta o arquivo publicado')
                    continue
                b = open(de, 'rb').read()
                claro = AESGCM(base64.b64decode(e['k'])).decrypt(b[:12], b[12:], aad.encode())
                iv = os.urandom(12)
                caixa = AESGCM(base64.b64decode(n['k']))
                ct = caixa.encrypt(iv, claro, aad.encode())
                para = os.path.join(site, 'data', pasta, n['f'] + fim + '.bin')
                open(para, 'wb').write(iv + ct)
                g = open(para, 'rb').read()
                if caixa.decrypt(g[:12], g[12:], aad.encode()) != claro:
                    raise SystemExit(f'{d} {esc}: o arquivo novo não abre igual ao antigo')
                feitos[(d, e['f'])].append(f'{pasta}/{n["f"]}{fim}.bin')
    return sorted(p for l in feitos.values() for p in l)


def url_login():
    return re.search(r"APPS_SCRIPT_URL\s*=\s*'([^']+)'", open(os.path.join(RAIZ, 'auth.js'), encoding='utf8').read()).group(1)


def saude():
    with urllib.request.urlopen(url_login() + '?action=saude', timeout=60) as r:
        return json.load(r)['dashs']


def servidor_igual(chaves, s=None):
    s = saude() if s is None else s
    dif = [d for d in set(s) | set(chaves) if d not in SO_LOCAL and
           sorted(s.get(d) or []) != sorted(e['f'] for e in chaves.get(d, {}).values())]
    return sorted(dif)


def avisar(seg, **pedido):
    texto = json.dumps({**pedido, 'em': int(time.time() * 1000)}, ensure_ascii=False)
    corpo = json.dumps({'action': 'trocar_chaves', 'pedido': texto, 'prova': _hmac(texto, seg).hexdigest()}).encode()
    req = urllib.request.Request(url_login(), data=corpo, headers={'Content-Type': 'text/plain;charset=utf-8'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode('utf8'))


def sh(*a):
    return subprocess.run(a, cwd=RAIZ, check=True, capture_output=True, text=True).stdout.strip()


def publicado():
    return sh('git', 'ls-remote', 'origin', 'refs/heads/dados').split()[0]


def publicar(antes):
    if publicado() != antes:
        raise SystemExit('PAREI: alguém publicou dados no meio da troca. Nada mudou no site. Rode de novo.')
    subprocess.run(['bash', 'tools/dados.sh', 'publicar'], cwd=RAIZ, check=True)


def no_ar(caminho):
    req = urllib.request.Request(f'{SITE}data/{caminho}?v={int(time.time())}', method='HEAD')
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status == 200 and int(r.headers.get('content-length') or 0) == os.path.getsize(os.path.join(RAIZ, 'data', caminho))
    except (urllib.error.URLError, TimeoutError):
        return False


def esperar(caminhos, minutos=20):
    fim, falta = time.time() + minutos * 60, list(caminhos)
    while falta:
        with concurrent.futures.ThreadPoolExecutor(8) as ex:
            falta = [c for c, ok in zip(falta, ex.map(no_ar, falta)) if not ok]
        if falta and time.time() > fim:
            raise SystemExit(f'PAREI: {len(falta)} arquivos novos ainda não estão no site. As chaves antigas continuam valendo.')
        if falta:
            print(f'esperando o site: faltam {len(falta)} de {len(caminhos)}', flush=True)
            time.sleep(20)


def gravar(caminho, dados):
    tmp = caminho + '.tmp'
    json.dump(dados, open(tmp, 'w', encoding='utf8'), indent=1, ensure_ascii=False)
    os.replace(tmp, caminho)


def registro_regional(velhas, novas):
    p = os.path.join(RAIZ, 'tools', 'regionais_publicadas.json')
    r = json.load(open(p, encoding='utf8'))
    para = {(d, e['f']): novas[d][esc]['f'] for d, escs in velhas.items() if d != 'metas_resumo' for esc, e in escs.items() if esc in novas[d]}
    novo = {nome: {d: para.get((d, f), f) for d, f in ids.items()} for nome, ids in r.items()}
    if novo != r:
        open(p, 'w', encoding='utf8').write(json.dumps(novo, indent=2, ensure_ascii=False) + '\n')
        print('tools/regionais_publicadas.json mudou: levar para a main num PR.')


def trocar(arq, tirar, so_ensaio):
    velhas = json.load(open(arq, encoding='utf8'))
    for t in tirar:
        if not any(t in escs for escs in velhas.values()):
            raise SystemExit(f'--tirar {t}: essa versão não existe no chaves.json')
    subprocess.run(['bash', 'tools/dados.sh', 'baixar'], cwd=RAIZ, check=True)
    base = sh('git', 'rev-parse', 'FETCH_HEAD')
    dif = servidor_igual(velhas)
    if dif:
        raise SystemExit('PAREI: o servidor do login e o chaves.json estão diferentes em: ' + ', '.join(dif))
    lote = secrets.token_hex(16)
    novas = derivar(velhas, lote, tirar)
    arquivos = recifrar(RAIZ, velhas, novas)
    print(f'{len(arquivos)} arquivos recifrados e conferidos (troca {lote[:8]})', flush=True)
    if so_ensaio:
        print('Ensaio: nada foi publicado.')
        return
    pasta = os.path.dirname(os.path.abspath(arq))
    gravar(os.path.join(pasta, f'chaves_antes_{lote}.json'), velhas)
    publicar(base)
    esperar(arquivos)
    if json.load(open(arq, encoding='utf8')) != velhas:
        raise SystemExit('PAREI: o chaves.json mudou no meio da troca. O servidor continua com as chaves antigas.')
    r = avisar(segredo(velhas), op='ativar', lote=lote, tirar=list(tirar), hub=velhas['hub']['clientes']['f'])
    # Mesmo que a resposta se perca, quem diz se trocou é o servidor.
    dif = servidor_igual(novas)
    if dif:
        raise SystemExit(f'PAREI: o servidor não passou para as chaves novas ({r}). chaves.json não foi mexido.')
    gravar(arq, novas)
    registro_regional(velhas, novas)
    print(f'CHAVES TROCADAS em {len(novas) - 1} grupos. Daqui a 1 hora: python3 -I tools/trocar_chaves.py limpar {arq}')


def limpar(arq):
    chaves = json.load(open(arq, encoding='utf8'))
    dif = servidor_igual(chaves)
    if dif:
        raise SystemExit('PAREI: o servidor do login e o chaves.json estão diferentes em: ' + ', '.join(dif))
    subprocess.run(['bash', 'tools/dados.sh', 'baixar'], cwd=RAIZ, check=True)
    base = sh('git', 'rev-parse', 'FETCH_HEAD')
    vivos = {d: {e['f'] for e in escs.values()} for d, escs in chaves.items()}
    saiu = 0
    for p in glob.glob(os.path.join(RAIZ, 'data', '**', '*.bin'), recursive=True):
        d, nome = os.path.basename(os.path.dirname(p)), os.path.basename(p)[:-4]
        if d in vivos and nome.replace('-vendas', '') not in vivos[d] and not (d == 'metas' and nome == 'resumo'):
            os.remove(p)
            saiu += 1
    for d, fs in vivos.items():
        falta = [] if d == 'metas_resumo' else [f for f in fs if not os.path.exists(os.path.join(RAIZ, 'data', d, f + '.bin'))]
        if falta:
            raise SystemExit(f'PAREI: {d} ficaria sem {len(falta)} arquivos. Nada foi publicado.')
    if not saiu:
        print('Nada para limpar.')
        return
    publicar(base)
    print(f'{saiu} arquivos com chave antiga saíram do site.')


def desfazer(arq):
    pasta = os.path.dirname(os.path.abspath(arq))
    antes = max(glob.glob(os.path.join(pasta, 'chaves_antes_' + '?' * 32 + '.json')), key=os.path.getmtime)
    lote, velhas = os.path.basename(antes)[13:-5], json.load(open(antes, encoding='utf8'))
    print(avisar(segredo(velhas), op='desfazer', lote=lote, hub=velhas['hub']['clientes']['f']))
    if servidor_igual(velhas):
        raise SystemExit('PAREI: o servidor não voltou às chaves de antes. chaves.json não foi mexido.')
    registro_regional(json.load(open(arq, encoding='utf8')), velhas)
    gravar(arq, velhas)
    print('Chaves de antes de volta.')


if __name__ == '__main__':
    a = sys.argv[1:]
    tirar = [a[i + 1] for i, x in enumerate(a[:-1]) if x == '--tirar']
    if len(a) < 2 or a[0] not in ('trocar', 'limpar', 'desfazer') or not os.path.isfile(a[1]):
        raise SystemExit(__doc__)
    {'trocar': lambda: trocar(a[1], tirar, '--sem-publicar' in a), 'limpar': lambda: limpar(a[1]), 'desfazer': lambda: desfazer(a[1])}[a[0]]()
