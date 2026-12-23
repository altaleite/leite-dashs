"""Versão de um dash de vendas (Colostro, AltaLYTE) só com os clientes de um distrital
ou de uma regional.

Uso como módulo: recortar(html_texto, nome, livres, modo) -> (html_recortado, relatorio)
  modo 'distrital' (padrão): linhas com dist = nome.
  modo 'regional' (02/12/2026): linhas com reg = nome (ex.: RS TAPEJARA), como no
  CRIA/Integra/Cashback. Abre já filtrado na regional.

Esses dashs guardam as vendas em `var DB = {"rows":[...]}`, uma linha por nota,
com cliente (cli), distrital (dist), vendedor (vend), NF e cidade.
- Só ficam as linhas da carteira. Desde 23/12/2026 (Fael: "isso não pode ocorrer de forma
  alguma") nada de outra carteira vai no arquivo, nem somado: a linha "DEMAIS CLIENTES
  (fora da carteira)" aparecia como cliente, com distrital e regional de outro.
- O filtro da carteira (distrital ou regional) fica travado nela, sem "Todos": a meta que
  existe é nacional e não pode ser comparada com as vendas de uma carteira.
- A data de corte continua a da base inteira (é ela que diz até que dia comparar com o
  ano anterior), mesmo que a última venda da carteira seja de antes.
- O HTML pré-desenhado (tabelas, cartões, leituras) é esvaziado; o dash redesenha ao abrir.
- DB_VERSION ganha o sufixo do recorte, para a base salva no navegador
  (AltaLYTE) não se misturar com a versão completa.
"""
import re, json, hashlib
import recortar as R


def _db(t):
    m = re.search(r'var DB\s*=\s*', t)
    v, e = json.JSONDecoder().raw_decode(t, m.end())
    return m.end(), e, v


def nomes(rows):
    s = set()
    for r in rows:
        for k in ('cli', 'vend'):
            n = R.norm(r.get(k))
            if len(n) >= 10:
                s.add(n)
    return s


def _chave(modo):
    """Campo da linha que define a carteira e a função que normaliza o nome."""
    if modo == 'regional':
        return lambda r: R.norm(r.get('reg'))
    return lambda r: R.canon_dist(r.get('dist'))


def recortar(t, dist, livres=(), modo='distrital'):
    """livres = nomes que podem aparecer (distritais e técnicos da planilha)."""
    D = R.norm(dist) if modo == 'regional' else R.canon_dist(dist)
    da = _chave(modo)
    campo = 'reg' if modo == 'regional' else 'dist'
    # complemento fixo (vendas que faltam no relatório do sistema): recorta igual à base
    comp = _comp(t)
    comp_rows = comp[2] if comp else []
    s, e, DB = _db(t)
    rows = DB['rows']
    meus = [r for r in rows + comp_rows if da(r) == D]
    ok = nomes(meus)
    # nomes de distritais não são segredo (aparecem no filtro e no ranking)
    dists = set(R.norm(x) for x in DB.get('dists', [])) | set(R.norm(r.get('dist')) for r in rows + comp_rows)
    proib = nomes(rows + comp_rows) - ok - dists - {R.norm(x) for x in livres} - {D}
    if comp:
        c_out = _cortar(comp_rows, D, da, campo)
        t = t[:comp[0]] + R._dump(c_out) + t[comp[1]:]
        s, e, DB = _db(t)
    out = _cortar(rows, D, da, campo)
    DB['rows'] = out
    DB['dists'] = sorted({r['dist'] for r in out if r.get('dist')})
    DB['ufs'] = sorted({r['uf'] for r in out if r.get('uf')})
    DB.pop('real_forecast_2026', None)   # realizado nacional: é a soma das outras carteiras
    t = t[:s] + R._dump(DB) + t[e:]
    t = _travar(t, D, 'sel-reg' if modo == 'regional' else 'sel-dist', DB, sorted({r['ano'] for r in rows if r.get('ano') and r.get('op') == 'V'}))
    return _depois(t, D, rows, out, proib, ok, meus)


def _comp(t):
    m = re.search(r'var DB_COMPLEMENTO\s*=\s*', t)
    if not m:
        return None
    v, e = json.JSONDecoder().raw_decode(t, m.end())
    return m.end(), e, v


def _cortar(rows, D, da, campo):
    """Só as linhas da carteira, com o nome da carteira numa grafia só."""
    return [dict(r, **{campo: D}) for r in rows if da(r) == D]


TRAVA = (
    ("var o0=document.createElement('option');o0.value='todos';o0.textContent='Todos';sel.appendChild(o0);",
     "if(sel.id!==SO_CARTEIRA.filtro){var o0=document.createElement('option');o0.value='todos';o0.textContent='Todos';sel.appendChild(o0);}"),
    ("sel.value=vals.indexOf(cur)>=0?cur:'todos';",
     "sel.value=vals.indexOf(cur)>=0?cur:(sel.id===SO_CARTEIRA.filtro?(vals[0]||''):'todos');"),
)


