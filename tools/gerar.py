"""Gera todos os pacotes criptografados da plataforma Dashs Leite.

Uso: python3 gerar.py <pasta_htmls> <pasta_site> <chaves.json> [--rotacionar]

--rotacionar (troca de chaves, prioridade 4 da auditoria de 16/12/2026): todo dash que tem HTML novo na pasta ganha
chave e nome de arquivo novos em TODAS as versões. Os .bin antigos ficam no site até a próxima atualização, então
ninguém fica sem abrir enquanto o Apps Script do login ainda tem as chaves velhas. Sai, ao lado do chaves.json,
chaves_rotacao_<data>.gs com a função gravarChavesNovas(): colar no Apps Script do login e rodar logo depois de publicar.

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
    # Metas 2027 por carteira (Fael, 09/12/2026; tools/metas/gerar_metas.py): Gestor, Gestor de pasta e
    # Coordenador(a) veem tudo com o ranking; técnico e distrital só a própria carteira e a própria
    # posição no ranking, sem nomes nem números dos outros.
    'metas':    ('Leite_Alta_Metas_*.html', ('metas',)),
    # Margem de Produtos Leite V10 (Fael, 21/12/2026): só a versão completa. Quem recebe a chave: Gestor, Gestor de pasta e
    # Coordenador(a) com MARGEM_ATIVA=SIM (escopo_ em Codigo.gs + tools/margem/Margem.gs). O HTML tem custo,
    # margem e clientes: nunca vai ao GitHub sem cifrar.
    'margem':   ('Leite_Alta_Margem_*.html', ()),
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
    # hora de Brasília com fuso (o portal mostra 'Publicado em' na hora local de quem abre)
    manifest = {'gerado_em': datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).isoformat(timespec='minutes'), 'dashs': {}}
    usados = set()
    feitos = []
    fontes = {did: sorted(glob.glob(os.path.join(src, pat))) for did, (pat, _) in DASHS.items()}
    publicados = registro()
    bloqueados = {}
    for did in DASHS:
        if fontes[did]:
            ids = protege_painel(publicados, did)
            bloqueados[did] = conferir_painel(site, did, chaves.get(did, {}), ids)
            usados.update(ids.values())
    antigas = {}
    if ROTACIONAR:
        for did in DASHS:
            if fontes[did] and chaves.get(did):
                antigas[did] = chaves[did]
                # regionais preservadas (sem HTML nesta rodada pelo registro_regional) continuam com a chave de hoje
                chaves[did] = {}
                usados.update(e['f'] for e in antigas[did].values())   # .bin velhos ficam até a próxima atualização
    for did, (_, recorta) in DASHS.items():
        fs = fontes[did]
        if not fs:
            print(did, 'sem arquivo novo: mantém a versão publicada', flush=True)
            continue
        f = fs[-1]
        feitos.append(did)
        t = open(f, encoding='utf8').read()
        info = {'arquivo': os.path.basename(f), 'versoes': {}}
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
        if 'metas' in recorta:
            sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'metas'))
            import gerar_metas as GM
            for tipo, nome in [('Técnico', n) for n in lista_gs('TECNICOS')] + [('Distrital', n) for n in lista_gs('DISTRITAIS')]:
                r = GM.recortar(t, tipo, nome)
                if not r:
                    continue
                h, vaz = r
                if vaz:
                    raise SystemExit(f'metas {nome}: nomes de fora no arquivo: {vaz[:5]}')
                escopo = 'T:' + nome if tipo == 'Técnico' else nome
                e = entrada(chaves, did, escopo); usados.add(e['f'])
                info['versoes'][escopo] = cifrar(did, h, e, site)
                print(did, escopo, flush=True)
            # resumo semanal por e-mail (tools/ResumoSemanal.gs): data/metas/resumo.bin, chave em chaves['metas_resumo']
            import resumo_semanal as RS
            D = json.loads(GM.DATA_RE.search(t).group(2))
            er = chaves.setdefault('metas_resumo', {}).setdefault('todos', {'k': base64.b64encode(os.urandom(32)).decode(), 'f': 'resumo'})
            open(os.path.join(site, 'data', did, 'resumo.bin'), 'wb').write(RS.cifrar(RS.montar(D), base64.b64decode(er['k'])))
            usados.add('resumo')
            print(did, 'resumo semanal', flush=True)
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
            alvos += [('distrital', d) for d in sorted(set(R.canon_dist(x) for x in G['D']) | {d for d in lista_gs('DISTRITAIS') if d in chaves.get(did, {})})]
        if 'tecnico' in recorta:
            alvos += [('tecnico', k) for k in sorted(R.TECNICOS)]
        if 'distrital' in recorta:
            alvos += [('regional', r) for r in REGIONAIS]
        for modo, nome in alvos:
            if modo == 'regional' and nome in bloqueados[did]:
                continue
            escopo = 'T:' + nome if modo == 'tecnico' else nome
            # carteira que ficou vazia (ex.: saiu o que era de antes de 2025) abre zerada para quem já tinha acesso
            if not R.clientes_permitidos(t, nome, modo) and escopo not in chaves.get(did, {}):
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
    if ROTACIONAR:
        # versões que esta rodada não refez (ex.: regional preservada) seguem com a chave antiga
        for did, velhas in antigas.items():
            for esc, e in velhas.items():
                if esc not in chaves[did] and os.path.exists(os.path.join(site, 'data', did, e['f'] + '.bin')) and e['f'] not in {x['f'] for x in chaves[did].values()}:
                    chaves[did][esc] = e
        gs = os.path.join(os.path.dirname(os.path.abspath(keyfile)), 'chaves_rotacao_' + datetime.datetime.now().strftime('%Y%m%d_%H%M') + '.gs')
        novas = {did: chaves[did] for did in antigas}
        open(gs, 'w', encoding='utf8').write(
            '// Troca de chaves dos dashs (' + ', '.join(novas) + '). NÃO publicar este arquivo.\n'
            '// Colar no Apps Script do login (arquivo novo), rodar gravarChavesNovas UMA vez logo depois de publicar, e apagar o arquivo.\n'
            'function gravarChavesNovas() {\n  var novas = ' + json.dumps(novas, ensure_ascii=False) + ';\n'
            '  var props = PropertiesService.getScriptProperties();\n'
            '  Object.keys(novas).forEach(function (d) {\n'
            "    var atual = JSON.parse(props.getProperty('DASH_KEYS_' + d) || '{}');\n"
            '    Object.keys(novas[d]).forEach(function (e) { atual[e] = novas[d][e]; });\n'
            "    props.setProperty('DASH_KEYS_' + d, JSON.stringify(atual));\n"
            '  });\n'
            "  Logger.log('chaves novas gravadas: ' + Object.keys(novas).join(', '));\n}\n")
        print('ROTAÇÃO: chaves novas em', len(novas), 'dashs. Colar e rodar', gs, 'no Apps Script do login logo depois de publicar.', flush=True)
    json.dump(chaves, open(keyfile, 'w'), indent=1, ensure_ascii=False)
    vp = os.path.join(site, 'data', 'versao.json')
    publicado = json.load(open(vp)) if os.path.exists(vp) else {}
    antigo = publicado.get('dashs', {})
    antigo.update({d: {'arquivo': v['arquivo'], 'versoes': len(v['versoes'])} for d, v in manifest['dashs'].items()})
    manifest_pub = {'gerado_em': manifest['gerado_em'], 'dashs': antigo}
    if publicado.get('hub'):
        manifest_pub['hub'] = publicado['hub']  # "Dados até" dos Hubs; quem atualiza é o entradas_hub.py
    json.dump(manifest_pub, open(os.path.join(site, 'data', 'versao.json'), 'w'), ensure_ascii=False, indent=1)
    print('DASH_KEYS:', len(json.dumps(chaves, ensure_ascii=False)), 'caracteres')


ROTACIONAR = '--rotacionar' in sys.argv

if __name__ == '__main__':
    main(*[a for a in sys.argv[1:] if not a.startswith('--')][:3])
