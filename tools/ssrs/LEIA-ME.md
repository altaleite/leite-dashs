# Vendas de dezembro pelo SSRS (Power BI parado desde 16/12/2026)

Regra (Fael, 16/12/2026): jan/25–nov/26 = base Power BI intocada; dezembro vem do relatório
"VendasPorPeriodoAnalitico" do SSRS (um CSV por distrito B02..B21, DISTRITO/DINICIAL/DFINAL, rs:Format=CSV),
baixado pelo navegador do Fael (Edge, login do Windows) e juntado num CSV só.

1. `conv_ssrs.py <csv> <base_pb.pkl> <dez.pkl>`: CSV -> layout de 18 colunas do Power BI (conferido idêntico à base de 16/12).
   Códigos que não existem no Power BI ganham GLCLASS/PASTA/RAÇA pela classe e raça do próprio SSRS.
2. `montar_base.py <base_pb.pkl> <dez.pkl> <base.json> [<base.pkl>]`: Power BI até 30/11 + dezembro.
3. `serve.py <pasta>` + `importar.js <dash.html> <base.json> <saida.json>` + `aplicar.py`: importa pela
   parseSales/setSales do próprio dash (CRIA, Integra, Cashback) e troca o bloco de vendas.
4. `mesmo_periodo.py`: com o mês corrente parcial, o ano anterior entra nos comparativos só até o mesmo dia
   (pedido do Fael, 21/12/2026). Idempotente; já está nos HTMLs de 21/12.
5. `conv_colyte.py`: extração de Colostro/AltaLYTE = anterior até 30/11 + dezembro do mesmo CSV (bate com
   VendasPorCartegoriaAnalitico, exceto doações, que saem de qualquer jeito). Depois colyte_base_nova.py,
   neonatos_vendas.py e tools/painel/painel_colyte.py.
5b. `periodo_padrao.py`: CRIA, Integra e Cashback abrem sempre até o último mês com venda, mesmo parcial
   (pedido do Fael, 21/12/2026; desfaz a regra de 16/12 de abrir no último mês fechado). Idempotente.
5c. `../cashback_devolucoes.py`: devolução feita depois de julho de uma compra de mar–jul sai do cash (Cashback, CRIA e Integra). Rodar em todo HTML novo desses três.
6. `../metas/gerar_metas.py ... --hub <hub.json>`: técnico de cada cliente direto do Hub (`tools/tecnicos_hub.py --guardar`), sem lista à parte.
   `metas_manter.py`: Metas com realizado novo e as metas/budget/phasing publicados (servidor de Ajustes).
Depois: `tools/atualizar.sh <pasta_htmls_novos> chaves.json`.
Antes dele, refazer a busca de clientes do Hub com o mesmo CSV: `tools/base_clientes_hub.py <PB.xlsx> <zip nov> <zip antigo>
<pasta_htmls>/base_clientes_alta.csv --ssrs <csv>` (o `entradas_hub.py` barra a publicação se a lista ficar mais velha que o dash Integra).
