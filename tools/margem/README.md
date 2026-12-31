# Margem de Produtos Leite (V10)

Dash de rentabilidade por nota fiscal (sêmen de leite europeu e tropical, Neonatos, Transição e Reprodução):
margem, simulação de preço, campanhas, oportunidades, parâmetros e planos de ação por área.
Entrou no portal em 21/12/2026 a partir do arquivo Rev7 do Fael (substitui o PR #96).

## Quem vê

**Gestor**, **Gestor de pasta** (Fael, 21/12) e **Coordenador(a)** ativos, com `todos` ou `margem` na coluna dashs da planilha de Acessos, e com
`MARGEM_ATIVA=SIM` nas propriedades do Apps Script do login. Administrativo, Técnico, Distrital e
Regional não recebem a chave (`escopo_` em `tools/Codigo.gs` chama `margemV10Pode_`). O cartão fica na Gestão do Leite.
A chave da Margem não fica guardada no navegador: o dash pede de novo ao servidor a cada abertura.

## Publicar um arquivo novo

O HTML tem custo, margem e nomes de clientes. Fica só na pasta privada dos HTMLs, nunca no checkout.

```bash
python3 tools/margem/ajustar.py /pasta-privada/Margem_de_Produtos_Leite_V10_*.html /pasta-privada/leite_alta_novas_versoes
tools/atualizar.sh /pasta-privada/leite_alta_novas_versoes /pasta-privada/chaves.json
```

`ajustar.py` faz as correções do pente fino de 21/12 (voltar ao portal na janela toda, data de corte no cabeçalho,
escopo na Visão geral, textos de "prévia") e sai `Leite_Alta_Margem_<AAAAMMDD>.html`. Depois, `gerar.py` cifra como
qualquer outro dash (versão `todos`). Na primeira vez, a chave nova (`DASH_KEYS_margem`) vai para o Apps Script do login.

Depois dele entra `auditoria.py` (chamado pelo próprio `ajustar.py`, com `auditoria.js` e `auditoria.css`): correções da
auditoria de 31/12/2026 (mês parcial, selo de período e cenário, pontos percentuais, busca, radares com regra, Brasil x
exterior, barra fixa, horário de Brasília). Só tela: fórmulas, registros e marcações não mudam.

## Base fiscal nova (exportação "Export" do sistema)

```bash
python3 tools/margem/atualizar_fiscal.py /pasta-privada/margem_fontes/Margem_de_Produtos_Leite_V10_Visual_Claro_Rev7.html \
  /tmp/margem_nova.html /pasta-privada/fiscal_2026.xlsx
python3 tools/margem/ajustar.py /tmp/margem_nova.html /pasta-privada/leite_alta_novas_versoes
```

Troca só os anos que vierem no arquivo; notas que já estavam guardam marcação e ligação com cliente/equipe; o relatório
mostra receita antes/depois por ano, notas novas e notas que sumiram (regras no topo do script). Em 21/12/2026, com a
exportação até 18/12: jan–nov ficaram idênticos e só dezembro mudou (notas novas e comissões que faltavam).

## Servidor (Apps Script do login dos Dashs)

`Margem.gs` fica no mesmo projeto do `Codigo.gs` e do `Gestao.gs` (rota `acao: 'margem'` no `doPost`):

- `prices`: lê a lista oficial de preços (planilha `MARGEM_V10_LISTA`, só leitura) no máximo a cada 30 min e guarda
  cada mudança na aba "Margem · Histórico de preços" da planilha da Gestão. Se a lista falhar, usa a última captura.
- `load` / `save`: parâmetros e planos de ação por área, na aba `margem` da planilha da Gestão, com revisão
  (quem salvou e quando; se outra pessoa salvou antes, pede para recarregar).
- `margemV10InstalarHistorico` cria um gatilho de hora em hora para capturar a lista. Opcional: a lista já é lida ao
  abrir o dash. Pede autorização nova (gatilhos), que só o Fael aprova.

Teste local das regras: `node tools/margem/test_servidor.js`.

## Desligar

Tirar `MARGEM_ATIVA` (ou pôr NÃO) nas propriedades do script: ninguém recebe a chave e o servidor recusa as rotas.
