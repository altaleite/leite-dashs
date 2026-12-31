"""Gera a versão de um dash (CRIA, Integra ou Cashback) só com os clientes de um distrital,
de um técnico ou de uma regional (modo 'regional': coluna regional + clientes de mercado da regional).

Uso como módulo: recortar(html_texto, distrital) -> (html_recortado, relatorio)

O que muda no arquivo:
- BASE_CLIENTS / BASE_SAIDAS: só clientes do distrital.
- SALES (+ SALES_EXTRA no Integra): linhas dos clientes do distrital ficam iguais;
  Distrital e regional: as demais SAEM do arquivo, sem linha somada (Fael, 23/12/2026: nada de
  outra carteira pode aparecer). Os totais "da empresa" passam a ser os da própria carteira.
  Técnico (vê todos desde 21/12/2026; esta versão não é entregue): as demais viram uma linha
  agregada "DEMAIS CLIENTES (fora da carteira)", sem nome de cliente.
- SN (nomes da base de vendas): só os nomes que sobraram.
- GEO.N (cadastro de mercado por cliente): só clientes do distrital.
- HTML pré-desenhado (tabelas, listas e cartões salvos no arquivo) é esvaziado;
  o próprio dash redesenha tudo a partir dos dados ao abrir.
"""
import re, json, gzip, base64, unicodedata

ALIAS = {'TIMOTHEO SILVEIRA': 'TIMOTHEO SOUZA SILVEIRA'}
OUTROS = 'DEMAIS CLIENTES (fora da carteira)'
FORA = 'FORA DA CARTEIRA'
CASH_GANCHO = 'const k0=(r.clientRef&&r.clientRef.cliente)||r.cliente,'

# Técnicos do Leite: nome oficial (igual à lista da planilha) <- grafias encontradas nas bases
TECNICOS = {
    'Alexandre Scarpa': ['Alexandre Scarpa'],
    'Alice Nasser Arantes': ['Alice Nasser', 'Alice Arantes', 'Alice Nasser Arantes'],
    'Ana Luiza Resende': ['Ana Luiza Resende'],
    'Bianca Ribeiro de Souza': ['Bianca Souza', 'Bianca Ribeiro de Souza'],
    'Fábio Nogueira Fogaça': ['Fábio Fogaça', 'Fabio Fogaca', 'Fábio Nogueira Fogaça'],
    'Gustavo Sousa Gonçalves': ['Gustavo Gonçalves', 'Gustavo Sousa Gonçalves'],
    'Itamar Aguiar': ['Itamar Aguiar'],
    'Paula Marques Tiveron': ['Paula Tiveron', 'Paula Marques Tiveron'],
    'Rafael Azevedo': ['Rafael Azevedo', 'Rafael Alves de Azevedo'],
    'Rayce Aparecida Ferreira': ['Rayce Ferreira', 'Rayce Aparecida Ferreira'],
    'Ricardo Bertola Barra': ['Ricardo Bertola', 'Ricardo Bertola Barra'],
    'Timótheo Silveira': ['Timotheo Silveira', 'Timótheo Silveira'],
}
_TEC_ALIAS = {}


def canon_tec(s):
    if not _TEC_ALIAS:
        for k, vs in TECNICOS.items():
            for v in vs:
                _TEC_ALIAS[norm(v)] = k
    return _TEC_ALIAS.get(norm(s), '')


def _do_escopo(c, modo, alvo):
    if modo == 'tecnico':
        return canon_tec(c.get('tecnico')) == alvo
    if modo == 'regional':
        return norm(c.get('regional')) == norm(alvo)
    return canon_dist(c.get('distrital')) == alvo


def norm(s):
    s = unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode()
    return re.sub(r'\s+', ' ', s).strip().upper()


def canon_dist(s):
    n = norm(s)
    return ALIAS.get(n, n)


def _find_literal(t, name):
    m = re.search(r'(?:const|let|var)\s+' + name + r'\s*=\s*', t)
    if not m:
        return None
    v, end = json.JSONDecoder().raw_decode(t, m.end())
    return m.end(), end, v


def _replace(t, s, e, new):
    return t[:s] + new + t[e:]


def _dump(v):
    return json.dumps(v, ensure_ascii=False, separators=(',', ':'))


def _gz_b64(v):
    return base64.b64encode(gzip.compress(_dump(v).encode('utf8'), 9)).decode()


