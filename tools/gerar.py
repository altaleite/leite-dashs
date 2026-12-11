"""Gera todos os pacotes criptografados da plataforma Dashs Leite.

Uso: python3 gerar.py <pasta_htmls> <pasta_site> <chaves.json> [--so-conferir]

Para cada dash sai uma versão "todos" (gestores e técnicos) e, em CRIA, Integra e
Cashback, uma versão por distrital, só com os clientes dele (tools/recortar.py).
Cada versão: site/data/<dash>/<id>.bin = IV(12) + AES-256-GCM(gzip(html)), AAD = nome do dash.
chaves.json guarda {dash: {escopo: {"k": chave, "f": id_arquivo}}} e NUNCA vai ao GitHub.
Chaves e ids se mantêm entre meses; só versões novas ganham chave nova.
Ao final imprime o trecho DASH_KEYS para o Apps Script e confere vazamento de nomes.
"""
import os, sys, json, glob, gzip, base64, datetime, secrets, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import recortar as R
import recortar_vendas as RV
from registro_regional import conferir_painel, protege_painel, registro

# dash: (arquivo, recortes)  — regras do Fael (30/11/2026):
#   Gerente vê tudo; técnico e distrital não veem o Painel;
#   CRIA e Integra: técnico e distrital só os próprios clientes;
#   Cashback: técnico vê todos, distrital só os próprios.
# Carteiras por regional (ex.: gerente regional). Na planilha: perfil Regional e
# carteira = nome da regional exatamente como abaixo. Sai em CRIA, Integra e Cashback.
# Lista em tools/regionais.txt (uma por linha). Para incluir uma nova: tools/gerar_regional.py.
REGIONAIS = [l.strip() for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'regionais.txt'), encoding='utf8') if l.strip()]

DASHS = {
    'margem':   ('Leite_Alta_Margem_*.html', ()),
    'painel':   ('Leite_Alta_Painel_*.html', ()),
    'cria':     ('Leite_Alta_CRIA_*.html', ('distrital', 'tecnico')),
    'integra':  ('Leite_Alta_Integra_*.html', ('distrital', 'tecnico')),
    'cashback': ('Leite_Alta_Cashback_*.html', ('distrital',)),
    # Ações comerciais (regra confirmada pelo Fael em 30/11/2026):
    #   Colostro e AltaLYTE: gestor tudo; distrital e regional só os clientes deles; técnico não vê.
    #   Neonatos e Market Share (mercado por estado, sem nome de cliente): completo.
    #   Quem vê cada um é decidido no Apps Script (escopo_ em Codigo.gs). Desde 02/12/2026:
    #   Neonatos e Market Share só gestor e distrital. Todos esses abrem só de leitura
    #   (somente-leitura.js no portal).
    'colostro': ('Leite_Alta_Colostro_*.html', ('distrital_vendas',)),
    'altalyte': ('Leite_Alta_AltaLYTE_*.html', ('distrital_vendas',)),
    'neonatos': ('Leite_Alta_Neonatos_*.html', ('completo_para_todos',)),
    'share':    ('Leite_Alta_MarketShare_*.html', ('completo_para_todos',)),
    # Inteligência de Mercado: só a versão completa ('todos'). Quem recebe a chave (Fael, 06/12/2026):
    # Gestor, Gestor de pasta e Coordenador(a) (escopo_ em Codigo.gs). Os achados ASBIA saíram do Share e vieram para cá.
    'intel':    ('Leite_Alta_Inteligencia_*.html', ()),
}


def lista_gs(nome):
    """Lê TECNICOS / DISTRITAIS do tools/Codigo.gs (os mesmos nomes da coluna carteira)."""
    t = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'Codigo.gs'), encoding='utf8').read()
    m = re.search(r'var ' + nome + r'\s*=\s*\[(.*?)\];', t, re.S)
    return [a or b for a, b in re.findall(r"'([^']*)'|\"([^\"]*)\"", m.group(1))]


def cifrar(did, html, ent, site):
    key = base64.b64decode(ent['k'])
    iv = os.urandom(12)
    ct = AESGCM(key).encrypt(iv, gzip.compress(html.encode('utf8'), 9), did.encode())
    d = os.path.join(site, 'data', did)
    os.makedirs(d, exist_ok=True)
    open(os.path.join(d, ent['f'] + '.bin'), 'wb').write(iv + ct)
    return len(iv) + len(ct)


def entrada(chaves, did, escopo):
    e = chaves.setdefault(did, {}).get(escopo)
    if not e:
        e = {'k': base64.b64encode(AESGCM.generate_key(256)).decode(), 'f': secrets.token_hex(8)}
        chaves[did][escopo] = e
    return e


