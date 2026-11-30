# Dashs Leite Alta

Hub com login (código por e-mail, lista própria em planilha Google) para os dashs do Leite: Painel, CRIA, Integra e Cashback.
Os dados ficam em `data/*.bin`, criptografados (AES-256-GCM). As chaves NÃO estão neste repositório: ficam nas Propriedades do Apps Script (`tools/Codigo.gs`) e só são entregues, por dash, a quem está liberado na planilha.

Atualização mensal: `python3 tools/criptografar.py <pasta_htmls> . <chaves.json>` e publicar.