def _travar(t, D, filtro, DB, anos):
    """Filtro preso na carteira e data de corte da base inteira."""
    for velho, novo in TRAVA:
        if t.count(velho) != 1:
            raise RuntimeError('cascataFiltros mudou: não achei ' + velho[:60])
        t = t.replace(velho, novo)
    t, n = re.subn(r"(db\.ultima_data=datas\.length\?[^\n]*\n)",
                   lambda m: m.group(1) + "  db.ultimo_mes=SO_CARTEIRA.ultimo_mes;db.ultima_data=SO_CARTEIRA.ultima_data;\n", t, count=1)
    if n != 1:
        raise RuntimeError('recomputarDB mudou: não achei a data de corte')
    # anos do filtro = os da base inteira (carteira sem venda no ano abre zerada, não vazia)
    t, n = re.subn(r'(function popularSelects\(\)\{.*?var anosSet=\{\};)',
                   lambda m: m.group(1) + 'SO_CARTEIRA.anos.forEach(function(a){anosSet[a]=1;});', t, count=1, flags=re.S)
    if n != 1:
        raise RuntimeError('popularSelects mudou: não achei a lista de anos')
    # quadro "Sobre estes dados": sem os totais em R$ da empresa
    t = re.sub(r'<details class="sobre-dados">.*?</details>', lambda m: re.sub(r' \([^()]*R\$[^()]*\)', '', m.group(0)), t, count=1, flags=re.S)
    i = re.search(r'var DB\s*=\s*', t).start()
    so = {'nome': D, 'filtro': filtro, 'ultimo_mes': DB['ultimo_mes'], 'ultima_data': DB['ultima_data'], 'anos': anos}
    return t[:i] + 'var SO_CARTEIRA = ' + R._dump(so) + ';\n' + t[i:]


def _depois(t, D, rows, out, proib, ok, meus):
    sufixo = hashlib.sha1((D + '|so').encode()).hexdigest()[:8]
    t = re.sub(r"(var DB_VERSION\s*=\s*')([^']*)'", lambda m: m.group(1) + m.group(2) + '-' + sufixo + "'", t, count=1)

    t = R.esvaziar_desenhado(t)
    t = R.esvaziar_html_estatico(t, proib)
    t = esvaziar_por_id(t, proib)
    # nomes soltos em strings do código: troca por vazio
    t = re.sub(r'"([A-Z0-9][^"\\]{9,90})"', lambda m: '""' if R.norm(m.group(1)) in proib else m.group(0), t)
    rel = {'distrital': D, 'linhas': f'{len(rows)} -> {len(out)} ({len(meus)} da carteira)',
           'vazamentos': vazamentos(t, proib, ok)}
    return t, rel


def esvaziar_por_id(t, proib):
    """Texto pré-desenhado (fora dos <script>) que cite um nome de fora no meio de
    uma frase: esvazia o menor elemento com id que o contém."""
    nomes = sorted((n for n in proib if len(n) >= 10), key=len, reverse=True)
    if not nomes:
        return t
    rx = re.compile('|'.join(re.escape(n) for n in nomes))
    for _ in range(5000):
        scripts = [(m.start(), m.end()) for m in re.finditer(r'<script\b[^>]*>.*?</script>', t, flags=re.S)]
        achou, pos = None, 0
        for a, b in scripts + [(len(t), len(t))]:
            for m in re.finditer(r'>([^<>]+)<', t[pos:a]):
                if rx.search(R.norm(m.group(1))):
                    achou = pos + m.start(1); break
            if achou is not None:
                break
            pos = b
        if achou is None:
            return t
        melhor = None
        ini = max(0, achou - 400_000)
        for m in re.finditer(r'<(\w+)\b[^>]*\bid="[^"]*"[^>]*>', t[ini:achou]):
            m_start = ini + m.start()
            fim = R._fim_do_elemento(t, m_start, m.group(1))
            if fim > achou:
                melhor = (ini + m.end(), fim)
        if melhor is None:
            raise RuntimeError('nome de fora sem contêiner: ' + t[achou-200:achou+100])
        t = t[:melhor[0]] + t[melhor[1]:]
    raise RuntimeError('limpeza não convergiu')


def vazamentos(t, proib, ok=()):
    """Nomes de fora que ainda aparecem no arquivo (deve ser 0).
    Ignora nomes que são pedaço de um nome da carteira (ex.: FULANO x FULANO JR)."""
    tn = R.norm(t)
    tok = ' | '.join(ok)
    return sorted(n for n in proib if len(n) >= 14 and n in tn and n not in tok)
