# Alta Prime — servidor (Apps Script)

Só código; nenhum dado comercial, cadastro, chave ou encomenda fica neste repositório.

- `Code.gs`, `Notificacoes.gs` e uma cópia de `../EmailAlta.gs` (moldura dos e-mails com a logo): Apps Script vinculado à planilha privada "Alta Prime | Base operacional privada" (Drive do Rafael, pasta "Alta Prime — Implantação privada").
- `../Prime.gs`: arquivo do Apps Script do LOGIN dos Dashs Leite. Lê a coluna `prime` da aba Acessos (Admin | Usuário | vazio) e responde ao servidor do Prime (`acao: 'prime'` no doPost do Gestao.gs).
- Tela: `alta-prime/index.html` (mesmo endereço do portal, reaproveita a sessão `leiteDashs.session`).

Liberar ou tirar acesso: só na planilha de acessos dos Dashs Leite, coluna `prime`. Vale em até 1 minuto.
Administradores Prime (coluna = Admin, ativo = SIM) recebem os e-mails de cada nova encomenda.
