#!/usr/bin/env python3
"""Tira o vendedor de todos os dashs (decisão do Fael, 26/12/2026): só regional e distrital.

Uso: python3 -I tools/sem_vendedor.py <pasta_htmls>            # HTML mais novo de cada dash na pasta, no lugar
     python3 -I tools/sem_vendedor.py <entrada.html> <saida.html>

- Dados: o nome do vendedor sai das vendas (SALES, DB), do cadastro (vendedor, vendedor principal, gerente regional
  de vendas), do cadastro de mercado (GEO), da Inteligência e do histórico comercial da Margem. No Cashback o campo
  "Técnico" era o vendedor da venda, então sai também.
- Telas: coluna, busca, ranking, ficha, exportação e textos passam a usar regional e/ou distrital.
- A coluna VENDEDOR do Excel continua aceita (vazia ou não), só não é lida.
Os dados são limpos sempre; os textos e telas, uma vez só (marca SEM_VENDEDOR). Para se um trecho esperado mudou.
"""
import base64, glob, gzip, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import recortar as R

MARCA = '<!--SEM_VENDEDOR 26/12/2026-->'
CAMPOS = ('vendedor', 'vendPrinc', 'gerReg', 'refAlta', 'refTel')   # refAlta = contato na Alta, quase sempre o vendedor
NOMES = ('Painel', 'CRIA', 'Integra', 'Cashback', 'Colostro', 'AltaLYTE', 'Neonatos', 'MarketShare', 'Inteligencia', 'Metas', 'Margem')


class Pagina:
    def __init__(self, t, nome): self.t, self.nome = t, nome

    def troca(self, a, b, n=1):
        k = self.t.count(a)
        if k != n: raise SystemExit(f'{self.nome}: esperava {n} e achei {k} de: {a[:110]}')
        self.t = self.t.replace(a, b)

    def re(self, rx, b, n=1):
        self.t, k = re.subn(rx, b, self.t, flags=re.S)
        if k != n: raise SystemExit(f'{self.nome}: esperava {n} e achei {k} de: {rx[:110]}')

    def dado(self, rx, f):
        """Aplica f ao literal JSON que vem logo depois de rx (se existir)."""
        m = re.search(rx, self.t)
        if not m: return
        v, e = json.JSONDecoder().raw_decode(self.t, m.end())
        self.t = self.t[:m.end()] + R._dump(f(v) or v) + self.t[e:]


# ---------- dados (sempre) ----------
def dados_programa(p):
    def sales(m):
        L = json.loads(gzip.decompress(base64.b64decode(m.group(2))))
        for r in L:
            if len(r) == 19: r[14] = ''
        z = base64.b64encode(gzip.compress(json.dumps(L, ensure_ascii=False, separators=(',', ':')).encode('utf8'), 9)).decode()
        a, b = m.span(2); o = m.start()
        return m.group(0)[:a - o] + z + m.group(0)[b - o:]
    p.t = R.SALES_RE.sub(sales, p.t, count=1)

    def clientes(L):
        for c in L:
            for k in CAMPOS: c.pop(k, None)
            if p.nome == 'Cashback' and 'tecnico' in c: c['tecnico'] = ''
    for n in ('BASE_CLIENTS', 'BASE_SAIDAS', 'BASE_CAND'):
        p.dado(r'const ' + n + r'\s*=\s*', clientes)

    def geo(G):
        G['P'] = []
        for v in G['N'].values():
            if isinstance(v, list):
                for i in (5, 6, 7):
                    if len(v) > i: v[i] = -1
    p.dado(r'const GEO\s*=\s*', geo)


def dados_vendas(p):
    def db(D):
        for r in (D['rows'] if isinstance(D, dict) else D): r.pop('vend', None)
    p.dado(r'var DB\s*=\s*', db)
    p.dado(r'var DB_COMPLEMENTO\s*=\s*', db)


