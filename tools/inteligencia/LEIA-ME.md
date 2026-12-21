# Inteligência de Mercado Leite (dash `intel`)

Aba do portal com o que a IA aprendeu com a carteira do Departamento de Leite, em forma de
briefing por público: Visão geral (gerente geral), uma aba por pasta em ordem de faturamento
com sêmen primeiro (Europeu, Tropical, Neonatos, Precisão, R&T), Programas (gerente de
Programas e Projetos) e Como a IA chegou nisso. Cada achado traz número, por que importa,
o que fazer, como foi medido e, quando cabe, a lista de fazendas. Os achados e textos são
montados em `achados.py` e `cruzamentos.py` (chamados pelo motor). **Só Gestor, Gestor de pasta e Coordenador(a) recebem a chave.**

## Atualização mensal (depois do fechamento do Power BI)

**Desde 21/12/2026 isto está dentro do comando único:** `tools/atualizar.sh <pasta_htmls> <chaves.json> --intel <PowerBI.xlsx> <AAAA-MM-DD fechamento> <achados_asbia.json>` roda o motor, o `montar_html.py` e o `tools/conferencia/patch_intel_manual.py` (valores informados à mão), e só publica se a Inteligência bater com o Painel. Os passos abaixo ficam como referência.

```
python3 tools/inteligencia/motor.py <PowerBI.xlsx> <Painel.html> <CRIA.html> <Integra.html> <AAAA-MM-DD fechamento> <pasta_trabalho>
python3 tools/inteligencia/montar_html.py <pasta_trabalho>/intel_dados.json <leite_alta_novas_versoes>/Leite_Alta_Inteligencia_AAAAMMDD.html
python3 tools/gerar.py <leite_alta_novas_versoes> . <chaves.json>
```

- `Painel.html` = o HTML-fonte do Painel Executivo mais recente. O motor **copia o classificador
  do Painel** (`extrair_classificador.py`) e roda em node (`classificar.js`): nenhuma regra de produto
  é reescrita aqui. Se o realizado do Departamento não bater com o do Painel, o motor para.
- `CRIA.html` e `Integra.html` = HTMLs-fonte dos dashs (listas BASE_CLIENTS e BASE_SAIDAS).
- Precisa de python3 (pandas, openpyxl, scikit-learn) e node.
- Nenhum dado vai para o repositório: só o `.bin` criptografado em `data/intel/`.

## O que o motor calcula

| Bloco | Regra |
|---|---|
| Escopo oficial | Classificador do Painel (grupos do Departamento, regra GENEX). Confere com `actual` do Painel. |
| Base de comportamento | Contas "Cliente final" e "Cooperativa". Revenda/consultoria, Público/ensino, Exportação, Intercompany/Genex e Direct Sales ficam fora (tipo pelo nome). |
| Perfil | Pasta com 60%+ do R$ de 12 meses (senão Diversificado) × Fiel / Recorrente / Pontual. |
| Sinais | Recompra atrasada, Recompra prevista, Parou de comprar, Queda de frequência, Sem segunda compra, Pergunta para o técnico (lacuna com associação e sequência de 90 dias a favor), Candidato a programa. |
| Chance de compra em 90 dias | Regressão logística, validação temporal (treino em fechamento − 6 meses, teste em fechamento − 3 meses). Faixas Alta ≥ 40%, Média 20–40%, Baixa < 20%. |
| Programas | Cadastros casados por nome; pares com o mesmo perfil (penetração) ou a mesma faixa de compra de 2025 (recompra). |
| Previsão | Teste por trimestre com origem respeitada (WAPE, viés). Sem previsão mensal na tela. |

## Próximos passos (plano)
- Versões por distrital/regional/técnico (só a própria carteira), depois da homologação.
- Registro de ações e resultados no Hub (Etapa 3), sem cadastro paralelo.

## Tudo num lugar só (06/12/2026)

Pedido do Fael: toda a inteligência fica neste dash, para **Gestor, Gestor de pasta e Coordenador(a)**
(Administrativo deixou de receber; `EXTRA_ADM` em `tools/Codigo.gs`).