SALES_RE = re.compile(r'(const SALES\s*=\s*JSON\.parse\(pako\.ungzip\(_b64bytes_\(")([A-Za-z0-9+/=]+)("\))')
EXTRA_RE = re.compile(r'(const SALES_EXTRA=\{n:)(\d+)(,sig:")([^"]*)(",r:JSON\.parse\(pako\.ungzip\(_b64bytes_\(")([A-Za-z0-9+/=]+)("\))')
SPLIT_RE = re.compile(r'const SPLIT_ROWS=new Set\(\[([0-9,\s]*)\]\);const SPLIT_NM=(\'[^\']*\'|"[^"]*")')


def clientes_permitidos(t, alvo, modo='distrital'):
    """Clientes da carteira: cadastrados com aquele técnico/distrital e, para
    distrital, também os clientes de mercado da região dele (GEO.N)."""
    D = canon_dist(alvo) if modo == 'distrital' else (norm(alvo) if modo == 'regional' else alvo)
    ok = set()
    for nm in ('BASE_CLIENTS', 'BASE_SAIDAS', 'BASE_CAND'):
        r = _find_literal(t, nm)
        if r:
            for c in r[2]:
                if _do_escopo(c, modo, D):
                    ok.add(norm(c.get('cliente')))
    if modo == 'distrital':
        g = _find_literal(t, 'GEO')[2]
        di = [canon_dist(x) for x in g['D']]
        for k, v in g['N'].items():
            if isinstance(v, list) and v and isinstance(v[0], int) and v[0] >= 0 and di[v[0]] == D:
                ok.add(norm(k))
    if modo == 'regional':   # clientes de mercado da regional (GEO.N[k][1] = índice em GEO.R)
        g = _find_literal(t, 'GEO')[2]
        ri = [norm(x) for x in g['R']]
        for k, v in g['N'].items():
            if isinstance(v, list) and len(v) > 1 and isinstance(v[1], int) and 0 <= v[1] < len(ri) and ri[v[1]] == D:
                ok.add(norm(k))
    return ok


def _filtro_linhas(t, ok, modo, D):
    """Devolve (linha_ok, ok_refinado). Só muda algo para Distrital/Regional na base Power BI
    (19 colunas: regional em r[11] = índice em SR, distrital em r[12])."""
    tudo = lambda r: True
    if modo not in ('distrital', 'regional'):
        return tudo, ok
    m = SALES_RE.search(t)
    sales = json.loads(gzip.decompress(base64.b64decode(m.group(2))))
    if not sales or len(sales[0]) != 19:
        return tudo, ok
    if modo == 'distrital':
        linha_ok = lambda r: canon_dist(r[12]) == D
    else:
        SR = (_find_literal(t, 'SR') or (0, 0, []))[2]
        regs = {i for i, x in enumerate(SR) if norm(x) == D}
        linha_ok = lambda r: r[11] in regs
    SN = _find_literal(t, 'SN')[2]
    sm = SPLIT_RE.search(t)
    split_rows = set(int(x) for x in sm.group(1).replace(' ', '').split(',') if x) if sm else set()
    split_nm = sm.group(2)[1:-1] if sm else ''
    cad = set()
    for nm in ('BASE_CLIENTS', 'BASE_SAIDAS', 'BASE_CAND'):
        r = _find_literal(t, nm)
        if r:
            for c in r[2]:
                if _do_escopo(c, modo, D):
                    cad.add(norm(c.get('cliente')))
    novo, com_venda = set(cad), set()
    for i, r in enumerate(sales):
        nms = [norm(x) for x in ([split_nm, SN[r[0]]] if i in split_rows else [SN[r[0]]])]
        com_venda.update(nms)
        if linha_ok(r):
            novo.update(n for n in nms if n in ok)
    # cliente de mercado da região sem nenhuma compra na base (prospecto) continua
    novo.update(n for n in ok if n not in com_venda)
    return linha_ok, novo