def dados_intel(p):
    m = re.search(r'(<script id="dados" type="application/json">)(.*?)(</script>)', p.t, re.S)
    D = json.loads(m.group(2))
    def limpa(x):
        if isinstance(x, dict):
            x.pop('ve', None)
            for k, v in x.items():
                x[k] = frase(v) if isinstance(v, str) else limpa(v)
        elif isinstance(x, list):
            x[:] = [frase(v) if isinstance(v, str) else limpa(v) for v in x]
        return x
    p.t = p.t[:m.start(2)] + R._dump(limpa(D)).replace('</', '<\\/') + p.t[m.end(2):]


def frase(s):
    return (s.replace('distrital, regional e vendedor', 'distrital e regional').replace('distrital e vendedor', 'distrital e regional')
             .replace('na agenda do vendedor comum', 'na rotina comercial comum'))


def dados_margem(p):
    def c5(C):
        # sem o vendedor, perfis que só mudavam por ele viram o mesmo; o índice de cada venda continua igual
        for d in C['dims']: d[3] = ''
    p.dado(r'const C5\s*=\s*', c5)


# ---------- telas e textos (uma vez) ----------
def telas_importacao(p):
    p.troca("'DISTRITAL','REGIONAL','VENDEDOR','ESTADO','CLIENTE'", "'DISTRITAL','REGIONAL','ESTADO','CLIENTE'")
    p.troca("vendedor:String(v('VENDEDOR')||'').trim()", "vendedor:''")


def telas_programa(p):
    telas_importacao(p)
    cb = p.nome == 'Cashback'
    p.troca('placeholder="Buscar cliente, vendedor ou município…"',
            'placeholder="Buscar cliente, regional, distrital ou município…"' if cb else 'placeholder="Buscar cliente, técnico, distrital ou município…"')
    p.troca('<option value="tecnico">Vendedor</option>', '' if cb else '<option value="tecnico">Técnico</option>')
    p.troca("cashNN(c.tecnico).indexOf(q)>=0", ("cashNN(c.regional).indexOf(q)>=0||cashNN(c.distrital).indexOf(q)>=0" if cb
            else "cashNN(c.tecnico).indexOf(q)>=0||cashNN(c.distrital).indexOf(q)>=0"))
    p.t = p.t.replace('quando o vendedor digita o preço final', 'quando a pessoa digita o preço final')
    p.troca('perfil, vendedor principal nem operação explícita', 'perfil nem operação explícita')
    p.troca('região, distrital, vendedor e quantitativos', 'regional, distrital e quantitativos')
    p.troca("vendedor:r[14]||''", "vendedor:''")
    p.troca("s.date,s.vendedor,s.uf", "s.date,'',s.uf")
    p.troca("v=ix('P',r.vendedor)", "v=-1")
    p.troca("'distrital','vendedor','vendPrinc','gerReg','perfil','pessoa'", "'distrital','perfil','pessoa'")
    p.troca("vendedor:P(g[5]),vendPrinc:P(g[6]),gerReg:P(g[7]),", "")
    p.re(r"\n  const P=i=>i>=0\?String\(GEO\.P\[i\]\|\|''\)\.trim\(\):'';", "")
    p.troca("if(key==='municipio'||key==='vendedor'||key==='vendPrinc'||key==='gerReg')", "if(key==='municipio')")
    p.troca("(key==='municipio'?GEO.C:GEO.P)", "GEO.C")
    p.troca("['distrital','vendedor','vendPrinc','gerReg'].includes(k)", "k==='distrital'")
    p.troca("vendedor:'min-width:175px',", "")
    for a in ("['vendedor','Vendedor (Alta)','list','vendedor'],", "['vendPrinc','Vendedor principal','list','vendPrinc'],",
              "['gerReg','Gerente regional (vendas)','list','gerReg'],", "['vendedor','Vendedor'],"):
        if a in p.t: p.re(r'\s*' + re.escape(a), '') if a.startswith("['vendedor','Vendedor (") or 'list' in a else p.troca(a, '')
    # Contato/Referência na Alta: nome digitado no cadastro, quase sempre de vendedor. Continua no Hub, sai dos dashs.
    p.t, k = re.subn(r"(?:\s*\['_g','Referência na Alta'\],)?\s*\['refAlta','[^']*'(?:,'ppl','alta')?\],(?:\s*\['refTel','[^']*'(?:,'tel')?\],)?", '', p.t)
    if k != (1 if p.nome == 'CRIA' else 2): raise SystemExit(f'{p.nome}: contato na Alta em {k} listas de campos')
    if p.nome == 'CRIA':
        p.troca('["Contato Alta", "refAlta"], ', ''); p.troca('["refAlta", "Contato Alta"], ', '')
    else:
        p.troca("'compraTel','refAlta',", "'compraTel',")
    p.t = p.t.replace(', Referência na Alta — nome', '').replace('Referência na Alta — nome, ', '')
    p.t = re.sub(r'<label class="[^"]*">Contato na Alta \(vendas\)<input[^>]*></label>', '', p.t)
    if cb: telas_cashback(p)
    # tabelas que o arquivo guarda prontas do último salvamento: o dash refaz ao abrir
    p.t = re.sub(r'(<table[^>]*\bid="(?:cadTbl|ativInatTbl|paTec|bdCli|cashGrpTbl)"[^>]*>).*?(</table>)', r'\1\2', p.t, flags=re.S)