- **Mercado ASBIA** (aba nova): os cartões do `achados_asbia.py` (leite e corte), que antes ficavam no
  Market Share. O Share ficou só com o «Explorar market share».
- **Neonatos**: além dos achados da carteira, «Colostro e AltaLYTE juntos» (kg × R$, colostro + AltaLYTE
  na retenção, perfil leite/corte) e «Mercado ASBIA» (colostro de leite e SOS Beef por mil doses de
  leite/corte do mercado, estado a estado). R$ oficial = Power BI; kg, embalagem e perfil = dashs
  Colostro e AltaLYTE (sem doações), no último mês completo das duas bases. Conferência BI × dashs na aba Método.
- **Visão geral**: «Cruzando tudo» (share × retenção, Sul, preço, sexado, calendário, Neonatos sem sêmen)
  e o quadro estado a estado (share, carteira, contas que não voltaram, Neonatos, risco).

Rodar o motor com os quatro arquivos extras (sem eles o motor faz só a parte do Power BI):

```
python3 tools/inteligencia/motor.py <PowerBI.xlsx> <Painel.html> <CRIA.html> <Integra.html> <AAAA-MM-DD> <pasta_trabalho> \
    <Colostro.html> <AltaLYTE.html> <MarketShare.html> <achados_asbia.json>
```
`MarketShare.html` = HTML-fonte do Share (usa o seedData). `achados_asbia.json` = saída do `achados_asbia.py`.
Cada cartão novo tem regra `se=` e sai da tela quando deixa de valer.

## Onde agir: microrregiões (07/12/2026)

Pedido do Fael: a inteligência tem que virar ação. `microrregioes.py` (chamado pelo `cruzamentos.py`) junta, por
microrregião do IBGE: doses de leite do mercado ASBIA e share da Alta (o `munData` do Market Share), a **folga**
(doses que a Alta ganharia com o share médio do Brasil) e a carteira do Power BI pelo município do cliente
(R$ dos dois períodos, contas que não voltaram, fazendas com Neonatos e sem sêmen, fazendas R$ 20 mil+ com chance baixa).
Na aba Mercado ASBIA (leite) aparece «Onde agir»: clique na microrregião para abrir os municípios e a lista de quem
visitar (motivo, valor, distrital, vendedor, CSV). Na Visão geral, o cartão `x-micro` resume.
Só doses por município (a ASBIA não tem R$ ali); nada estimado por proporção. Precisa de `ibge_municipios.json`
(ao lado do script ou em `/mnt/project-files/dashs-leite/plataforma/tools/`).

## Mapa de oportunidades (09/12/2026)

Pedido do Fael (proposta 7): cruzar o share ASBIA por região imediata com os clientes ativos e as carteiras, para ver
onde há mercado e pouca atuação. No topo da aba Mercado ASBIA (leite), antes de «Onde agir»:

- **Mapa** das 510 regiões imediatas do IBGE (malha da API de malhas do IBGE, simplificada em `geo_regioes_imediatas.json`;
  o `montar_html.py` injeta no lugar de `__GEO__`). Cores por classe ou pela folga de doses.
- **Classes** (`microrregioes.classe`), só onde o mercado tem o mínimo de doses da folga: pouca presença (até 5 fazendas ativas),
  share abaixo da metade do Brasil, abaixo do Brasil, igual ou acima; abaixo do mínimo, «Mercado pequeno». Régua = share do BRASIL.
- **Fazenda ativa** = cliente final ou cooperativa com compra no Departamento nos 12 meses até o fechamento (Power BI, pelo município).
- **Quem atende** = regional, distrital e vendedor do cadastro do cliente no Power BI, com o peso do R$ de 12 meses na região.
  Região sem venda: as regionais que mais vendem na mesma região intermediária.
- A tabela «Onde agir» passa a incluir também as regiões de pouca presença.

Achado de 09/12: nenhuma região com mercado relevante está sem fazenda ativa da Alta; o espaço está no share onde já se atua
(48 regiões abaixo da metade do Brasil = 66% da folga).
