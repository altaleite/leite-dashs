"""Gera, valida e publica os painéis e a Ficha 360° de uma regional."""

import argparse
import base64
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from unicodedata import normalize
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from uuid import uuid4

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from registro_regional import ARQUIVO_REGISTRO, registro

PAINEIS = ('cria', 'integra', 'cashback', 'colostro', 'altalyte')
PAGINAS = 'https://altaleite.github.io/leite-dashs/'
DEPENDENCIAS = (
    'Codigo.gs', 'regionais.txt', 'gerar.py', 'gerar_regional.py',
    'recortar.py', 'recortar_vendas.py', 'registro_regional.py', ARQUIVO_REGISTRO,
    'c360/gerar_c360.py', 'c360/extrair.js',
)


def fechado(caminho, dados):
    with os.fdopen(os.open(caminho, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as f:
        f.write(dados)


def normalizar(nome):
    return ''.join(c for c in normalize('NFD', nome.strip().upper()) if c.isascii())


def gerar_pacote(arquivos, chaves, regional, destino):
    with tempfile.TemporaryDirectory(prefix='regional-') as pasta:
        isolado = Path(pasta)
        for nome in DEPENDENCIAS:
            caminho = isolado / 'tools' / nome
            caminho.parent.mkdir(parents=True, exist_ok=True)
            caminho.write_bytes(arquivos('tools/' + nome))
        for painel in PAINEIS:
            entrada = chaves[painel]['todos']
            if not re.fullmatch(r'[0-9a-f]{16}', entrada['f']):
                raise ValueError(f'ID da base inválido em {painel}.')
            arquivo = Path('data') / painel / (entrada['f'] + '.bin')
            caminho = isolado / arquivo
            caminho.parent.mkdir(parents=True, exist_ok=True)
            caminho.write_bytes(arquivos(arquivo.as_posix()))
        registro_relativo = 'tools/' + ARQUIVO_REGISTRO
        registro_isolado = isolado / registro_relativo
        publicadas = registro(registro_isolado)
        for nome, ids in publicadas.items():
            if normalizar(nome) == normalizar(regional):
                for painel, identificador in ids.items():
                    relativo = f'data/{painel}/{identificador}.bin'
                    (isolado / relativo).write_bytes(arquivos(relativo))

        credenciais = isolado / 'chaves.json'
        fechado(credenciais, json.dumps({p: chaves[p] for p in PAINEIS}).encode())
        gerar = isolado / 'tools/gerar_regional.py'
        resultado = subprocess.run(
            [sys.executable, str(gerar), str(credenciais), regional],
            capture_output=True,
        )
        if resultado.returncode:
            raise RuntimeError('O gerador oficial recusou o recorte. Nenhum arquivo foi publicado.')
        efetivas = json.loads(credenciais.read_text())
        canonica = next(nome for nome in efetivas['cria'] if normalizar(nome) == normalizar(regional))
        recortes = {p: {canonica: efetivas[p][canonica]} for p in PAINEIS}
        registro_completo = registro_isolado.read_bytes()
        registro_atualizado = json.loads(registro_completo)
        registro_isolado.write_text(json.dumps({canonica: registro_atualizado[canonica]}), encoding='utf-8')
        cred_regionais = isolado / 'chaves-regionais.json'
        fechado(cred_regionais, json.dumps(recortes).encode())
        temporarios_ficha = isolado / 'ficha-temp'
        temporarios_ficha.mkdir()
        resultado = subprocess.run(
            [sys.executable, '-I', str(isolado / 'tools/c360/gerar_c360.py'),
             str(cred_regionais), str(isolado)],
            env={**os.environ, 'TMPDIR': str(temporarios_ficha)},
            capture_output=True,
        )
        if resultado.returncode:
            raise RuntimeError('A Ficha 360° não foi gerada para todos os painéis.')

        manifesto = {}
        for painel in PAINEIS:
            entrada = recortes[painel][canonica]
            for escopo in (painel, 'c360/' + painel):
                relativo = f'data/{escopo}/{entrada["f"]}.bin'
                pacote = (isolado / relativo).read_bytes()
                aes = AESGCM(base64.b64decode(entrada['k'], validate=True))
                texto = gzip.decompress(aes.decrypt(pacote[:12], pacote[12:], escopo.encode()))
                if escopo.startswith('c360/'):
                    ficha = json.loads(texto)
                    if ficha.get('dash') != painel or ficha.get('v') != 1:
                        raise ValueError(f'Ficha inválida em {painel}.')
                elif b'</html' not in texto.lower():
                    raise ValueError(f'HTML inválido em {painel}.')
                manifesto[relativo] = hashlib.sha256(pacote).hexdigest()
        lista = 'tools/regionais.txt'
        for relativo in [*manifesto, lista]:
            alvo = destino / relativo
            alvo.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(isolado / relativo, alvo)
        (destino / registro_relativo).write_bytes(registro_completo)
        return canonica, manifesto, recortes


def git(repo, *argumentos, env=None, entrada=None):
    return subprocess.run(
        ['git', '-C', str(repo), *argumentos], input=entrada, stdout=subprocess.PIPE,
        env=env, check=True,
    ).stdout


def publicar(repo, base, destino, caminhos):
    with tempfile.TemporaryDirectory(prefix='regional-index-') as pasta:
        ambiente = {**os.environ, 'GIT_INDEX_FILE': str(Path(pasta) / 'index')}
        git(repo, 'read-tree', base, env=ambiente)
        for relativo in caminhos:
            objeto = git(repo, 'hash-object', '-w', '--stdin',
                         entrada=(destino / relativo).read_bytes()).decode().strip()
            git(repo, 'update-index', '--add', '--cacheinfo', f'100644,{objeto},{relativo}',
                env=ambiente)
        arvore = git(repo, 'write-tree', env=ambiente).decode().strip()
        commit = git(repo, 'commit-tree', arvore, '-p', base,
                     '-m', 'Publica os pacotes de uma regional').decode().strip()
    git(repo, 'push', 'origin', f'{commit}:refs/heads/main')
    return commit


def aguardar_paginas(manifesto, segundos=600):
    pendentes = dict(manifesto)
    limite = time.monotonic() + segundos
    while pendentes and time.monotonic() < limite:
        for caminho, esperado in list(pendentes.items()):
            try:
                with urlopen(PAGINAS + caminho + '?sha256=' + esperado, timeout=15) as resposta:
                    obtido = hashlib.sha256(resposta.read()).hexdigest()
                if obtido == esperado:
                    del pendentes[caminho]
            except (HTTPError, URLError, TimeoutError):
                continue
        if pendentes:
            time.sleep(8)
    if pendentes:
        raise RuntimeError('O GitHub Pages ainda não entregou todos os arquivos esperados.')


def executar_apps_script(implantacao, token, funcao, *parametros):
    if not re.fullmatch(r'[A-Za-z0-9_-]+', implantacao):
        raise ValueError('ID inválido da implantação da API executável.')
    req = Request(
        f'https://script.googleapis.com/v1/scripts/{implantacao}:run',
        data=json.dumps({'function': funcao, 'parameters': parametros}).encode(),
        headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urlopen(req, timeout=420) as resposta:
            resultado = json.load(resposta)
    except HTTPError as erro:
        raise RuntimeError(f'Apps Script recusou {funcao} (HTTP {erro.code}).') from None
    if 'error' in resultado or not resultado.get('done'):
        raise RuntimeError(f'Apps Script não concluiu {funcao}. Consulte o registro do projeto.')
    return resultado['response']['result']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('regional')
    parser.add_argument('--repo', type=Path, default=Path.cwd())
    parser.add_argument('--destino', type=Path, required=True, help='Pasta nova fora do checkout.')
    origem = parser.add_mutually_exclusive_group(required=True)
    origem.add_argument('--chaves', type=Path, help='Registro local privado, para gerar sem publicar.')
    origem.add_argument('--script-deployment', help='Implantação da API executável reservada ao proprietário.')
    parser.add_argument('--lote', default=None, help='ID de um lote existente para uma retomada.')
    args = parser.parse_args()
    repo = args.repo.resolve()
    destino = args.destino.resolve()
    regional = args.regional.strip()
    if destino.is_relative_to(repo):
        parser.error('O destino precisa ficar fora do checkout.')
    lote = args.lote or uuid4().hex
    if not re.fullmatch(r'[a-f0-9]{32}', lote):
        parser.error('O lote precisa ter 32 caracteres hexadecimais.')
    if args.chaves:
        chaves = json.loads(args.chaves.read_text())
        arquivos = lambda caminho: (repo / caminho).read_bytes()
    else:
        token = sys.stdin.readline().strip()
        if not token:
            parser.error('Entregue pela entrada padrão um token OAuth do proprietário.')
        git(repo, 'fetch', 'origin', 'main')
        base = git(repo, 'rev-parse', 'FETCH_HEAD').decode().strip()
        arquivos = lambda caminho: git(repo, 'show', f'{base}:{caminho}')
        print(f'Lote: {lote}', flush=True)
        chaves = executar_apps_script(args.script_deployment, token, 'prepararRegionalAPI', regional, lote)
    destino.mkdir(mode=0o700)
    canonica, manifesto, recortes = gerar_pacote(arquivos, chaves, regional, destino)
    fechado(destino / 'manifesto.json', json.dumps(manifesto, indent=2).encode())
    if args.chaves:
        fechado(destino / 'chaves-regionais.json', json.dumps(recortes, indent=2).encode())
    else:
        commit = publicar(repo, base, destino, [*manifesto, 'tools/regionais.txt', 'tools/' + ARQUIVO_REGISTRO])
        print(f'Commit: {commit}', flush=True)
        aguardar_paginas(manifesto)
        resultado = executar_apps_script(
            args.script_deployment, token, 'ativarRegionalAPI', canonica, lote, manifesto,
        )
        print(f'Acessos regionais ativos: {resultado["acessosAtivos"]}')
    print(f'{canonica}: 5 painéis e 5 arquivos da Ficha 360° verificados.')


if __name__ == '__main__':
    main()
