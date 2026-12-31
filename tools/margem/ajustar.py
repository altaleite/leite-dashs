"""Prepara o HTML da Margem de Produtos Leite V10 (arquivo do Fael) para o portal.

Uso: python3 tools/margem/ajustar.py <Margem_de_Produtos_Leite_V10_*.html> <pasta_htmls_privada>

Sai <pasta>/Leite_Alta_Margem_<AAAAMMDD>.html, que o tools/gerar.py cifra como o dash 'margem'.
O HTML tem custo, margem e nomes de clientes: rodar só na pasta privada, nunca no checkout.

Pente fino de 21/12/2026 (Rev7). O que este script troca, sempre por trecho exato (falha se o trecho sumir):
- "Voltar aos Dashs Leite" abria o portal DENTRO da moldura: agora sai para a janela toda (target=_top).
- Cabeçalho mostra o período das notas fiscais (data de corte visível, regra do Fael para todos os dashs).
- Visão geral avisa quando os últimos dias vieram sem comissão (24/12/2026); some sozinho quando a comissão chega.
- Correções da auditoria de 31/12/2026: auditoria.py, auditoria.js e auditoria.css.
- Visão geral diz o escopo: não é o faturamento do departamento do Painel Executivo.
- Rodapé e aba Fontes falavam de "prévia local" e "Revisão 6": viram o texto do portal.
- Some a frase "O significado formal da sigla não foi fornecido".
Números, fórmulas e telas ficam como no arquivo original.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # roda com python3 -I
import auditoria  # noqa: E402


def data_br(iso):
    a, m, d = iso.split('-')
    return f'{d}/{m}/{a}'


def aviso_comissao(D):
    """Texto de aviso se os últimos dias da base vieram sem comissão (o sistema lança dias depois da nota).

    Conta, do último dia para trás, os dias com pelo menos 20 vendas (FI) e 80% do valor delas com comissão zero;
    para no primeiro dia normal. Sem dia assim, devolve '' e o dash fica sem aviso.
    """
    dias = {}
    for r in D:
        if r[5] == 'FI' and r[12] > 0:
            t = dias.setdefault(r[1], [0, 0.0, 0.0])
            t[0] += 1
            t[1] += r[12]
            t[2] += r[12] if r[10] == 0 else 0
    faltam = []
    for dia in sorted(dias, reverse=True):
        n, total, sem = dias[dia]
        if n < 20 or sem < 0.8 * total:
            break
        faltam.append(dia)
    if not faltam:
        return ''
    ini, fim = data_br(faltam[-1]), data_br(faltam[0])
    quando = f'notas de {fim}' if ini == fim else f'notas de {ini} a {fim}'
    return (f'As {quando} vieram do sistema ainda quase sem comissão: a margem desse período (e a do mês) aparece '
            f'maior do que vai ficar.')


def ajustar(html):
    linha = re.search(r'(?m)^const M=(\{.*\});$', html)
    if not linha:
        raise SystemExit('Não achei os dados (const M=...) no HTML da Margem.')
    M = json.loads(linha.group(1))
    datas = [r[1] for r in M['d']]
    ini, fim = min(datas), max(datas)
    preco = M['meta'].get('price_asof') or M['meta']['asof']

    def trocar(antes, depois):
        nonlocal html
        if html.count(antes) != 1:
            raise SystemExit(f'Trecho ausente ou repetido no HTML da Margem: {antes[:80]}')
        html = html.replace(antes, depois, 1)

    trocar('<a class="portalback" href="https://altaleite.github.io/leite-dashs/">',
           '<a class="portalback" href="https://altaleite.github.io/leite-dashs/" target="_top">')
    trocar('Rentabilidade · simulação de precificação · 2025–2026',
           f'Rentabilidade · simulação de precificação · notas fiscais de {data_br(ini)} a {data_br(fim)}')
    trocar('não é lucro líquido.',
           'não é lucro líquido. Escopo: notas fiscais de sêmen de leite (europeu e tropical), Neonatos e '
           'Transição e Reprodução. Não é o faturamento do departamento do Painel Executivo, que soma outras '
           'linhas e usa a base comercial. Neonatos aqui soma Colostro, SOS Beef, AltaLYTE e os materiais '
           '(sondas, mamadeiras, bicos, refratômetros, jaquetas, sacos); no Power BI o AltaLYTE e esses materiais '
           'ficam na linha MATERIAIS, por isso esta área fica cerca de 9% acima da linha NEONATOS do Painel. '
           'Código a código, as notas fiscais batem com o Power BI (0,3% de diferença em jan–nov/2026). '
           'Imposto de Neonatos: cerca de 26% nas vendas dentro de MG e 13% nas vendas para outros estados, '
           'padrão de ICMS interno x interestadual somado a PIS/COFINS (leitura dos números, sem confirmação '
           'da área fiscal).')
    trocar("document.querySelector('.headtitle div').textContent='Rentabilidade · simulação de precificação · '"
           "+fiscalYears.slice().reverse().join('–');", '')
    trocar('Mamadeira: custos negativos segregados no cenário gerencial.',
           'Mamadeira: custos negativos segregados no cenário gerencial. Extremos estatísticos (cenário de '
           'sensibilidade): por código e ano, com pelo menos 10 vendas válidas (FI, quantidade, receita e custo '
           'positivos, sem alerta técnico), preço ou custo unitário abaixo de 50% ou acima de 200% da mediana. Custo '
           'zero ou negativo e operação FX são alertas técnicos (saem do gerencial). A cada base fiscal nova, só as '
           'notas novas passam pela triagem; as antigas guardam a marcação que já tinham. O Radar de operações que '
           'distorcem o preço habitual usa outra regra (preço 20% longe da mediana por nota, 5% do volume e 3 vezes a '
           'quantidade mediana) e é calculado na hora, sem tirar nada da margem.')
    trocar(' O significado formal da sigla não foi fornecido.', '')
    trocar('Prévia local com dados internos: não publicar este HTML em hospedagem pública. V10 · Revisão 6 · '
           'Navegação por área; análise de preço, volume, mix, custo e prazo; parâmetros locais neste navegador. '
           'Não há sincronização automática nem permissões reais nesta prévia.',
           f'Dados internos: só Gestor, Gestor de pasta e Coordenador(a), pelo portal Dashs Leite. V10 · Revisão 7 · '
           f'notas fiscais até {data_br(fim)}. No portal, a lista oficial de preços é lida do servidor, e os '
           f'parâmetros e planos de ação ficam salvos para todos os gestores.')
    trocar('Sincronização e parâmetros compartilhados dependem da homologação no portal. Esta prévia contém dados '
           'internos; não publicar HTML desprotegido.',
           'No portal, a lista de preços é lida do servidor a cada abertura e os parâmetros e planos de ação ficam '
           'salvos no servidor, valendo para todos os gestores.')
    return auditoria.aplicar(html, aviso_comissao(M['d'])), fim, preco


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    origem, pasta = sys.argv[1:]
    html, fim, preco = ajustar(open(origem, encoding='utf8').read())
    os.makedirs(pasta, exist_ok=True)
    destino = os.path.join(pasta, 'Leite_Alta_Margem_' + fim.replace('-', '') + '.html')
    with open(destino, 'w', encoding='utf8') as f:
        f.write(html)
    os.chmod(destino, 0o600)
    print(f'{destino}\nnotas fiscais até {fim} · lista de preços de {preco}')


if __name__ == '__main__':
    main()
