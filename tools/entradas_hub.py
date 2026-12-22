"""Gera a base da aba "Novos clientes" do Alta Integra no Hub (data/hub/<f>-vendas.bin).

Pedido do Fael (21/12/2026): o Hub do Integra tem as mesmas sugestões de entrada que estavam na aba
"Novos clientes" do dash Alta Integra, com os filtros de ano, produto e "só quem já comprou sêmen de leite".
Para os números baterem com o dash, a conta é feita pelo PRÓPRIO dash: o HTML do Integra recém-gerado
é aberto no Chrome headless com tools/hub/entradas_extrair.js, que usa anYears/anBase/anSemenLeiteSet/GEO
do dash e devolve, por cliente: nome, distrital, regional, cidade, perfil, tipo, sêmen leite e o faturamento
por ano e por produto (líquido de devoluções). O resultado é cifrado com a MESMA chave da lista de clientes
do Hub (chaves.json > hub > clientes, AAD 'hub'), em data/hub/<f>-vendas.bin. O Hub lê sozinho.

Também grava a data da última venda em data/versao.json (hub.ate): é o "Dados até" do topo dos Hubs.

Rodar na atualização mensal, depois do gerar.py e antes do tools/dados.sh publicar
(precisa do Leite_Alta_Integra_*.html novo na pasta):
  python3 -I tools/entradas_hub.py PASTA_DOS_HTMLS chaves.json .
"""
import base64
import csv
import glob
import gzip
import html
import json
import os
import re
import subprocess
import sys
import tempfile

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def main(src, chaves_path, site):
    integra = sorted(glob.glob(os.path.join(src, 'Leite_Alta_Integra_*.html')))[-1]
    js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hub', 'entradas_extrair.js'), encoding='utf8').read()
    h = open(integra, encoding='utf8').read()
    i = h.rfind('</body>')
    with tempfile.TemporaryDirectory() as tmp:
        p = os.path.join(tmp, 'i.html')
        open(p, 'w', encoding='utf8').write(h[:i] + '<script>' + js + '</script>' + h[i:])
        dom = subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', '--virtual-time-budget=30000',
                              '--dump-dom', 'file://' + p], capture_output=True, text=True, timeout=600).stdout
    m = re.search(r'<pre id="ENTRADAS_OUT">(.*?)</pre>', dom, re.S)
    t = html.unescape(m.group(1)) if m else 'ERRO sem saída'
    if t.startswith('ERRO'):
        sys.exit(t)
    r = json.loads(t)
    r['fonte'] = os.path.basename(integra)
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', r.get('ate') or ''):
        sys.exit('ERRO: não achei a data da última venda no dash Integra (state.salesRaw)')
    # A busca de clientes do Hub (base_clientes_alta.csv, cifrada pelo gerar.py) tem de ir até a mesma data: em
    # 22/12/2026 o topo do Hub dizia 18/12 e a busca parava em 30/11.
    lista = os.path.join(src, 'base_clientes_alta.csv')
    if not os.path.exists(lista):
        sys.exit('ERRO: falta base_clientes_alta.csv na pasta dos HTMLs (gerar com tools/base_clientes_hub.py)')
    with open(lista, encoding='utf8') as f:
        ult = max(x['ult'] for x in csv.DictReader(f))
    if ult < r['ate']:
        sys.exit(f"ERRO: a busca de clientes do Hub vai só até {ult} e o dash Integra até {r['ate']}: refazer com tools/base_clientes_hub.py (--ssrs) e rodar de novo")
    ent = json.load(open(chaves_path, encoding='utf8'))['hub']['clientes']
    iv = os.urandom(12)
    dados = gzip.compress(json.dumps(r, ensure_ascii=False, separators=(',', ':')).encode('utf8'), 9)
    ct = AESGCM(base64.b64decode(ent['k'])).encrypt(iv, dados, b'hub')
    d = os.path.join(site, 'data', 'hub')
    os.makedirs(d, exist_ok=True)
    out = os.path.join(d, ent['f'] + '-vendas.bin')
    open(out, 'wb').write(iv + ct)
    vp = os.path.join(d, '..', 'versao.json')
    v = json.load(open(vp, encoding='utf8'))
    v['hub'] = {'ate': r['ate'], 'arquivo': r['fonte']}
    json.dump(v, open(vp, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(f"{len(r['c'])} clientes, anos {r['anos']}, vendas até {r['ate']}, de {r['fonte']} -> {out} ({len(iv) + len(ct)} bytes)")


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
