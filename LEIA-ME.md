# Dashs Leite Alta — plataforma com login

Site: https://altaleite.github.io/leite-dashs/  ·  Repositório: https://github.com/altaleite/leite-dashs
Planilha de acessos: https://docs.google.com/spreadsheets/d/1uIO67lMCcfhDR80BF-7IxdIUsch-h7kLLXf6T40ZRdY/edit

## Quem vê o quê (regra do Fael, 30/11/2026)
| Perfil | Painel Leite | Alta CRIA | Alta Integra | Cashback |
|---|---|---|---|---|
| Gestor | tudo | tudo | tudo | tudo |
| Técnico | não | só os clientes dele | só os clientes dele | todos |
| Distrital | não | só os clientes dele | só os clientes dele | só os clientes dele |

Ações comerciais novas (30/11/2026, regra proposta; confirmar com o Fael):
| Perfil | Colostro | AltaLYTE | Mercado Neonatos | Market Share |
|---|---|---|---|---|
| Gestor | tudo | tudo | tudo | tudo |
| Técnico | não | não | tudo | tudo |
| Distrital | só os clientes dele | só os clientes dele | tudo | tudo |

Neonatos e Market Share são mercado por estado (sem nome de cliente): todas as carteiras recebem a mesma chave.
Colostro e AltaLYTE: `tools/recortar_vendas.py` (vendas dos demais somadas, sem cliente, vendedor, NF nem cidade; abre já filtrado no distrital).
Para valer, a coluna "dashs" da pessoa precisa ser "todos" (a lista suspensa ainda não tem os novos nomes).

"Só os clientes dele" é uma versão do dash gerada sem os outros clientes (não é filtro escondido).
As vendas dos demais clientes entram somadas como "DEMAIS CLIENTES (fora da carteira)", sem nome, para os totais de mercado ficarem certos.
Distrital também vê os clientes de mercado da região dele (aba Oportunidade).

## Planilha (aba Acessos)
email | nome | perfil | dashs | ativo | carteira — todas com lista suspensa (função configurarPlanilha).
- carteira: Técnico = nome do técnico; Distrital = nome do distrital; Gestor = vazio. Linha vermelha = falta carteira.
- ativo NÃO bloqueia na hora. Aba "Registro" mostra quem entrou e o que abriu.

## Arquivos
- `tools/Codigo.gs` = servidor de login (Apps Script da planilha), sem chaves.
- `_segredo_nao_publicar/Codigo_completo.gs` = o mesmo + função configurarChaves. É ESTE que vai colado no Apps Script. Não publicar.
- `tools/gerar.py` + `tools/recortar.py` + `tools/recortar_vendas.py` = geram as versões criptografadas a partir de leite_alta_novas_versoes/.

## Atualização mensal (Claude)
`python3 tools/gerar.py <pasta_htmls> <repo> _segredo_nao_publicar/chaves.json` e publicar. As chaves se mantêm; só muda o Apps Script se surgir técnico ou distrital novo.
Arquivos de entrada: Leite_Alta_{Painel,CRIA,Integra,Cashback,Colostro,AltaLYTE,Neonatos,MarketShare}_*.html. Dash sem arquivo novo na pasta mantém a versão publicada.
As chaves dos 4 dashs novos estão em chaves_novos.json (fora do GitHub); junte ao chaves.json antes da próxima atualização.
