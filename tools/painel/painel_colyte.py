"""Painel Executivo x base do sistema de Colostro e AltaLYTE (pedido do Fael, 07/12/2026).

O Painel continua com o realizado do Power BI (regra de 02/12: realizado sempre do Power BI,
o mesmo dos dashs CRIA, Integra e Cashback). A base que o Fael manda de Colostro e AltaLYTE
(a mesma dos dashs Colostro e AltaLYTE) passa a entrar no Painel junto, em toda atualização:
  - mês a mês de 2025 e 2026 por linha (Colostro 470 g + 4,7 kg, SOS Beef, AltaLYTE);
  - o Painel compara, ao abrir, os meses fechados com o próprio realizado e mostra "confere"
    ou a diferença (área Neonatos e Departamento);
  - o mês em andamento (que o Power BI ainda não tem) aparece como "parcial até dd/mm", ao lado
    do forecast do mês, sem trocar o forecast nem o total do Painel.

Uso (rodar sempre que vier base nova de Colostro/AltaLYTE, depois do colyte_base_nova.py):
  python3 -I painel_colyte.py <painel.html> <colostro.html> <altalyte.html> <saida.html>
Idempotente: roda de novo e troca o bloco anterior."""
import sys, json, collections

INI, FIM = '<!--BASE-SISTEMA-COLYTE-->', '<!--/BASE-SISTEMA-COLYTE-->'
LINHA = {'Pacote 470g': 'colostro', 'Balde 4,7kg': 'colostro', 'SOS Beef': 'sos_beef', 'AltaLYTE': 'alta_lyte'}


def literal(t, i):
    """JSON literal ([...] ou {...}) que começa no primeiro [ ou { a partir de i."""
    while t[i] not in '[{':
        i += 1
    o = t[i]; c = ']' if o == '[' else '}'; n = 0; s = e = False
    for j in range(i, len(t)):
        ch = t[j]
        if s:
            if e: e = False
            elif ch == '\\': e = True
            elif ch == '"': s = False
            continue
        if ch == '"': s = True
        elif ch == o: n += 1
        elif ch == c:
            n -= 1
            if n == 0:
                return json.loads(t[i:j + 1])
    raise ValueError('literal sem fim')


def base(path):
    t = open(path, encoding='utf8').read()
    db = literal(t, t.index('var DB = ') + 9)
    comp = literal(t, t.index('DB_COMPLEMENTO = ') + 17) if 'DB_COMPLEMENTO = ' in t else []
    r = collections.defaultdict(lambda: [0.0, 0.0]); ult = ''
    for x in db['rows'] + comp:
        if x.get('op') not in ('V', 'D') or x.get('ano') not in (2025, 2026, 2027):
            continue
        ln = LINHA.get(x.get('prod'))
        if not ln:
            continue
        k = r[(ln, '%d-%02d' % (x['ano'], x['mes']))]
        k[0] += x.get('fat') or 0; k[1] += x.get('qtd') or 0
        ult = max(ult, x.get('data') or '')
    return r, ult


def main():
    src, colostro, lyte, out = sys.argv[1:5]
    meses = {}; ates = []
    for p in (colostro, lyte):
        r, ult = base(p); ates.append(ult)
        for (ln, m), (f, q) in r.items():
            meses.setdefault(ln, {})[m] = [round(f, 2), round(q, 2)]
    # data de corte de cada base (Colostro e AltaLYTE podem ter cortes diferentes; 14/12/2026)
    dados = {'ate': min(a for a in ates if a), 'ates': {'colostro': ates[0], 'alta_lyte': ates[1]}, 'meses': meses}
    js = open(__file__.replace('painel_colyte.py', 'painel_colyte.js'), encoding='utf8').read()
    bloco = (INI + '<div id="neoBaseSistema" class="no-print" style="display:none"></div><script>const NEO_BASE_SISTEMA=' +
             json.dumps(dados, ensure_ascii=False, separators=(',', ':')) + ';\n' + js + '</script>' + FIM)
    t = open(src, encoding='utf8').read()
    if INI in t:
        a = t.index(INI); b = t.index(FIM) + len(FIM)
        t = t[:a] + bloco + t[b:]
    else:
        i = t.index('<main id="europeuApp">')
        t = t[:i] + bloco + t[i:]
    open(out, 'w', encoding='utf8').write(t)
    tot = lambda ln, ano, ate=12: sum(v[0] for m, v in meses.get(ln, {}).items() if m.startswith(str(ano)) and int(m[5:]) <= ate)
    print('base até', dados['ate'], dados['ates'])
    for ln in ('colostro', 'sos_beef', 'alta_lyte'):
        print('  %-9s 2026 jan–nov R$ %14s · dez parcial R$ %12s' % (ln, '{:,.2f}'.format(tot(ln, 2026, 11)), '{:,.2f}'.format(tot(ln, 2026) - tot(ln, 2026, 11))))


if __name__ == '__main__':
    main()
