# Dashs Leite Alta

Hub com login (código por e-mail, lista própria em planilha Google) para os dashs do Leite: Painel, CRIA, Integra, Cashback, Colostro, AltaLYTE, Mercado Neonatos e Market Share.
Os dados ficam em `data/<dash>/*.bin` (uma versão completa e uma por técnico/distrital, ver LEIA-ME.md), criptografados (AES-256-GCM). As chaves NÃO estão neste repositório: ficam nas Propriedades do Apps Script (`tools/Codigo.gs`) e só são entregues, por dash, a quem está liberado na planilha.

Atualização mensal: `python3 tools/gerar.py <pasta_htmls> . <chaves.json>` e publicar.

Cadastro ao vivo (dash CRIA; nas versões de carteira só atualiza clientes que já são da carteira): ao abrir, `hub-cria.js` busca os clientes no Alta CRIA Hub com a sessão do Hub do navegador e aplica sobre a base embutida (novos, editados e saídas). Nada do Hub fica neste repositório. O HTML do CRIA precisa manter a linha `const salesRaw=lsGet(LS.sales)||baseSales();`, que é onde o cadastro entra.