def recortar(t, dist, modo='distrital'):
    t_orig = t
    D = canon_dist(dist) if modo == 'distrital' else (norm(dist) if modo == 'regional' else dist)
    ok = clientes_permitidos(t, dist, modo)
    # Distrital e Regional (base Power BI): só as vendas feitas pelo próprio distrital/regional.
    # Cliente da região que comprou com outro distrital não aparece (nem o nome, nem a venda);
    # cliente cadastrado no CRIA da carteira continua, só com as vendas dele.
    linha_ok, ok = _filtro_linhas(t, ok, modo, D)
    rel = {modo: D, 'clientes_permitidos': len(ok)}
    so_carteira = modo in ('distrital', 'regional')

    # ---- base de clientes cadastrados
    for nm in ('BASE_CLIENTS', 'BASE_SAIDAS', 'BASE_CAND'):
        r = _find_literal(t, nm)
        if r:
            s, e, v = r
            v2 = [c for c in v if _do_escopo(c, modo, D)]
            rel[nm] = f'{len(v)} -> {len(v2)}'
            t = _replace(t, s, e, _dump(v2))

    # ---- serviços por cliente (BI_VAS_MAP: "CLIENTE|ano|mes|...": software) — base Power BI
    r = _find_literal(t, 'BI_VAS_MAP')
    if r and isinstance(r[2], dict):
        s, e, v = r
        v2 = {k: x for k, x in v.items() if norm(k.split('|')[0]) in ok}
        rel['BI_VAS_MAP'] = f'{len(v)} -> {len(v2)}'
        t = _replace(t, s, e, _dump(v2))

    # ---- vendas
    sn_r = _find_literal(t, 'SN')
    sn_s, sn_e, SN = sn_r
    sc_r = _find_literal(t, 'SC')
    SC = sc_r[2] if sc_r else []
    m = SALES_RE.search(t)
    sales = json.loads(gzip.decompress(base64.b64decode(m.group(2))))
    sm = SPLIT_RE.search(t)
    split_rows = set(int(x) for x in sm.group(1).replace(' ', '').split(',') if x) if sm else set()
    split_nm = sm.group(2)[1:-1] if sm else ''
    em = EXTRA_RE.search(t)
    extra = json.loads(gzip.decompress(base64.b64decode(em.group(6)))) if em else None
    if extra is not None:
        assert len(extra) == len(sales), 'SALES_EXTRA desalinhado'

    # layout de colunas: CRIA tem raca em r[4]; demais em r[3]. Valor/qtd:
    n_cols = len(sales[0])
    i_vend = None
    if n_cols == 12:   # CRIA: c,cod,cat,prod,raca,qtd,valor,mes,ano,op,mun,reg
        iq, iv = 5, 6
    elif n_cols == 19:  # base Power BI (02/12/2026): ...,qtd(5),valor(6),...,dist(12),data(13),vendedor(14),uf,glclass,pasta,subraca
        iq, iv, i_vend = 5, 6, 14
    else:              # Integra/Cashback: c,cod,cat,raca,qtd,valor,mes,ano,op
        iq, iv = 4, 5

    # base Power BI: a linha agregada leva regional e distrital "FORA DA CARTEIRA"
    sr_r = _find_literal(t, 'SR') if i_vend is not None else None
    if sr_r and not so_carteira:
        SR2 = list(sr_r[2]) + [FORA]
        fora_i = len(SR2) - 1

    new_sn, sn_idx = [], {}
    def idx(name):
        if name not in sn_idx:
            sn_idx[name] = len(new_sn); new_sn.append(name)
        return sn_idx[name]
    outros_i = None if so_carteira else idx(OUTROS)

    out, out_x, new_split, agg = [], [], [], {}
    kept = 0
    for i, r in enumerate(sales):
        nm = split_nm if i in split_rows else SN[r[0]]
        x = extra[i] if extra is not None else None
        # Genex de fora da carteira não aparece como cliente: o sêmen vai para o agregado
        # e o resto (que o dash já exclui pela regra "Genex só sêmen") sai abaixo.
        if norm(nm) in ok and linha_ok(r):
            r2 = list(r)
            if i in split_rows:
                r2[0] = idx(SN[r[0]]) if norm(SN[r[0]]) in ok else (idx(nm) if so_carteira else outros_i)
                new_split.append(len(out))
            else:
                r2[0] = idx(nm)
            out.append(r2); out_x.append(x); kept += 1
        elif not so_carteira:
            if i_vend is not None:
                # GENEX de fora da carteira: o que não é sêmen já fica fora de tudo no dash; sai
                if 'GENEX' in norm(nm) and not str(SC[r[2]] if 0 <= r[2] < len(SC) else '').startswith(('LEITE ', 'CORTE ')):
                    continue
                # linha agregada sem município, regional, distrital, vendedor e UF: assim
                # nenhum filtro mostra regional ou distrital de fora (Cashback, 02/12/2026)
                r = list(r); r[i_vend] = ''
                r[10] = -1; r[11] = fora_i; r[12] = FORA; r[15] = ''
            key = tuple(json.dumps(c) for j, c in enumerate(r) if j not in (0, iq, iv)) + ((json.dumps(x),) if x is not None else ())
            a = agg.get(key)
            if a is None:
                r2 = list(r); r2[0] = outros_i
                agg[key] = (len(out)); out.append(r2); out_x.append(x)
            else:
                out[a][iq] += r[iq]; out[a][iv] += r[iv]
    for r in out:
        r[iv] = round(r[iv], 2) if isinstance(r[iv], float) else r[iv]
        r[iq] = round(r[iq], 3) if isinstance(r[iq], float) else r[iq]
    rel['SALES'] = f'{len(sales)} linhas -> {len(out)} ({kept} da carteira)'
    rel['SN'] = f'{len(SN)} -> {len(new_sn)}'

    # escreve de trás para frente para não deslocar posições
    edits = []
    edits.append((m.start(2), m.end(2), _gz_b64(out)))
    if em:
        cods = [r[1] for r in out]
        sig = '|'.join([*cods[:50], *cods[-50:]])
        edits.append((em.start(2), em.end(2), str(len(out))))
        edits.append((em.start(4), em.end(4), sig))
        edits.append((em.start(6), em.end(6), _gz_b64(out_x)))
    if sm:
        edits.append((sm.start(1), sm.end(1), ','.join(map(str, new_split))))
        if not new_split:
            edits.append((sm.start(2), sm.end(2), "''"))
    edits.append((sn_s, sn_e, _dump(new_sn)))
    if sr_r and not so_carteira:
        edits.append((sr_r[0], sr_r[1], _dump(SR2)))
    g_s, g_e, G = _find_literal(t, 'GEO')
    nN = {k: v for k, v in G['N'].items() if norm(k) in ok}
    if so_carteira:
        # ficha de mercado (última compra, cidade, vendedor) que é de outro distrital/regional: sai, mesmo que o
        # nome seja o de um cliente da carteira (homônimo, ou cliente que hoje compra com outro)
        i_c = 1 if modo == 'regional' else 0
        dono = [norm(x) if i_c else canon_dist(x) for x in G['R' if i_c else 'D']]
        nN = {k: v for k, v in nN.items() if not (isinstance(v, list) and len(v) > 1 and isinstance(v[i_c], int)
              and v[i_c] >= 0 and dono[v[i_c]] not in ('', norm(D)))}
    rel['GEO.N'] = f"{len(G['N'])} -> {len(nN)}"
    G['N'] = nN
    usados = set()
    def _ints(v):
        if isinstance(v, int): usados.add(v)
        elif isinstance(v, list):
            for x in v: _ints(x)
        elif isinstance(v, dict):
            for x in v.values(): _ints(x)
    for v in nN.values():
        if isinstance(v, list): _ints(v[5:])
    G['P'] = [x if i in usados else '' for i, x in enumerate(G['P'])]
    edits.append((g_s, g_e, _dump(G)))
    for s, e, new in sorted(edits, key=lambda z: -z[0]):
        t = t[:s] + new + t[e:]

    # DEMO_REGISTRY: lista [cliente, técnico, distrital, UF, tipo]
    i = t.find('const DEMO_REGISTRY=[')
    if i >= 0:
        j = t.find('];', i)
        linhas = re.findall(r"\n\s*\[[^\n]*\],", t[i:j])
        boas = [l for l in linhas if norm((re.findall(r"'([^']*)'", l) + [''])[0]) in ok]
        t = t[:i] + 'const DEMO_REGISTRY=[' + ''.join(boas) + '\n' + t[j:]
        rel['DEMO_REGISTRY'] = f'{len(linhas)} -> {len(boas)}'
    if so_carteira:
        t = so_da_carteira(t, D, max((r[13] for r in sales if len(r) > 13 and r[13]), default=''),
                           sorted({r[8 if n_cols == 19 else -2] for r in sales}))
    # Cashback: a linha agregada "DEMAIS CLIENTES" não é cliente e não tem cash
    elif CASH_GANCHO in t:
        t = t.replace(CASH_GANCHO, 'if(r.cliente===' + json.dumps(OUTROS) + ')return;' + CASH_GANCHO, 1)
        rel['cashback'] = 'DEMAIS CLIENTES fora do cash'
    proib = nomes_proibidos(t_orig, ok)
    if i_vend is not None:   # Genex é empresa (não pessoa) e fica com o nome
        proib = {n for n in proib if 'GENEX' not in n}
    t = esvaziar_html_estatico(t, proib)
    # nomes de clientes escritos à mão no código (correções pontuais): troca por vazio
    t = re.sub(r'"([A-Z0-9][^"\\]{13,90})"', lambda m: '""' if norm(m.group(1)) in proib else m.group(0), t)
    t = re.sub(r"'([A-Z0-9][^'\\\n]{13,90})'", lambda m: "''" if _sem_cidade(m.group(1)) in proib else m.group(0), t)
    # célula pré-desenhada com lista de VIPs separados por vírgula: só os da carteira
    t = re.sub(r'(<td class="vip-names">)(.*?)(</td>)',
               lambda m: m.group(1) + ', '.join(x for x in m.group(2).split(', ') if norm(x) in ok) + m.group(3), t)
    return t, rel


