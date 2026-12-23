# Conferência: servidores x GitHub

Todo dia, às 6h20, o GitHub confere se o código que está rodando em cada servidor do Apps Script é o mesmo do
repositório (`.github/workflows/conferir-servidores.yml`, que roda `tools/conferir_codigo.js`). Resultado e lista das
diferenças: [Actions > Conferir servidores](https://github.com/altaleite/leite-dashs/actions/workflows/conferir-servidores.yml).
Se der diferença, ou se um servidor não responder, o Hub manda um e-mail por dia ao Rafael, depois das 8h.

| Servidor | Arquivos no GitHub |
|---|---|
| Login dos Dashs e Gestão | `tools/*.gs`, `tools/gestao/`, `tools/margem/` |
| Alta Prime | `tools/alta-prime/`, mais `EmailAlta.gs` e `Conferencia.gs` de `tools/` |
| Hub | cadastro-alta-cria, `hub/apps-script/` |
| Envio dos lembretes (conta altacriabr) | `LembretesEnvio.gs`, `EmailCria.gs` e `Conferencia.gs` de `hub/apps-script/` |
| Formulário de cadastro | `formulario/apps-script/Code.gs`, mais `EmailCria.gs` e `Conferencia.gs` do Hub |

A lista exata está em `SERVIDORES`, no `tools/conferir_codigo.js`.

## Como funciona

Cada projeto tem o `Conferencia.gs`, igual em todos. Com `?conferencia=1` no endereço, o servidor responde o nome e um
hash de cada função e variável. O GitHub passa os `.gs` do repositório pela mesma conta e compara. Não usa senha.
O envio dos lembretes não tem endereço: ele anota o código dele na fila, a cada 10 minutos, e o Hub repassa. Se o envio
parar por 3 horas, a conferência também acusa.

## Ao mexer num servidor

1. Leve a mudança para o GitHub (main).
2. Cole no editor e publique uma versão nova na implantação que já existe.
3. Rode `node tools/conferir_codigo.js <pasta do cadastro-alta-cria>`, ou Actions > Conferir servidores > Run workflow.

Arquivo `.gs` novo entra também em `SERVIDORES`. Variável nova com dado privado (e-mail, id, chave) entra em
`CONFERENCIA_PRIVADAS_`, no `Conferencia.gs` dos dois repositórios e de todos os servidores.

## O que não confere

- O conteúdo das variáveis privadas, que no GitHub ficam vazias. Aparecem como "privada".
- Comentários fora de funções, o `appsscript.json` (permissões) e as propriedades do script. Destas, as obrigatórias
  são conferidas por `tools/conferir_servidores.py`.
- `PublicacaoRegional.gs` (automação de regionais, não ligada) e `margemV10InstalarHistorico` (gatilho opcional da Margem)
  estão no GitHub e ficam fora do servidor de propósito. Ao ligar um deles, tire a exceção do `conferir_codigo.js`.
- Função que só existe no servidor sai como aviso e não reprova.
- Projetos sem cópia no GitHub: Questionário Alta CRIA, lista de touros e Plataforma Azul.
