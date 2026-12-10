"""Gera a versão de uma ou mais REGIONAIS (CRIA, Integra, Cashback, Colostro e AltaLYTE) sem precisar
dos HTMLs de origem: parte da versão "todos" já publicada.

Uso: python3 tools/gerar_regional.py <chaves.json> "RS IJUI" ["SC CONCORDIA" ...]

- Corta cada dash só com os clientes da regional (recortar.py, modo 'regional').
- Confere se sobrou nome de cliente de fora; se sobrar, para sem publicar.
- Grava data/<dash>/<id>.bin, acrescenta a regional em tools/regionais.txt
  (a atualização mensal passa a gerá-la sozinha) e a chave no chaves.json.
- Escreve, ao lado do chaves.json, o arquivo adicionar_chaves_regionais.gs:
  colar no Apps Script do login e executar adicionarChavesRegionais.
"""
import os, sys, json, re, gzip, base64
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import recortar as R
import gerar as Gn
import recortar_vendas as RV
from registro_regional import chave_confere, registro, salvar_registro

AQUI = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(AQUI)
DASHS = ('cria', 'integra', 'cashback', 'colostro', 'altalyte')
VENDAS = ('colostro', 'altalyte')   # dashs de vendas: recortar_vendas.py, modo 'regional'


def todos(ch, d):
    e = ch[d]['todos']
    b = open(os.path.join(SITE, 'data', d, e['f'] + '.bin'), 'rb').read()
    return gzip.decompress(AESGCM(base64.b64decode(e['k'])).decrypt(b[:12], b[12:], d.encode())).decode()


def vazamentos(t, h, ok):
    proib = R.nomes_proibidos(t, ok)
    achados = {R.norm(m.group(0).strip()) for m in re.finditer(r'[^"\'<>|,\[\]{}:;=()\n]{14,95}', h)}
    return sorted(n for n in achados & proib if 'GENEX' not in n)


def main(keyfile, nomes):
    ch = json.load(open(keyfile))
    # nomes válidos de regional: os do GEO do CRIA (mesma grafia nos outros dashs)
    regionais_validas = {R.norm(x): x for x in R._find_literal(todos(ch, 'cria'), 'GEO')[2]['R']}
    nomes_canonicos = []
    publicadas = registro()
    for nome in nomes:
        canonico = regionais_validas.get(R.norm(nome))
        if canonico is None:
            raise SystemExit(f'Regional não encontrada na base: {nome}')
        nomes_canonicos.append(canonico)
        for d, id_arquivo in publicadas.get(canonico, {}).items():
            anterior = Path(SITE, 'data', d, id_arquivo + '.bin')
            if not chave_confere(d, anterior, ch.get(d, {}).get(canonico), id_arquivo):
                raise SystemExit(f'{d} {canonico}: sincronize a chave privada da regional publicada antes de regerar.')
    for d in DASHS:
        for nome in nomes_canonicos:
            entrada = Gn.entrada(ch, d, nome)
            for escopo, outra in ch[d].items():
                if escopo != nome and (entrada['f'] == outra['f'] or entrada['k'] == outra['k']):
                    raise SystemExit(f'{d} {nome}: o arquivo e a chave precisam ser exclusivos da regional.')
    novos = {}
    for d in DASHS:
        t = todos(ch, d)
        for nome in nomes_canonicos:
            if d in VENDAS:
                h, rel = RV.recortar(t, nome, Gn.lista_gs('DISTRITAIS') + Gn.lista_gs('TECNICOS'), 'regional')
                if rel['vazamentos']:
                    raise SystemExit(f'{d} {nome}: nomes de fora no arquivo: {rel["vazamentos"][:5]}')
                info = rel['linhas']
            else:
                h, rel = R.recortar(t, nome, 'regional')
                vaz = vazamentos(t, h, R.clientes_permitidos(t, nome, 'regional'))
                if vaz:
                    raise SystemExit(f'{d} {nome}: nomes de fora no arquivo: {vaz[:5]}')
                info = str(rel['clientes_permitidos']) + ' clientes'
            e = Gn.entrada(ch, d, nome)
            Gn.cifrar(d, h, e, SITE)
            novos.setdefault(nome, {})[d] = e
            print(d, nome, info, flush=True)
    # regionais.txt
    p = os.path.join(AQUI, 'regionais.txt')
    atuais = [l.strip() for l in open(p, encoding='utf8') if l.strip()] if os.path.exists(p) else []
    for n in novos:
        if n not in atuais:
            atuais.append(n)
    open(p, 'w', encoding='utf8').write('\n'.join(atuais) + '\n')
    # chaves.json (relê antes de gravar: outras conversas usam o arquivo)
    ch2 = json.load(open(keyfile))
    for n, por_dash in novos.items():
        for d, e in por_dash.items():
            ch2.setdefault(d, {})[n] = e
    json.dump(ch2, open(keyfile, 'w'), indent=1, ensure_ascii=False)
    for nome in novos:
        salvar_registro(AQUI, publicadas, nome, ch2)
        publicadas = registro()
    # trecho para o Apps Script
    linhas = []
    for n, por_dash in novos.items():
        for d, e in por_dash.items():
            linhas.append('  add(%s, %s, %s);' % (json.dumps(d), json.dumps(n, ensure_ascii=False), json.dumps(e)))
    gs = ("/**\n * Chaves das regionais: %s\n"
          " * Cole num arquivo do Apps Script do login dos Dashs, salve e execute adicionarChavesRegionais.\n"
          " * Pode rodar de novo sem problema. Não precisa de implantação nova.\n */\n"
          "function adicionarChavesRegionais() {\n"
          "  var p = PropertiesService.getScriptProperties();\n"
          "  function add(dash, nome, e) {\n"
          "    var k = 'DASH_KEYS_' + dash, v = JSON.parse(p.getProperty(k) || '{}');\n"
          "    v[nome] = e; p.setProperty(k, JSON.stringify(v));\n"
          "  }\n%s\n"
          "  if (typeof aplicarListasCarteira === 'function') aplicarListasCarteira();\n"
          "  Logger.log('Regionais liberadas: %s');\n}\n") % (', '.join(novos), '\n'.join(linhas), ', '.join(novos))
    out = os.path.join(os.path.dirname(os.path.abspath(keyfile)), 'adicionar_chaves_regionais.gs')
    open(out, 'w', encoding='utf8').write(gs)
    print('Apps Script:', out)


if __name__ == '__main__':
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2:])
