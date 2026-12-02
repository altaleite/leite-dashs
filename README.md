# Dashs Leite Alta

Hub com login (código por e-mail, lista própria em planilha Google) para os dashs do Leite: Painel, CRIA, Integra, Cashback, Colostro, AltaLYTE, Mercado Neonatos e Market Share.
Os dados ficam em `data/<dash>/*.bin` (uma versão completa e uma por técnico/distrital, ver LEIA-ME.md), criptografados (AES-256-GCM). As chaves NÃO estão neste repositório: ficam nas Propriedades do Apps Script (`tools/Codigo.gs`) e só são entregues, por dash, a quem está liberado na planilha.

Atualização mensal: `python3 tools/gerar.py <pasta_htmls> . <chaves.json>` e publicar.

Cadastro ao vivo (dash CRIA, só leitura): o Alta CRIA Hub é o único lugar onde o cadastro muda. Ao abrir o CRIA, `hub-cria.js` pede a lista ao servidor de login (`tools/Codigo.gs`, ação `hub_cria`), que lê a aba Clientes da planilha do Hub e entrega só a carteira de quem abriu (Gestor, Técnico, Distrital e Regional). No dash: novos entram, dados do Hub valem, Saída vai para Saídas, Excluído/Candidato e quem não está mais no Hub saem. VIP, ficha, saída e stakeholders não se editam no dash. Sem a ação no servidor, cai no caminho antigo (sessão do Hub no navegador). O HTML do CRIA precisa ter a linha `const salesRaw=...baseSales();` do carregamento, que é onde o cadastro entra. Nada do Hub fica neste repositório.
