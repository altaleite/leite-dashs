"""Versão de um dash de vendas (Colostro, AltaLYTE) só com os clientes de um distrital
ou de uma regional.

Uso como módulo: recortar(html_texto, nome, livres, modo) -> (html_recortado, relatorio)
  modo 'distrital' (padrão): linhas com dist = nome.
  modo 'regional' (02/12/2026): linhas com reg = nome (ex.: RS TAPEJARA), como no
  CRIA/Integra/Cashback. Abre já filtrado na regional.

Esses dashs guardam as vendas em `var DB = {"rows":[...]}`, uma linha por nota,
com cliente (cli), distrital (dist), vendedor (vend), NF e cidade.
- Linhas do distrital ficam iguais.
- As demais viram linhas somadas "DEMAIS CLIENTES (fora da carteira)", sem cliente,
  vendedor, NF nem cidade, agrupadas por operação, mês, produto, UF, regional e
  distrital. Os totais de mercado, mapas e o ranking de distritais continuam certos.
- O HTML pré-desenhado (tabelas, leituras, alertas) que cite cliente ou vendedor de
  fora é esvaziado; o dash redesenha tudo ao abrir.
- DB_VERSION ganha o sufixo do recorte, para a base salva no navegador
  (AltaLYTE) não se misturar com a versão completa.
"""
import re, json, hashlib
import recortar as R

OUTROS = R.OUTROS
CAMPOS_SOMA = ('fat', 'kg', 'qtd')
CAMPOS_FORA = ('cli', 'vend', 'nf', 'cidade', 'data')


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
        c_out = _cortar(comp_rows, D, da)
        t = t[:comp[0]] + R._dump(c_out) + t[comp[1]:]
        s, e, DB = _db(t)
    out = _cortar(rows, D, da)
    DB['rows'] = out
    t = t[:s] + R._dump(DB) + t[e:]
    return _depois(t, D, rows, out, proib, ok, meus, 'sel-reg' if modo == 'regional' else 'sel-dist')


def _comp(t):
    m = re.search(r'var DB_COMPLEMENTO\s*=\s*', t)
    if not m:
        return None
    v, e = json.JSONDecoder().raw_decode(t, m.end())
    return m.end(), e, v


def _cortar(rows, D, da=None):
    da = da or _chave('distrital')
    out = [r for r in rows if da(r) == D]
    agg = {}
    for r in rows:
        if da(r) == D:
            continue
        key = tuple((k, json.dumps(v, ensure_ascii=False)) for k, v in sorted(r.items())
                    if k not in CAMPOS_SOMA and k not in CAMPOS_FORA)
        a = agg.get(key)
        if a is None:
            r2 = dict(r)
            r2.update(cli=OUTROS, vend='', nf='', cidade='')
            agg[key] = r2
            out.append(r2)
        else:
            for k in CAMPOS_SOMA:
                a[k] = (a.get(k) or 0) + (r.get(k) or 0)
            if (r.get('data') or '') > (a.get('data') or ''):
                a['data'] = r['data']
    for r in out:
        for k in CAMPOS_SOMA:
            if isinstance(r.get(k), float):
                r[k] = round(r[k], 3)
    out.sort(key=lambda r: (r.get('data') or '', r.get('cli') == OUTROS))
    return out


def _depois(t, D, rows, out, proib, ok, meus, filtro='sel-dist'):
    sufixo = hashlib.sha1(D.encode()).hexdigest()[:8]
    t = re.sub(r"(var DB_VERSION\s*=\s*')([^']*)'", lambda m: m.group(1) + m.group(2) + '-' + sufixo + "'", t, count=1)

    t = R.esvaziar_html_estatico(t, proib)
    t = esvaziar_por_id(t, proib)
    # nomes soltos em strings do código: troca por vazio
    t = re.sub(r'"([A-Z0-9][^"\\]{9,90})"', lambda m: '""' if R.norm(m.group(1)) in proib else m.group(0), t)
    # abre já filtrado no distrital/regional (pode voltar para "Todos" e ver os totais)
    pre = ("<script>window.addEventListener('load',function(){setTimeout(function(){"
           "var s=document.getElementById('" + filtro + "');if(!s)return;"
           "for(var i=0;i<s.options.length;i++){if(s.options[i].value===" + json.dumps(D) + "){"
           "s.value=s.options[i].value;s.dispatchEvent(new Event('change',{bubbles:true}));break;}}},50);});</script>")
    i = t.rfind('</body>')
    t = t[:i] + pre + t[i:] if i >= 0 else t + pre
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