def main(src, site, keyfile):
    chaves = json.load(open(keyfile)) if os.path.exists(keyfile) else {}
    manifest = {'gerado_em': datetime.datetime.now().isoformat(timespec='minutes'), 'dashs': {}}
    usados = set()
    feitos = []
    fontes = {did: sorted(glob.glob(os.path.join(src, pat))) for did, (pat, _) in DASHS.items()}
    if fontes['margem']:
        from margem import montar
        aprova = os.path.join(src, 'margem_aprovacao.json')
        if not os.path.isfile(aprova):
            raise ValueError('Falta a homologação financeira da Margem neste lote.')
        with open(aprova, encoding='utf8') as autorizacao, open(fontes['margem'][-1], encoding='utf8') as origem:
            margem = origem.read()
            montar.verificar(margem, json.load(autorizacao))
    publicados = registro()
    bloqueados = {}
    for did in DASHS:
        if fontes[did]:
            ids = protege_painel(publicados, did)
            bloqueados[did] = conferir_painel(site, did, chaves.get(did, {}), ids)
            usados.update(ids.values())
    for did, (_, recorta) in DASHS.items():
        fs = fontes[did]
        if not fs:
            print(did, 'sem arquivo novo: mantém a versão publicada', flush=True)
            continue
        f = fs[-1]
        feitos.append(did)
        t = margem if did == 'margem' else open(f, encoding='utf8').read()
        info = {'arquivo': 'Margem de Produtos Leite' if did == 'margem' else os.path.basename(f), 'versoes': {}}
        e = entrada(chaves, did, 'todos'); usados.add(e['f'])
        info['versoes']['todos'] = cifrar(did, t, e, site)
        if 'completo_para_todos' in recorta:
            # mesma chave e arquivo para qualquer carteira (o Apps Script entrega
            # por escopo; assim não precisa mudar o código de lá)
            for nome in lista_gs('DISTRITAIS'):
                chaves[did][nome] = e
            for nome in lista_gs('TECNICOS'):
                chaves[did]['T:' + nome] = e
            manifest['dashs'][did] = info
            continue
        if 'distrital_vendas' in recorta:
            alvos_v = [('distrital', n) for n in lista_gs('DISTRITAIS')] + [('regional', n) for n in REGIONAIS]
            for modo, nome in alvos_v:
                if modo == 'regional' and nome in bloqueados[did]:
                    continue
                h, rel = RV.recortar(t, nome, lista_gs('DISTRITAIS') + lista_gs('TECNICOS'), modo)
                if rel['vazamentos']:
                    raise SystemExit(f'{did} {nome}: nomes de fora no arquivo: {rel["vazamentos"][:5]}')
                e = entrada(chaves, did, nome); usados.add(e['f'])
                info['versoes'][nome] = cifrar(did, h, e, site)
                print(did, nome, rel['linhas'], flush=True)
            manifest['dashs'][did] = info
            continue
        alvos = []
        G = R._find_literal(t, 'GEO')[2] if recorta else None
        if 'distrital' in recorta:
            alvos += [('distrital', d) for d in sorted(set(R.canon_dist(x) for x in G['D']))]
        if 'tecnico' in recorta:
            alvos += [('tecnico', k) for k in sorted(R.TECNICOS)]
        if 'distrital' in recorta:
            alvos += [('regional', r) for r in REGIONAIS]
        for modo, nome in alvos:
            if modo == 'regional' and nome in bloqueados[did]:
                continue
            escopo = 'T:' + nome if modo == 'tecnico' else nome
            if not R.clientes_permitidos(t, nome, modo):
                continue
            h, rel = R.recortar(t, nome, modo)
            e = entrada(chaves, did, escopo); usados.add(e['f'])
            info['versoes'][escopo] = cifrar(did, h, e, site)
            print(did, escopo, rel['BASE_CLIENTS'], rel['SALES'].split(' (')[0], flush=True)
        manifest['dashs'][did] = info
    # Lista de clientes da Alta para a busca do Novo cliente no Alta CRIA Hub
    # (gerada por tools/base_clientes_hub.py). Mesma chave e mesmo arquivo todo mês:
    # o Apps Script do Hub guarda a chave e o endereço uma vez só.
    csv_hub = os.path.join(src, 'base_clientes_alta.csv')
    if os.path.exists(csv_hub):
        e = entrada(chaves, 'hub', 'clientes')
        n = cifrar('hub', open(csv_hub, encoding='utf8').read(), e, site)
        print('hub clientes', n, 'bytes ->', f"data/hub/{e['f']}.bin", flush=True)
    else:
        print('hub: sem base_clientes_alta.csv na pasta: mantém a lista publicada', flush=True)
    # remove .bin antigos que não pertencem a nenhuma versão atual (só dos dashs refeitos)
    for did in feitos:
        for p in glob.glob(os.path.join(site, 'data', did, '*.bin')):
            if os.path.splitext(os.path.basename(p))[0] not in usados:
                os.remove(p)
    json.dump(chaves, open(keyfile, 'w'), indent=1, ensure_ascii=False)
    vp = os.path.join(site, 'data', 'versao.json')
    antigo = json.load(open(vp)).get('dashs', {}) if os.path.exists(vp) else {}
    antigo.update({d: {'arquivo': v['arquivo'], 'versoes': len(v['versoes'])} for d, v in manifest['dashs'].items()})
    manifest_pub = {'gerado_em': manifest['gerado_em'], 'dashs': antigo}
    json.dump(manifest_pub, open(os.path.join(site, 'data', 'versao.json'), 'w'), ensure_ascii=False, indent=1)
    print('DASH_KEYS:', len(json.dumps(chaves, ensure_ascii=False)), 'caracteres')


if __name__ == '__main__':
    main(*sys.argv[1:4])