def telas_cashback(p):
    """No Cashback o Técnico era o vendedor da última venda. Sai o campo; entra a regional onde ele aparecia."""
    p.troca("c.tecnico=r.vendedor||c.tecnico||'';", "c.tecnico='';")
    p.troca("tecnico:c.tecnico||s.vendedor||''", "tecnico:''")
    p.troca("${cashEsc(c.tecnico)} · ${cashSt.flt==='ligar'", "${cashEsc(c.regional)} · ${cashSt.flt==='ligar'")
    p.troca("<span>${cashEsc(c.tecnico)} · ${cashEsc(c.distrital)}", "<span>${cashEsc(c.regional)} · ${cashEsc(c.distrital)}")
    p.troca("by==='tecnico'?'Vendedor':(by==='distrital'?'Distrital':(by==='regional'?'Regional':'Estado'))",
            "by==='distrital'?'Distrital':(by==='regional'?'Regional':'Estado')")
    p.troca('Regional, distrital e vendedor são definidos', 'Regional e distrital são definidos')


def telas_vendas(p):
    p.re(r"vend:campoVenda\(r,'VENDEDOR'\),", "")
    p.re(r"aggGrupo\(rf,'vend'\)", "aggGrupo(rf,'dist')")
    p.troca("<th>#</th><th>Vendedor</th><th>Faturamento</th><th>Clientes</th></tr></thead><tbody>'+", "<th>#</th><th>Distrital</th><th>Faturamento</th><th>Clientes</th></tr></thead><tbody>'+")
    p.troca("' · Vendedor: '+ccEsc(ultimo.vend||'Não informado')+", '')
    p.re(r"' · UF não informada'", "", 0)
    p.troca("<th>Preço médio</th><th>Vendedor</th></tr></thead><tbody>'+tbRows", "<th>Preço médio</th><th>Regional</th></tr></thead><tbody>'+tbRows")
    p.troca("ccEsc(r.vend)", "ccEsc(r.reg)")
    # retrato da tabela guardado no arquivo (o dash refaz ao abrir)
    p.re(r'(<table id="tbl-top-vend">)<thead>.*?</table>', r'\1</table>')
    if p.nome == 'Colostro':
        p.troca('Top 10 vendedores', 'Top 10 distritais'); p.troca('top_10_vendedores', 'top_10_distritais')
        p.t = p.t.replace('reg:r.reg,vend:r.vend,', 'reg:r.reg,').replace('vend:ultimaCompraMap[c].vend,', '').replace("vend:sub[0]?sub[0].vend:'',", '')
        p.re(r"""'<div class="stat-box"><div class="stat-label">Vendedor</div><div class="stat-val" style="font-size:14px">'\+escHTML\(campoResumoComp\(allRows,'vend'\)\)\+'</div></div>'\+\s*""", '')
    else:
        p.troca('Top 10 vendedores', 'Top 10 distritais'); p.troca("'Top vendedores'", "'Top distritais'")
        p.troca('<th>Distrital</th><th>Regional</th><th>Vendedor</th>', '<th>Distrital</th><th>Regional</th>', 2)
        p.troca("+'</td><td>'+(r.vend||'-')", '', 2)
    p.t = p.t.replace('tbl-top-vend', 'tbl-top-dist').replace('tblVend', 'tblDist').replace('tblTopVend', 'tblTopDist').replace('topVend', 'topDist')


