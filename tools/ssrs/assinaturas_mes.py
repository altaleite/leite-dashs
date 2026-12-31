"""CRIA, Integra e Cashback: assinaturas do mês em andamento informadas à mão (Alta Cow Watch, MyDC, Dairy Comp; sem cliente).
Uso: python3 -I assinaturas_mes.py <assinaturas.json> <entrada.html> <saida.html>
assinaturas.json (fica FORA do repositório, que é público): {"mes":"AAAA-MM","fonte":"...","linhas":{"acw_sub":0,"mydc":0,"dairy_comp":0}}
Grava só o total do mês em EMP_MANUAL_MES, dentro do dash cifrado; o notas-dados.js soma ao total do departamento e da empresa.
O recortar.py tira das versões de carteira. O Painel usa o mesmo arquivo: painel_dezembro.py --assinaturas. Idempotente."""
import sys, json, re
arq, src, dst = sys.argv[1:4]
A = json.load(open(arq, encoding='utf8')); assert set(A['linhas']) == {'acw_sub', 'mydc', 'dairy_comp'}, A['linhas']
v = round(sum(A['linhas'].values()), 2); t = open(src, encoding='utf8').read()
t = re.sub(r'var EMP_MANUAL_MES=\{[^}]*\};\n', '', t); ini = [m.start() for m in re.finditer(r'const EMP_TOTAL\s*=\s*\{', t)]; assert ini, 'EMP_TOTAL não encontrado'
t = t[:ini[0]] + 'var EMP_MANUAL_MES=' + json.dumps({str(int(A['mes'][5:]) - 1): v}) + ';\n' + t[ini[0]:]
open(dst, 'w', encoding='utf8').write(t); print(dst.split('/')[-1], A['mes'], v)
