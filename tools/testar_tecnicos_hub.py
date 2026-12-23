#!/usr/bin/env python3
"""Testes do tools/tecnicos_hub.py com dados inventados. Uso: python3 -I tools/testar_tecnicos_hub.py"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tecnicos_hub as T

HTML = 'var x=1;\nconst BASE_CLIENTS=%s;\nconst BASE_SAIDAS=%s;\nconst SALES="igual";\n'
html = HTML % (json.dumps([{'codigo': '1', 'cliente': 'A', 'tecnico': 'Rayce Ferreira', 'valor': 10},
                           {'codigo': '2', 'cliente': 'B', 'tecnico': 'Paula Tiveron'},
                           {'codigo': '3', 'cliente': 'C', 'tecnico': 'Paula Tiveron'},
                           {'codigo': '9', 'cliente': 'Z', 'tecnico': 'Itamar Aguiar'}]),
               json.dumps([{'codigo': '4', 'cliente': 'D', 'tecnico': ''}]))
c = lambda i, n, s, t: {'id': i, 'cliente': n, 'status': s, 'tecnico': t}
hub = {'cria': [c('1', 'A', 'ativo', 'Rayce Aparecida Ferreira'), c('2', 'B', 'ativo', 'Itamar Aguiar'),
                c('3', 'C', 'ativo', ''), c('4', 'D', 'saida', 'Paula Tiveron')],
       'integra': [c('INT-1', 'B', 'ativo', 'Ana Luiza Resende'), c('INT-2', 'E', 'ativo', 'Ana Luiza Resende'),
                   c('INT-3', 'E', 'saida', 'Itamar Aguiar'), c('INT-4', 'F', 'prospecto', 'Itamar Aguiar')]}
cria, integra = T.mapas(hub)
novo, trocas, sem = T.trocar_programa(html, 'cria', cria)
tec = {x['cliente']: x['tecnico'] for n in ('BASE_CLIENTS', 'BASE_SAIDAS') for x in T.R._find_literal(novo, n)[2]}
assert tec == {'A': 'Rayce Aparecida Ferreira', 'B': 'Itamar Aguiar', 'C': 'Paula Tiveron', 'Z': 'Itamar Aguiar', 'D': ''}, tec
assert [t[1] for t in trocas] == ['B'] and sem == ['Z']                 # grafia do mesmo nome não conta como troca
assert T.so_tecnico_mudou(html, novo)
assert not T.so_tecnico_mudou(html, novo.replace('"valor":10', '"valor":11'))
assert not T.so_tecnico_mudou(html, novo.replace('igual', 'outro'))
assert integra['E'] == 'Ana Luiza Resende' and integra['F'] is None     # homônimo: vale o ativo
assert T.donos(hub) == {'A': 'Rayce Aparecida Ferreira', 'B': 'Itamar Aguiar', 'E': 'Ana Luiza Resende'}   # nos dois: CRIA
intel = '<script id="dados" type="application/json">' + json.dumps({'q': 5, 'contas': [
    {'n': 'B', 'pg': 'C', 'te': ['Paula Tiveron']}, {'n': 'X', 'pg': 'C', 'te': ['Paula Tiveron']}, {'n': 'B', 'pg': '', 'te': []}]}) + '</script>'
t, mud = T.trocar_intel(intel, [[{'cliente': 'B', 'tecnico': 'Itamar Aguiar'}]])
assert [x['te'] for x in json.loads(T.DADOS_RE.search(t).group(2))['contas']] == [['Itamar Aguiar'], ['Paula Tiveron'], []] and len(mud) == 1
try:
    T.conferir(hub); raise AssertionError('aceitou leitura pela metade')
except SystemExit:
    pass
print('tecnicos_hub: ok')