def telas_intel(p):
    p.troca("${c.ve?' · '+esc(c.ve):''}", "${c.re?' · '+esc(c.re):''}")
    p.troca("<div><b>Vendedor:</b> ${mPct(x.ve)}</div>", '')
    p.troca('<b>Regional, distrital e vendedor</b>', '<b>Regional e distrital</b>')
    p.troca('<th>Distrital / vendedor</th>', '<th>Distrital / regional</th>')
    p.troca('${esc(q.di)}<br>${esc(q.ve)}', "${esc(q.di)}<br>${esc((C[IDX[q.n]]||{}).re||'')}")
    p.troca("'Valor','Distrital','Vendedor']", "'Valor','Distrital','Regional']")
    p.troca('o.v,o.di,o.ve]', "o.v,o.di,(C[IDX[o.n]]||{}).re||'']")
    p.troca("'Distrital','Regional','Vendedor','Programas'", "'Distrital','Regional','Programas'")
    p.troca('c.di,c.re,c.ve,', 'c.di,c.re,')
    p.troca(",c.ve&&('Vendedor '+c.ve)", '')


def telas_margem(p):
    p.troca("'Regional','Distrital','Vendedor','Prazo médio do grupo'", "'Regional','Distrital','Prazo médio do grupo'")
    p.troca("'Regional','Distrital','Vendedor','Prazo do grupo'", "'Regional','Distrital','Prazo do grupo'")
    p.troca("labels=['Cliente','Regional','Distrital','Vendedor']", "labels=['Cliente','Regional','Distrital']")
    p.troca("return ['Não atribuído','—','—','—','—']", "return ['Não atribuído','—','—','—']")
    p.troca('d.slice(0,4).map(E)', 'd.slice(0,3).map(E)')
    p.troca('atribuição de cliente, vendedor ou prazo', 'atribuição de cliente, regional, distrital ou prazo')
    p.troca('Incentivo ao vendedor', 'Incentivo comercial')
    p.troca('regional|distrital|vendedor/i', 'regional|distrital/i')


REGRAS = {
    'Painel': ((), (telas_importacao,)),
    'CRIA': ((dados_programa,), (telas_programa,)), 'Integra': ((dados_programa,), (telas_programa,)),
    'Cashback': ((dados_programa,), (telas_programa,)),
    'Colostro': ((dados_vendas,), (telas_vendas,)), 'AltaLYTE': ((dados_vendas,), (telas_vendas,)),
    'Inteligencia': ((dados_intel,), (telas_intel,)), 'Margem': ((dados_margem,), (telas_margem,)),
}


def limpar(t, nome):
    p = Pagina(t, nome)
    dados, telas = REGRAS.get(nome, ((), ()))
    if MARCA not in t:
        for f in telas: f(p)
        if telas:
            i = p.t.rfind('</body>')
            p.t = p.t[:i] + MARCA + p.t[i:] if i >= 0 else p.t + MARCA
    for f in dados: f(p)
    return p.t


def nome_de(arq):
    return re.match(r'Leite_Alta_([A-Za-z]+)_', os.path.basename(arq)).group(1)


def main(a):
    if len(a) == 2:
        pares = [(a[0], a[1])]
    elif len(a) == 1:
        pares = [(f, f) for n in NOMES for f in sorted(glob.glob(os.path.join(a[0], f'Leite_Alta_{n}_*.html')))[-1:]]
    else:
        raise SystemExit(__doc__)
    prontos = []
    for ent, sai in pares:
        t0 = open(ent, encoding='utf8').read(); t1 = limpar(t0, nome_de(ent))
        prontos.append((sai, t1)); print(f'{nome_de(ent)}: ' + ('sem vendedor' if t1 != t0 else 'nada a tirar'), flush=True)
    for sai, t in prontos:                       # só grava depois de todos passarem
        open(sai + '.tmp', 'w', encoding='utf8').write(t); os.replace(sai + '.tmp', sai)


if __name__ == '__main__':
    main(sys.argv[1:])