# Textos dos totais "da empresa", que na versão de distrital/regional são os da carteira.
TEXTOS_CARTEIRA = (
    ('faturamento da empresa', 'faturamento da carteira'),
    ('da empresa</span>', 'da carteira</span>'),
    ('total corporativo, inclui exportação e Direct Sales', 'todas as vendas da carteira'),
    ('Total corporativo · base carregada', 'Só a carteira · base carregada'),
    ('dentro do sêmen leite da Alta', 'dentro do sêmen leite da carteira'),
    ('de ${fmtBRL(empLeite)} do departamento', 'de ${fmtBRL(empLeite)} do Leite na carteira'),
    ('os totais de referência da empresa e do departamento Leite são o total corporativo do Power BI (inclui exportação e Direct Sales; da Genex só o sêmen)',
     'os totais de referência são as vendas da própria carteira'),
    ('dividido pelo total corporativo desses mesmos produtos', 'dividido pelo total da carteira nesses mesmos produtos'),
    ('<b>Escopo:</b> todos os clientes do Power BI, inclusive Direct Sales e exportação.', '<b>Escopo:</b> só os clientes e as vendas desta carteira.'),
    ('<b>Escopo</b>: todos os clientes da empresa com compra', '<b>Escopo</b>: todos os clientes da carteira com compra'),
)
CORTE_RE = re.compile(r"(\(state\.(?:salesAllRaw\|\|state\.)?salesRaw\|\|\[\]\)\.reduce\(\(a,r\)=>r\.date&&r\.date>a\?r\.date:a,)''\)")


