"""Protege os IDs de arquivos associados a chaves regionais em produção."""

import base64
import json
import re
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


ARQUIVO_REGISTRO = 'regionais_publicadas.json'


def registro(caminho=None):
    caminho = Path(caminho) if caminho is not None else Path(__file__).with_name(ARQUIVO_REGISTRO)
    publicados = json.loads(caminho.read_text(encoding='utf-8')) if caminho.exists() else {}
    validar_ids(publicados)
    return publicados


def validar_ids(publicados):
    vistos = set()
    for nome, paineis in publicados.items():
        for painel, identificador in paineis.items():
            if not re.fullmatch(r'[0-9a-f]{16}', identificador) or (painel, identificador) in vistos:
                raise ValueError(f'{painel} {nome}: ID inválido ou repetido no registro regional.')
            vistos.add((painel, identificador))


def protege_painel(publicadas, painel):
    return {nome: ids[painel] for nome, ids in publicadas.items() if painel in ids}


def chave_confere(painel, arquivo, entrada, identificador):
    if not entrada or entrada.get('f') != identificador:
        return False
    try:
        chave = base64.b64decode(entrada['k'], validate=True)
        if len(chave) != 32:
            return False
        if arquivo.exists():
            dados = arquivo.read_bytes()
            AESGCM(chave).decrypt(dados[:12], dados[12:], painel.encode('ascii'))
    except (KeyError, ValueError, InvalidTag):
        return False
    return True


def conferir_painel(site, painel, chaves, publicados):
    """Retorna os escopos com chave divergente e preserva a versão publicada."""
    bloqueados = set()
    ids = set(publicados.values())
    for nome, identificador in publicados.items():
        arquivo = Path(site) / 'data' / painel / f'{identificador}.bin'
        if not chave_confere(painel, arquivo, chaves.get(nome), identificador):
            if not arquivo.is_file():
                raise SystemExit(f'{painel} {nome}: faltam a chave correta e o arquivo publicado para preservar.')
            bloqueados.add(nome)
            print(f'{painel} {nome}: chave local divergente ou ausente. Versão publicada preservada.', flush=True)
    for escopo, entrada in chaves.items():
        if entrada.get('f') in ids and publicados.get(escopo) != entrada['f'] and escopo not in bloqueados:
            raise SystemExit(f'{painel} {escopo}: ID de arquivo já associado a uma regional publicada.')
    return bloqueados


def salvar_registro(pasta_tools, publicadas, regional, recortes):
    ids = {painel: entradas[regional]['f'] for painel, entradas in recortes.items()}
    if any(ids.get(painel) != valor for painel, valor in publicadas.get(regional, {}).items()):
        raise ValueError(f'{regional}: ID diferente do registrado em produção.')
    publicado = {**publicadas, regional: ids}
    validar_ids(publicado)
    (Path(pasta_tools) / ARQUIVO_REGISTRO).write_text(
        json.dumps(publicado, indent=2, ensure_ascii=False) + '\n', encoding='utf-8',
    )
