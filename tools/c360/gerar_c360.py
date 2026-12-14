"""Ficha 360° do cliente: gera os resumos por cliente a partir das versões PUBLICADAS dos dashs.

Uso: python3 -I tools/c360/gerar_c360.py <chaves.json> <pasta_site>
     (rodar depois do tools/gerar.py, na atualização mensal)

Para cada dash (CRIA, Integra, Cashback, Colostro, AltaLYTE) e cada versão dele (todos, cada
distrital, cada técnico, cada regional), decifra data/<dash>/<id>.bin, tira o resumo por cliente
(tools/c360/extrair.js, com a classificação de produto do próprio dash) e cifra com a MESMA chave
da versão em data/c360/<dash>/<id>.bin (AAD 'c360/<dash>').

Por isso a ficha não muda nada no login: quem recebe a chave de uma versão de um dash recebe o
resumo daquela versão e só dela. Carteira e perfis (técnico sem Colostro, distrital só a carteira…)
valem sozinhos, exatamente como nos dashs.
"""
import os, sys, json, glob, gzip, base64, subprocess, tempfile
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))
from registro_regional import conferir_painel, protege_painel, registro

DASHS = ['cria', 'integra', 'cashback', 'colostro', 'altalyte']   # cria antes do integra


def decifrar(site, did, e):
    b = open(os.path.join(site, 'data', did, e['f'] + '.bin'), 'rb').read()
    return gzip.decompress(AESGCM(base64.b64decode(e['k'])).decrypt(b[:12], b[12:], did.encode()))


def cifrar(site, did, e, dados):
    aad = 'c360/' + did
    iv = os.urandom(12)
    ct = AESGCM(base64.b64decode(e['k'])).encrypt(iv, gzip.compress(dados, 9), aad.encode())
    d = os.path.join(site, 'data', 'c360', did)
    os.makedirs(d, exist_ok=True)
    open(os.path.join(d, e['f'] + '.bin'), 'wb').write(iv + ct)
    return len(ct) + 12


def main(keyfile, site):
    chaves = json.load(open(keyfile))
    with tempfile.TemporaryDirectory(prefix='c360_') as tmp:
        gerar_fichas(chaves, site, tmp)


def gerar_fichas(chaves, site, tmp):
    publicados = registro()
    ids = {did: protege_painel(publicados, did) for did in DASHS}
    bloqueados = {
        did: conferir_painel(site, did, chaves.get(did, {}), ids[did])
        for did in DASHS
    }
    extratos_cria = {}
    resumo = {}
    for did in DASHS:
        feitos, usados = {}, set(ids[did].values())
        for escopo, e in sorted(chaves.get(did, {}).items()):
            if escopo in bloqueados[did]:
                continue
            if not os.path.exists(os.path.join(site, 'data', did, e['f'] + '.bin')):
                continue
            if e['f'] in feitos:          # mesma versão entregue com outro nome de escopo
                if did == 'cria': extratos_cria[escopo] = feitos[e['f']]
                continue
            html = os.path.join(tmp, f'{did}_{e["f"]}.html')
            open(html, 'wb').write(decifrar(site, did, e))
            saida = os.path.join(tmp, f'{did}_{e["f"]}.json')
            cmd = ['node', os.path.join(AQUI, 'extrair.js'), did, html, saida]
            if did == 'integra' and escopo in extratos_cria:
                cmd.append(extratos_cria[escopo])
            r = subprocess.run(cmd, capture_output=True, text=True)
            os.remove(html)
            if r.returncode:
                raise SystemExit(f'{did} {escopo}: {r.stderr[-800:]}')
            if did == 'cria': extratos_cria[escopo] = saida
            n = cifrar(site, did, e, open(saida, 'rb').read())
            feitos[e['f']] = saida; usados.add(e['f'])
            print(did, escopo, r.stdout.strip(), f'-> {n/1e6:.2f} MB cifrado', flush=True)
        for p in glob.glob(os.path.join(site, 'data', 'c360', did, '*.bin')):
            if os.path.splitext(os.path.basename(p))[0] not in usados:
                os.remove(p)
        resumo[did] = sum(os.path.exists(os.path.join(site, 'data', 'c360', did, f + '.bin')) for f in usados)
    print('versões por dash:', resumo)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