def so_da_carteira(t, nome, corte, anos):
    """CRIA/Integra/Cashback de distrital ou regional, sem nenhum número de fora:
    - totais da empresa embutidos no arquivo (EMP_*) saem; o dash recalcula com as vendas da carteira;
    - a data de corte continua a da base inteira, mesmo que a última venda da carteira seja de antes;
    - cartões e tabelas pré-desenhados (com os números de todos) são esvaziados;
    - SO_CARTEIRA avisa as camadas do portal (notas-dados.js)."""
    for nm in ('EMP_TOTAL', 'EMP_LEITE_DEP', 'EMP_SEM_LEITE', 'EMP_SEM_LEITE_DOSES', 'EMP_MANUAL_MES'):
        r = _find_literal(t, nm)
        if r:
            t = _replace(t, r[0], r[1], '{}')
    if corte:
        t, n = CORTE_RE.subn(lambda m: m.group(1) + "'" + corte + "')", t)
        if n < 2:
            raise RuntimeError('data de corte do dash não encontrada (mpCalc/lastSaleLabel)')
    # anos do filtro = os da base inteira (carteira sem venda abre zerada, não vazia)
    velho = 'new Set(state.records.map(r=>r.ano))'
    if t.count(velho) != 1:
        raise RuntimeError('years() do dash mudou: não achei a lista de anos')
    t = t.replace(velho, 'new Set(SO_CARTEIRA.anos.concat(state.records.map(r=>r.ano)))')
    for a, b in TEXTOS_CARTEIRA:
        t = t.replace(a, b)
    i = re.search(r'const EMP_TOTAL\s*=', t).start()
    t = t[:i] + 'var SO_CARTEIRA=' + _dump({'nome': nome, 'anos': anos}) + ';\n' + t[i:]
    return esvaziar_desenhado(t)


_NUMERO = re.compile(r'R\$(?:&nbsp;|\s)*-?\d|\d{1,3}\.\d{3}|\d%')
_VAZIAS = {'br', 'img', 'input', 'hr', 'meta', 'link', 'col', 'path', 'circle', 'rect', 'line'}


