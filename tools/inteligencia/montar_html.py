"""Monta o HTML da Inteligência de Mercado a partir do intel_dados.json.

Uso: python3 montar_html.py <work_dir>/intel_dados.json <saida.html>
A saída vai para leite_alta_novas_versoes/ como Leite_Alta_Inteligencia_AAAAMMDD.html
e o gerar.py criptografa como os demais dashs.
"""
import sys, os, json

def main(dados, saida):
    t = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'template.html'), encoding='utf8').read()
    d = open(dados, encoding='utf8').read()
    json.loads(d)  # valida
    d = d.replace('</', '<\\/')
    open(saida, 'w', encoding='utf8').write(t.replace('__DADOS__', d))
    print('ok', saida, os.path.getsize(saida) // 1024, 'KB')

if __name__ == '__main__':
    main(*sys.argv[1:3])
