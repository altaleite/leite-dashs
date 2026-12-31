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

## Base única (Fael, 27/12/2026)

Só 2025 e 2026 em todos os dashs. De jan/2025 a nov/2026 é histórico oficial congelado (não gerar de novo); de dezembro/2026
em diante vale o Excel do BI que a equipe extrai (colunas do BI + NOTA FISCAL e PERFIL, sem vendedor). Regional e distrital
valem por linha do arquivo: o mesmo cliente pode ter mais de um no mês. Não corrigir nem completar nada: na dúvida, perguntar.

1. `montar_base.py` + `serve.py`/`importar.js`/`aplicar.py` (CRIA, Integra, Cashback) com o mês novo no lugar do antigo.
2. `colyte_dezembro.py <base.pkl> <dash_no_ar.html> <saida.html> <colostro|altalyte>` (base.pkl com NF e PERFIL).
   Venda do histórico que está no BI e falta no dash: `--incluir "CLIENTE|AAAA-MM-DD"` (nome fica só no comando, nunca no repo).
3. `so_2025.py <entrada.html> <saida.html>` no Painel, CRIA, Integra e Cashback.
4. `../painel/painel_colyte.py` e depois `../painel/painel_dezembro.py <base.pkl> <painel.html> <saida.html> AAAA-MM`: quadro do
   mês em andamento, realizado ao lado do forecast. Some sozinho quando o mês fecha.
   Assinaturas do mês (Cow Watch, MyDC, Dairy Comp, informadas à mão): `--assinaturas <json>` no painel_dezembro.py e
   `assinaturas_mes.py <json> <entrada.html> <saida.html>` no CRIA, Integra e Cashback. O json fica fora do repositório.
5. `neonatos_base_unica.py <neonatos_no_ar.html> <colostro.html> <altalyte.html> <saida.html> AAAA-MM`: Neonatos com as mesmas
   vendas dos dashs Colostro e AltaLYTE (substitui o `neonatos_vendas.py`). ASBIA não muda; o mês parcial aparece numa linha
   própria e fica fora do gráfico e das comparações até fechar.
6. Arquivo reenviado só com município/UF corrigidos: `uf_dezembro.py <antes.pkl> <depois.pkl> <entrada.html> <saida.html>` no CRIA,
   Integra e Cashback. Para se qualquer outra coluna tiver mudado.
   Perfil "Confirmar" do arquivo não vira leite nem corte: no Neonatos fica à parte, só no total (30/12/2026).
7. Busca de clientes do Hub: `../base_clientes_hub.py <historico> <zip nov> <zip antigo> <pasta_htmls>/base_clientes_alta.csv
   --bi <Excel do mês> [--ssrs <CSV de dezembro>]`. O histórico é o .pkl da base oficial até 30/11 (ou o Excel do Power BI completo até
   30/11: o de 03/12 vai só até 28/11 e perde clientes).
8. `tools/atualizar.sh`. Só na 1ª vez precisa de `--aceitar colostro,altalyte` (saem os meses de antes de 2025).
