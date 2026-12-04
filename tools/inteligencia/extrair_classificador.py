"""Copia o classificador OFICIAL do Painel Executivo para o motor da Inteligência de Mercado.

Uso: python3 extrair_classificador.py <Painel.html> <saida_dir>
Gera <saida_dir>/dept_full.js (função departmentBIWorkbook do Painel, intacta, com um
retorno extra que devolve cada linha já classificada) e <saida_dir>/known.json
(BI_SCOPE_KNOWN: exportação, GENEX e demais). Nada é reescrito à mão: se o Painel
mudar a regra, a Inteligência acompanha na próxima atualização.
"""
import json, re, sys, os

def bloco(s, inicio):
    j = s.index('{', inicio); d = 0
    for k in range(j, len(s)):
        if s[k] == '{': d += 1
        elif s[k] == '}':
            d -= 1
            if d == 0: return s[inicio:k + 1]
    raise SystemExit('função sem fim')

def main(painel, out):
    s = open(painel, encoding='utf8').read()
    f = bloco(s, s.index('function departmentBIWorkbook'))
    alvo = 'return aggregateDepartmentBI(rows,knownGroups);'
    if alvo not in f:
        raise SystemExit('O Painel mudou o fim de departmentBIWorkbook: revisar extrair_classificador.py')
    f = f.replace(alvo, '''const agg=aggregateDepartmentBI(rows,knownGroups);
const out=rows.map(r=>{const c=classifyProduto(r.codigo,r.categoria,r.raca);const ex=excludeGenexNonSemen(r);return [r.cliente,r.date,r.codigo,r.produto,r.categoria,r.raca,r.subraca,r.qtd,r.valor,c[0],c[1],(!ex&&!c[0].startsWith('CORTE')&&PAINEL_GRUPOS.has(c[0]))?1:0,ex?1:0,r.dist,r.regional,r.vendedor,r.uf,r.municipio,r.glclass,r.pasta];});
return {agg,rows:out};''')
    m = re.search(r'BI_SCOPE_KNOWN\s*=\s*', s)
    known, _ = json.JSONDecoder().raw_decode(s[m.end():])
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'dept_full.js'), 'w', encoding='utf8').write(f)
    json.dump(known, open(os.path.join(out, 'known.json'), 'w'), ensure_ascii=False)
    print('classificador copiado de', os.path.basename(painel), len(f), 'caracteres')

if __name__ == '__main__':
    main(*sys.argv[1:3])
