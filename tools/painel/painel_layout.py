#!/usr/bin/env python3
"""Aplica a organização do Painel (abas, padrão visual e motor de phasing) num HTML do Painel.

Uso: python3 painel_layout.py <Leite_Alta_Painel_entrada.html> <saida.html>
Pode rodar de novo sobre um HTML que já tem a organização: troca o bloco antigo pelo novo.
Os arquivos layout.css, layout.js e phasing.js ficam na mesma pasta deste script.
Para gravar um phasing oficial: python3 painel_layout.py <entrada> <saida> --phasing pcts.json
(pcts.json = {"eu_conv": [12 frações], ...}; linha que não aparece fica como está).
"""
import json, os, re, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
ler = lambda n: open(os.path.join(AQUI, n), encoding='utf-8').read()

def aplicar(html, phasing=None):
    css, js, ph = ler('layout.css'), ler('layout.js'), ler('phasing.js')
    if phasing is not None:
        for k, v in phasing.items():
            assert len(v) == 12 and abs(sum(v) - 1) < 1e-6, f'{k}: precisa de 12 meses somando 100%'
        ph = ph.replace('const PHASING_2027_OFICIAL = null;', 'const PHASING_2027_OFICIAL = ' + json.dumps(phasing) + ';', 1)
        assert 'PHASING_2027_OFICIAL = {' in ph
    assert '</script' not in (js + ph).lower()
    # tira o que uma rodada anterior colocou
    html = re.sub(r'<!--PAINEL-LAYOUT-CSS-->.*?<!--/PAINEL-LAYOUT-CSS-->', '', html, flags=re.S)
    html = re.sub(r'<!--PAINEL-LAYOUT-JS-->.*?<!--/PAINEL-LAYOUT-JS-->', '', html, flags=re.S)
    html = re.sub(r'\s*<main id="phasingApp".*?</main>', '', html, flags=re.S)
    fonte = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
             '<link href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap" rel="stylesheet">')
    bloco_css = '<!--PAINEL-LAYOUT-CSS-->' + fonte + '<style id="painel-layout">' + css + '</style><!--/PAINEL-LAYOUT-CSS-->'
    i = html.lower().rfind('</head>'); assert i > 0
    html = html[:i] + bloco_css + html[i:]
    alvo = '<main id="latamApp" hidden="">'
    j = html.find(alvo); assert j > 0, 'latamApp não encontrado'
    k = html.find('</main>', j) + len('</main>')
    html = html[:k] + '\n    <main id="phasingApp" hidden=""><section id="phasingContent" aria-live="polite"></section></main>' + html[k:]
    bloco_js = '<!--PAINEL-LAYOUT-JS--><script id="painel-layout-js">\n' + ph + '\n' + js + '\n</script><!--/PAINEL-LAYOUT-JS-->'
    b = html.lower().rfind('</body>'); assert b > 0
    return html[:b] + bloco_js + html[b:]

if __name__ == '__main__':
    a = sys.argv[1:]
    pcts = None
    if '--phasing' in a:
        n = a.index('--phasing'); pcts = json.load(open(a[n + 1])); del a[n:n + 2]
    entrada, saida = a
    html = open(entrada, encoding='utf-8').read()
    open(saida, 'w', encoding='utf-8').write(aplicar(html, pcts))
    print('ok:', saida)