def esvaziar_desenhado(t):
    """Tira do HTML pré-desenhado (fora dos <script>) os números da versão completa: esvazia o menor
    elemento com id que mostre valor, milhar ou percentual e que o próprio dash redesenha ao abrir."""
    cod = ''.join(re.findall(r'<script\b[^>]*>(.*?)</script>', t, flags=re.S))
    so_html = re.sub(r'<(script|style)\b.*?</\1>', lambda m: ' ' * len(m.group(0)), t, flags=re.S)
    pilha, alvos = [], {}
    for m in re.finditer(r'<(/?)(\w+)\b([^>]*)>|([^<]+)', so_html):
        if m.group(4) is not None:
            if _NUMERO.search(m.group(4)):
                a = next((x for x in reversed(pilha) if x[1]), None)
                if a:
                    alvos[a[2]] = a
        elif m.group(1):
            for k in range(len(pilha) - 1, -1, -1):
                if pilha[k][0] == m.group(2).lower():
                    del pilha[k:]
                    break
        elif m.group(2).lower() not in _VAZIAS and not m.group(3).endswith('/'):
            g = re.search(r'\bid="([^"]*)"', m.group(3))
            pilha.append((m.group(2).lower(), g.group(1) if g else '', m.end(), m.start()))
    for ini in sorted(alvos, reverse=True):
        tag, ident, _, abre = alvos[ini]
        if tag == 'select' or not re.search(r'[\'"#]' + re.escape(ident) + r'[\'"]', cod):
            continue
        fim = _fim_do_elemento(t, abre, tag)
        if fim > ini:
            t = t[:ini] + t[fim:]
    return t


def _sem_cidade(s):
    """'FULANO (CIDADE-UF)' -> 'FULANO' (rótulos escritos à mão no código)."""
    return norm(re.sub(r'\s*\([^()]*\)\s*$', '', s))


def _fim_do_elemento(t, ini, tag):
    """Posição do </tag> que fecha o elemento aberto em ini (conta aninhamento)."""
    abre = re.compile(r'<' + tag + r'\b|</' + tag + r'\s*>', re.I)
    nivel = 0
    for m in abre.finditer(t, ini):
        if m.group(0).startswith('</'):
            nivel -= 1
            if nivel == 0:
                return m.start()
        else:
            nivel += 1
    return -1


def esvaziar_html_estatico(t, proibidos):
    """Esvazia, no HTML pré-desenhado (fora dos <script>), cada tabela, lista ou
    grade de cartões que mostre algum cliente proibido. O dash redesenha ao abrir."""
    alvos = re.compile(r'<(tbody|select|datalist|div)\b([^>]*)>', re.I)
    texto = re.compile(r'>([^<>]{10,90})<|value="([^"]{10,90})"')
    for _ in range(5000):
        partes = [(m.start(), m.end()) for m in re.finditer(r'<script\b[^>]*>.*?</script>', t, flags=re.S)]
        achou = None
        pos = 0
        for a, b in partes + [(len(t), len(t))]:
            for m in texto.finditer(t, pos, a):
                if norm(m.group(1) or m.group(2)) in proibidos:
                    achou = m.start(); break
            if achou is not None:
                break
            pos = b
        if achou is None:
            return t
        # menor contêiner que envolve o nome
        melhor = None
        for m in alvos.finditer(t, max(0, achou - 3_000_000), achou):
            tag = m.group(1).lower()
            if tag == 'div' and not re.search(r'\bid="|class="[^"]*(grid|list|cards|res)', m.group(2)):
                continue
            fim = _fim_do_elemento(t, m.start(), tag)
            if fim > achou:
                melhor = (m.end(), fim)
        if melhor is None:
            raise RuntimeError('nome proibido fora de contêiner: ' + t[achou-200:achou+100])
        a, b = melhor
        if tag == 'select' or t[a:b].lstrip().startswith('<option'):
            prim = re.match(r'\s*<option\b[^>]*>[^<]*</option>', t[a:b])
            keep = prim.group(0) if prim and norm(re.sub('<[^>]+>', '', prim.group(0))) not in proibidos else ''
            t = t[:a] + keep + t[b:]
        else:
            t = t[:a] + t[b:]
    raise RuntimeError('limpeza não convergiu')


def nomes_proibidos(t_original, ok):
    """Nomes de clientes de outros distritais (para conferir vazamento)."""
    sn = _find_literal(t_original, 'SN')[2]
    g = _find_literal(t_original, 'GEO')[2]
    nomes = set(norm(x) for x in sn) | set(norm(x) for x in g['N'])
    r = _find_literal(t_original, 'BASE_CLIENTS')
    if r:
        nomes |= set(norm(c.get('cliente')) for c in r[2])
    return {n for n in nomes if n not in ok and len(n) >= 14}
