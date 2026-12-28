# Dashs Leite Alta — plataforma com login

Site: https://altaleite.github.io/leite-dashs/  ·  Repositório: https://github.com/altaleite/leite-dashs
Planilha de acessos: https://docs.google.com/spreadsheets/d/1uIO67lMCcfhDR80BF-7IxdIUsch-h7kLLXf6T40ZRdY/edit


## Publicação: dados no ramo `dados` (16/12/2026)
Os arquivos cifrados (`data/`) saem da main e ficam no ramo **`dados`**, que tem sempre um commit só.
Motivo: cada atualização de CRIA, Integra e Cashback regravava ~220 MB na main e o repositório chegou a ~3 GB.
O site é montado pela automação `.github/workflows/publicar-site.yml` (código da main + `data/` do ramo `dados`).
Configuração: Settings → Pages → Source = **GitHub Actions**.

Atualização mensal: **um comando só, com trava de conferência** (17/12/2026):

    tools/atualizar.sh <pasta_htmls> <chaves.json>            # baixa, gera, confere e só publica se bater
    tools/atualizar.sh <pasta_htmls> <chaves.json> --sem-publicar   # ensaio: para antes de publicar

A pasta deve ter **só os HTMLs novos** do mês (o gerar.py pega o mais recente de cada dash que estiver nela; um
HTML velho da Inteligência, por exemplo, voltaria o dash para 90,32 — a trava pega, mas é melhor não pôr).
A conferência (`tools/conferir_publicacao.py`) para tudo se: alguma versão não abre com a chave; algum mês já
fechado mudou em Painel, CRIA, Integra, Cashback, Colostro, AltaLYTE ou no total da Inteligência; CRIA, Integra ou
Inteligência não batem com o Painel (com o informado à mão de `tools/conferencia/manual.json`, que tem que ser o
mesmo do `notas-dados.js`); alguma carteira de técnico/distrital/regional tem cliente de fora; CRIA, Integra e
Cashback não têm a mesma última venda. Mudança de propósito num mês fechado (base revisada):
`--aceitar painel,cria,...`. O relatório fica em `<pasta_htmls>/conferencia_publicacao_<data>.md`.

**Saiu alguém da equipe (Fael, 23/12/2026): trocar as chaves de todos os dashs.**

1. Planilha de Acessos: ativo = NÃO na linha da pessoa (corta a entrada na hora).
2. `python3 -I tools/trocar_chaves.py trocar <chaves.json> --tirar "T:Nome Completo"` (o `--tirar` só se ela tinha versão
   de carteira). Recifra o que está publicado, sem mudar conteúdo, espera o site e só então o servidor passa para as
   chaves novas. Ninguém precisa entrar de novo nem colar nada no Apps Script. Ninguém publica dados enquanto roda.
3. Levar `tools/regionais_publicadas.json` para a main (PR), se mudou.
4. Uma hora depois: `python3 -I tools/trocar_chaves.py limpar <chaves.json>` tira do site os arquivos com chave antiga.
   Deu problema antes disso? `desfazer` volta às chaves de antes.

Servidor: `tools/TrocaChaves.gs`. Teste: `python3 tools/testar_trocar_chaves.py`. Se o próprio chaves.json vazar, use o
`--rotacionar` abaixo, que sorteia chaves sem relação com as antigas.

Sessão (23/12/2026): as chamadas ao login vão por POST, com a sessão no corpo (`LeiteAuth.pedirComSessao`); nunca pôr
email, código ou token no endereço. O GET antigo para de responder em 26/12/2026; só `?action=saude` continua.

Troca de chaves (a cada 3 meses, prioridade 4 da auditoria): `tools/atualizar.sh <pasta> <chaves.json> --rotacionar`.
Todo dash refeito ganha chave e arquivo novos em todas as versões; sai `chaves_rotacao_<data>.gs` ao lado do chaves.json
(NUNCA publicar). Logo depois de publicar: colar esse arquivo no Apps Script do login e rodar `gravarChavesNovas` (só
troca as entradas novas; o resto do DASH_KEYS_* fica). Os .bin velhos ficam no site até a próxima atualização, então
ninguém fica sem abrir no meio; a Ficha 360° volta quando a função rodar. Quem guardou o arquivo velho perde o acesso a
ele na atualização seguinte (o ramo `dados` não tem histórico).

Passo a passo antigo (regional nova, Metas, ou rodar um dash só):
1. `tools/dados.sh baixar` (põe em `data/` o que está no ar; o gerar.py preserva as regionais a partir daqui)
2. rodar `gerar.py` / `gerar_regional.py` / `gerar_c360.py` como sempre
3. `python3 -I tools/conferir_publicacao.py conferir ...` (ver o topo do arquivo) e só então
4. `tools/dados.sh publicar` (troca o ramo `dados` e dispara a publicação)
Mudança de código (js/html/gestao) continua por PR na main. **Não commitar `data/` na main.**

## CRIA, Integra e Cashback sem "Atualizar dados" e "Baixar arquivo" (17/12/2026)
Prioridade 4 da auditoria: o portal (`somente-leitura.js`, parte "PORTAS") esconde os menus "Atualizar dados"
(importar base, cadastro, touros no navegador) e "Baixar arquivo" (HTML mestre/equipe com a base inteira) e os avisos
"gere o arquivo em Baixar arquivo", para todo perfil. O resto continua: Salvar alteração, PDF da página, calculadora.
Dados novos só pela publicação (`tools/atualizar.sh`); cadastro só pelo Hub.

## Alta Integra: cadastro no Hub (17/12/2026)
Prioridade 4 da auditoria: tudo de cliente no Alta CRIA Hub, com a chave «Alta CRIA | Alta Integra» no topo.
- Hub (repo cadastro-alta-cria): abas `Integra` e `IntegraFotos` na planilha do Hub; ficha, logo e stakeholding do
  Integra editados só lá (técnico: a própria carteira; ACESSO_TODOS: tudo, inclusive situação ativo/prospecto/saída).
- Login (`tools/Codigo.gs`): ação `hub_integra` lê essas abas, corta pela carteira (ajNaCarteira_ do Ajustes.gs) e
  devolve no formato do dash. `ajustes.js` usa isso no lugar do cadastro salvo no Ajustes e deixa o cadastro do dash
  só leitura (aviso aponta para o Hub). Hub vazio ou fora do ar: segue o cadastro do Ajustes, como antes.
- Carga única (`tools/Ajustes.gs`, op `hub_carga`): a primeira vez que alguém da gestão abre o Integra com a aba
  `Integra` do Hub vazia, o dash manda a lista que mostra (ativos, prospectos, saídas). Não roda de novo.

## Quem vê o quê (regra do Fael, 30/11/2026)
| Perfil | Painel Leite | Alta CRIA | Alta Integra | Cashback |
|---|---|---|---|---|
| Gestor | tudo | tudo | tudo | tudo |
| Técnico | não | só os clientes dele | só os clientes dele | todos |
| Distrital | não | só os clientes dele | só os clientes dele | só os clientes dele |

Ações comerciais (regra do Fael, 02/12/2026; vale mais que a de 30/11):
| Perfil | Colostro | AltaLYTE | Mercado Neonatos | Market Share | Equipe Leite |
|---|---|---|---|---|---|
| Gestor | tudo | tudo | tudo | tudo | lê e edita |
| Técnico | não | não | não | não | não |
| Distrital | só os clientes dele | só os clientes dele | tudo | tudo | só lê |
| Regional | só a regional | só a regional | não | não | não |

Funções novas (Fael, 04/12/2026), na coluna perfil:
| Perfil | O que vê |
|---|---|
| Gestor (e Gerente) | tudo |
| Coordenador(a) | tudo (igual ao Gestor) |
| Gestor de pasta | todos os dashs; na Gestão do Leite, tudo menos Balanço 2026 e Avaliação dos encontros técnicos |
| Administrativo | o mesmo do Técnico (CRIA/Integra só a carteira, se tiver; Cashback todo) + Painel Executivo e Market Share. Da Gestão do Leite, só Ações técnicas 2027 (14/12/2026);  (desde 06/12/2026) sem Inteligência de Mercado |

Inteligência de Mercado (Fael, 06/12/2026): só Gestor, Gestor de pasta e Coordenador(a). É o lugar único da inteligência (inclusive os achados ASBIA).
Para Administrativo, a coluna "dashs" fica "todos" (o perfil é que limita).

Neonatos e Market Share são mercado por estado (sem nome de cliente): distrital recebe a versão completa.
Colostro e AltaLYTE: `tools/recortar_vendas.py` (só as vendas da carteira; o filtro de distrital ou de regional fica travado nela). Mesma regra do CRIA/Integra/Cashback: nunca cliente de outra carteira.
Quem decide é o `escopo_` do `tools/Codigo.gs`. A coluna "dashs" de Distrital e Regional fica "todos" (o perfil é que limita).

Só leitura (Fael, 02/12/2026): Painel Executivo, Colostro, AltaLYTE, Mercado Neonatos e Market Share abrem no portal sem
exportar, baixar HTML/dados, carregar/atualizar dados, imprimir ou restaurar, para qualquer perfil (`somente-leitura.js`,
aplicado pelo `dash.html`). O motor do budget do Painel mostra os números mas não deixa mudar, e esses dashs não usam
nada salvo no navegador: todo mundo vê a versão publicada. Dados novos: o Fael manda pelo chat e o Claude publica.

"Só os clientes dele" é uma versão do dash gerada sem os outros clientes (não é filtro escondido).
Desde 23/12/2026 (Fael) nada de outra carteira vai no arquivo de distrital e regional, nem somado: a linha "DEMAIS CLIENTES (fora da carteira)" saiu, e no CRIA/Integra/Cashback os totais "da empresa" viraram totais da carteira. `tools/conferir_publicacao.py` barra a publicação se aparecer.
A data de corte e os anos do filtro continuam os da base inteira.
Distrital também vê os clientes de mercado da região dele (aba Oportunidade).

Carteira por regional (02/12/2026): perfil Regional com a carteira = nome da regional (ex.: RS TAPEJARA, do Felipe Secco).
Vê CRIA, Integra e Cashback só com os clientes daquela regional (coluna regional + clientes de mercado da regional). Lista em `tools/regionais.txt`. Regional nova: `python3 tools/gerar_regional.py <chaves.json> "RS IJUI"` (parte da versão publicada, sem os HTMLs de origem) e colar o adicionar_chaves_regionais.gs que sai ao lado do chaves.json.
A lista da coluna carteira muda conforme o perfil (tools/Carteiras.gs, arquivo à parte no Apps Script: onEdit + aplicarListasCarteira).

## Salvar alteração (vale para todos) — 04/12/2026
Pedido do Fael: o que se muda à mão num dash não fica mais só no navegador. Quem pode editar
(Gestor, Gerente, Coordenador(a)) clica em **Salvar alteração** no topo do dash; o servidor de login grava
e todo mundo que abrir o dash já vê. Os demais só veem (no Painel podem simular o phasing sem salvar).
| Dash | O que é salvo |
|---|---|
| Painel Executivo | phasing do Budget 2027 (motor de phasing) |
| Alta CRIA | % de budget, regras e tabelas do cashback, quantidade de VIPs |
| Alta Integra | % de budget, regras e tabelas do cashback, cadastro de clientes (salva sozinho) |
| Cashback 2026 | % de budget, regras e tabelas do cashback, junção de clientes |
- Portal: `ajustes.js` (aplicado pelo `dash.html`). Servidor: `tools/Ajustes.gs` (arquivo "Ajustes" no Apps Script do login), chamado pelo doPost do `Gestao.gs` (acao `ajustes`).
- Dados: aba "Ajustes dos dashs" da planilha de acessos (criada sozinha) e histórico em "Ajustes (histórico)". Valor `null` apaga e volta ao publicado.
- Só vai para o servidor o que mudou na tela (ou estava mudado no navegador e ainda não foi salvo), para não congelar o que vem nas atualizações mensais.
- Junção de clientes do Cashback tem nome de cliente: só vai para quem recebe a versão completa.
- Alta CRIA: cadastro de cliente não é salvo aqui; o dono é o Alta CRIA Hub (cliente novo só pelo formulário).
- Alta Integra (08/12/2026): o Integra não tem Hub nem formulário, o cadastro é do próprio dash. Gestor, Gerente e Coordenação mudam a ficha, tiram do projeto, incluem de volta e mexem em prospectos e saídas; cada alteração vai sozinha para o servidor (chave `cadastro`, só o que mudou, por cliente) e vale para todos. Quem tem versão de carteira recebe só os clientes da carteira (mesma regra do recortar.py). Técnico (15/12/2026): muda a ficha, a logo e o stakeholding dos clientes da própria carteira (salva sozinho; o servidor só aceita fichas de clientes do programa que são da carteira dele antes e depois da alteração e junta com o que os outros salvaram). Tirar do projeto, saídas, prospectos e cliente novo seguem com a gestão. Os demais perfis só consultam o cadastro. Ao gerar um Integra novo, o que está salvo no servidor continua valendo por cima das listas publicadas.
- Painel: `PHASING_2027_OFICIAL` (painel_layout.py --phasing) continua opcional; o phasing salvo no servidor vale mais.
- Colostro, AltaLYTE, Neonatos, Market Share e o motor de drivers do Painel seguem só leitura (regra de 02/12): dados novos chegam pela atualização.

Aviso ao sair (07/12/2026): quem pode salvar vê o botão ficar laranja ("● Salvar alteração") quando há
alteração não salva; fechar a aba, recarregar ou voltar ao Início pergunta antes (ajustes.js, beforeunload).
Na Gestão do Leite o mesmo aviso vale para os formulários (gestao/navegacao.js); busca e filtros não contam.

## Dashs conversando entre si (07/12/2026)
- Metas de Colostro e AltaLYTE = Budget do Painel Executivo, sempre. Toda vez que o Painel mudar (planilha nova
  de Finanças) ou vier base nova de Colostro/AltaLYTE:
  1. `NODE_PATH=$(npm root -g) node tools/painel/metas_do_painel.js <painel.html> metas.json`
  2. `python3 -I tools/metas_colyte.py metas.json <colostro.html> <altalyte.html> <colostro_novo.html> <altalyte_novo.html>`
     (grava DB.metas 2026 e DB.metas_2027 nos dois dashs)
- Base nova de Colostro/AltaLYTE também entra no Painel: `python3 -I tools/painel/painel_colyte.py <painel.html>
  <colostro.html> <altalyte.html> <painel_novo.html>`. O Painel segue com o realizado do Power BI; nas áreas Neonatos
  e Departamento aparece se os meses fechados conferem com a base do sistema e o mês em andamento (parcial).
- Depois, gerar.py só com Painel, Colostro e AltaLYTE numa pasta temporária.

## Planilha (aba Acessos)
email | nome | perfil | dashs | ativo | carteira — todas com lista suspensa (função configurarPlanilha).
- carteira: Técnico = nome do técnico; Distrital = nome do distrital; Gestor = vazio. Linha vermelha = falta carteira.
- ativo NÃO bloqueia na hora. Aba "Registro" mostra quem entrou e o que abriu.

## Arquivos
- `tools/Codigo.gs` = servidor de login (Apps Script da planilha), sem chaves.
- `_segredo_nao_publicar/Codigo_completo.gs` = o mesmo + função configurarChaves. É ESTE que vai colado no Apps Script. Não publicar.
- `tools/gerar.py` + `tools/recortar.py` + `tools/recortar_vendas.py` = geram as versões criptografadas a partir de leite_alta_novas_versoes/.

## Atualização mensal (Claude)
Desde 17/12/2026: `tools/atualizar.sh <pasta_htmls> _segredo_nao_publicar/chaves.json` faz tudo abaixo e só publica se a conferência bater (ver «Publicação» no topo).
`python3 tools/gerar.py <pasta_htmls> <repo> _segredo_nao_publicar/chaves.json` e publicar. As chaves se mantêm; só muda o Apps Script se surgir técnico ou distrital novo.
Depois do gerar.py, rode `python3 -I tools/c360/gerar_c360.py _segredo_nao_publicar/chaves.json .` (Ficha 360°, abaixo).
Arquivos de entrada: Leite_Alta_{Painel,CRIA,Integra,Cashback,Colostro,AltaLYTE,Neonatos,MarketShare}_*.html. Dash sem arquivo novo na pasta mantém a versão publicada.
As chaves dos 4 dashs novos estão em chaves_novos.json (fora do GitHub); junte ao chaves.json antes da próxima atualização.

Lista de clientes do Alta CRIA Hub (busca do Novo cliente): antes do gerar.py, rode
`python3 -I tools/base_clientes_hub.py <PowerBI.xlsx> <zip_distritais_novo.zip> [zip_antigo.zip] <pasta_htmls>/base_clientes_alta.csv`.
O gerar.py criptografa em `data/hub/<id>.bin` com a chave `hub > clientes` do chaves.json (fixa). O Hub lê esse arquivo sozinho; ninguém precisa importar nada.

## Gestão do Leite (ferramentas que vieram do GPT, 30/11/2026)
Equipe Leite, Planejamento 2027, Balanço 2026 e Viagem México 2027. Regra do Fael: **só gestor** lê e edita; técnico e regional não veem.
Distrital (02/12/2026): só LÊ a Equipe Leite (cartões e organograma; sem editar, foto, excluir nem backup). Servidor: `ehDistrital_` no Gestao.gs; tela: bloco "só leitura" no `gestao/equipe-extra.js`.
Os dois formulários são públicos só para enviar resposta: `formularios/balanco-2026.html` e `formularios/mexico-2027.html`.
- Telas: `gestao/*.html` + `formularios/*.html`, geradas por `node tools/gestao/gerar_paginas.mjs <zip>/modulos .` a partir dos Workers do GPT (mesmo visual). Não levam nenhum dado; o gerador falha se achar e-mail ou telefone no HTML.
- `gestao/ponte.js`: as telas chamam `fetch('/api/...')` como no GPT; a ponte manda para o Apps Script do login (POST) com a sessão do portal.
- Servidor: `tools/gestao/Gestao.gs` = arquivo "Gestao" no mesmo Apps Script do login (usa sessaoValida_, registrar_, json_). Confere perfil Gestor/Gerente a cada pedido.
- Dados: planilha "Alta Leite · Gestão (dados) — não compartilhar", criada por `configurarGestao()`, uma aba por ferramenta (chave | valor JSON | atualizado). Nunca no GitHub.
- Importação do backup do GPT: `node tools/gestao/gerar_importacao.mjs <zip> importar.gs` (sai com dados pessoais: fica fora do GitHub). Rodar `importarDadosGPT` uma vez; pode rodar de novo com backup mais novo (atualiza pelo ID, não duplica). Conferido em 30/11: 19 profissionais, 53 propostas (46 ativas, 7 excluídas), 23 respostas de balanço, 0 da viagem.
- Cada tela tem "Baixar backup JSON" (mesmo formato do GPT).
- Extras do portal: `gestao/navegacao.js` (barra do topo com "Voltar ao início" e as 4 ferramentas) e `gestao/equipe-extra.js` (excluir pessoa e organograma visual). Pessoa excluída fica guardada na planilha com `deletedAt`, mas some da tela; quem lidera alguém não pode ser excluído antes de trocar a liderança da equipe dele.
- Fotos da equipe: `foto` (JPEG 160px em base64, até 45 mil caracteres) no registro da pessoa, rota `POST /api/team/foto`. Botão "Trazer fotos do Hub" copia as fotos do Alta CRIA Hub (ação `list_equipe`, sessão de admin do Hub no navegador) para quem ainda não tem foto, casando por e-mail ou nome.

### Ações técnicas 2027 (14/12/2026, no lugar do Trello "Programas e Serviços Leite")
Quadro da equipe técnica: `gestao/tecnicas.html` (mesmo layout e lógica do Ações e eventos 2027) + servidor `tools/gestao/Tecnicas.gs` (arquivo "Tecnicas" no Apps Script do login; o Gestao.gs encaminha o módulo `tecnicas`). Dados na aba `tecnicas` da planilha da Gestão (chave `acoes/<id>`).
- Veem: Gestor, Coordenador(a), Gestor de pasta, Administrativo e Técnico (Técnico/Administrativo só veem este cartão da Gestão no portal). Distrital e Regional não.
- Editam (Fael, 14/12): cada um as ações em que é responsável (ou que criou); quem é dono só de um item muda status/observação do item; gestores tudo. Atualizações (comentários): todos. Excluir: gestores e quem criou.
- Visão principal = Quadro por status (arrastar o cartão muda o status). Toda troca de status da ação ou de item grava quem e quando (campo `historico`); "Não iniciada" = em A fazer com prazo em até 7 dias.
- Importação do Trello: rota `POST /api/importar` (só gestor), não duplica (campo `trello` = id do card).

## Market Share ASBIA (Leite e Corte, 03/12/2026)
Ao abrir, a pessoa escolhe Leite ou Corte (dá para trocar no filtro «Mercado»). Mesmas análises nos dois: mapa, folga, raças, estados.
Faturamento e preço médio por raça só da Alta (VALUE_S da base «TOTAL SEM PS - ALTA», 2026, só Brasil): a ASBIA só tem doses, então não há market share por faturamento nem preço da concorrência.
Atualizar com a planilha Comparativo ASBIA × Alta nova (fora do GitHub, em dashs-leite/plataforma/tools/ nos arquivos do projeto):
`python3 -I montar_dados_share.py <Comparativo.xlsx> dados.json` e `python3 -I patch_share.py <html_publicado_decifrado> dados.json Leite_Alta_MarketShare_AAAAMMDD.html` (o patch só vale para o HTML antigo; num HTML já ampliado, troque só o bloco seedData pelo dados.json). Depois `tools/gerar.py` como sempre.

Faturamento (04/12/2026): medida «Doses / Faturamento (R$)» e quadro de preço Alta × concorrência por raça. Mercado = INDEX ASBIA (cache «Faturamento CF», só até set/26); Alta = Power BI no mesmo período (escolha do Fael). Atualizar:
`python3 -I montar_faturamento_share.py dados.json <INDEX.xlsx> <Comparativo_jan_out.xlsx (aba PARAM)> --alta-pbi <Power BI.xlsx> dados_fat.json` (scripts em dashs-leite/plataforma/tools/ nos arquivos do projeto) e trocar o bloco seedData.

## Mercado Neonatos: doses ASBIA mês a mês (04/12/2026)
- As doses ASBIA do Neonatos vêm do INDEX ASBIA out/2026, mês a mês (jan/25 a out/26): a mesma base do Market Share. Saiu a interpolação por sazonalidade (nenhum mês é estimado).
- Os acumulados jan–set e jan–out de 2025 e 2026 são os mesmos do Market Share, estado a estado.
- Scripts (nos arquivos do projeto): `tools/mensal_asbia.py` (lê o INDEX) e `tools/patch_neonatos_asbia_mensal.py`.
## Market Share ASBIA: Leite e Corte separados (04/12/2026)
- Ao entrar, a pessoa escolhe Leite ou Corte numa tela sem números. Dentro do dash só aparece o mercado escolhido (sem filtro de Mercado, sem números, raças, mapa ou tabela do outro).
- Para trocar, o botão «Trocar mercado» volta à tela de escolha.
- Script: `tools/patch_share_separa.py` (nos arquivos do projeto).

## Market Share ASBIA: medida «Preço médio» (04/12/2026)
- Terceira opção na Medida (Doses · Faturamento (R$) · Preço médio). Mostra preço Alta × concorrência por raça e por estado (clique no estado filtra as raças), KPIs e a tabela de preço.
- Mesma base do faturamento: mercado = INDEX ASBIA (jan–set/26), Alta = Power BI no mesmo período. Concorrência = mercado − Alta. A tabela de preço agora fica só nessa medida.
- Script: `tools/patch_share_preco.py` (nos arquivos do projeto).

## Market Share ASBIA: aba «Inteligência de mercado» (04/12/2026; mudou-se para a Inteligência de Mercado em 06/12/2026)
- **06/12/2026:** os achados ASBIA saíram do Market Share (achData = null, o dash abre direto no «Explorar market share») e viraram a aba «Mercado ASBIA» do dash Inteligência de Mercado (`tools/inteligencia/cruzamentos.py`). O `achados_asbia.py` continua gerando o mesmo achados.json: agora ele entra no motor da Inteligência, não no Share.
- Ao escolher Leite ou Corte, o dash abre na aba «Inteligência de mercado»: achados de sêmen prontos (número, por que importa, o que fazer, como foi medido). A aba «Explorar market share» é o dash de antes.
- Leite: 8 achados; Corte: 7. Só números do INDEX ASBIA e das vendas da Alta (mesmas bases do Market Share + Power BI para mês a mês, município e origem). Nada estimado.
- Atualizar (scripts nos arquivos do projeto, `tools/`): `extrai.py <INDEX.xlsx> <dir>` (lê o INDEX), `muni.py` (casa municípios ASBIA × Power BI), `achados_asbia.py <dados_fat.json> <mensal.json> <muni_alta.json> <PowerBI> achados.json` e `patch_share_achados.py <html> achados.json <saida>` (troca só o bloco achData se já existir).

## Market Share ASBIA: visão por município (04/12/2026)
- No «Explorar market share», o botão «Visão: Estado | Município» troca para o share por município (busca, filtro de estado, raça e tipo de sêmen, jan–out/26 × jan–out/25, folga).
- Só em doses: a ASBIA não publica faturamento nem preço por município (só por estado). Com Faturamento ou Preço médio, o botão Município fica desligado e o dash avisa.
- Mercado = INDEX ASBIA (cache municipal mês a mês). Alta 2026 = a mesma base do mapa (TOTAL SEM PS - ALTA), pelo código IBGE; Alta 2025 = Power BI casado pelo nome (o Comparativo de 2025 é só por estado).
- Script: `tools/montar_municipios_share.py <dados.json> <INDEX.xlsx> <Comparativo.xlsx> <PowerBI> municipios.json` e `tools/patch_share_municipio.py <html> municipios.json <saida>`. O cartão de municípios da aba Inteligência usa o mesmo municipios.json.

## Market Share ASBIA: microrregiões (04/12/2026)
- O botão de visão passa a ser «Estado | Microrregião | Município». Microrregião = divisão oficial do IBGE, pelo código IBGE do município (tabela de localidades do IBGE: servicodados.ibge.gov.br/api/v1/localidades/municipios).
- Só em doses, como o município. Boa Esperança do Norte (MT), criado depois da última revisão das microrregiões, aparece sozinho, sem microrregião.
- `tools/montar_municipios_share.py` recebe agora o JSON do IBGE antes da saída.

## Painel Executivo: organização e motor de phasing (04/12/2026)
- Menu **Ver** em ordem: Departamento → Áreas (Sêmen, Europeu, Tropical, Neonatos, R&T, Precisão) → Budget 2027 (Phasing do Budget 2027) → Finanças e conciliação (Dairy Brazil com abas Aprovado/Real/Diferença, Conciliação, LATAM).
- Todas as áreas com a mesma sequência de abas: Visão executiva · 2025 · Budget 2026 · 2026 real + forecast · Comparativo · Budget 2027 · Motor de crescimento (Neonatos + Estoque/DOH). A aba "Phasing mensal" repetida saiu (o Budget 2026 mês a mês, que só existia nela, virou a aba "Budget 2026").
- **Phasing do Budget 2027**: % de cada mês por linha (sêmen primeiro). Partida = publicado ou distribuição de 2026 (realizado jan–nov do Power BI + forecast de dez). Mexeu num mês, os outros se ajustam na mesma proporção (mês mexido fica travado). Total anual fixo; doses e R$ pelo mesmo %. É simulação: funciona no portal mesmo com o Painel só de leitura, mas nada é salvo. Opção "Mostrar a simulação no Painel todo" vale só na tela de quem marcou.
- Para publicar um phasing: o Fael manda os % (botão "Copiar os % para enviar") e o Claude roda
  `python3 tools/painel/painel_layout.py <Painel_origem.html> <Leite_Alta_Painel_AAAAMMDD.html> --phasing pcts.json`
  (pcts.json = {"eu_conv": [12 frações], ...}; ids das linhas em tools/painel/phasing.js) e depois o `gerar.py`.
- Painel novo vindo de outra fonte: rodar `painel_layout.py` sem `--phasing` para pôr a organização (pode rodar de novo, troca o bloco antigo).
- Phasing oficial gravado fica também em `dashs-leite/plataforma/phasing/phasing_oficial_2027.json` (pasta do projeto). Rodar o `painel_layout.py` de novo SEM `--phasing` volta ao phasing original: passe sempre o JSON vigente, se existir.

## Conferência dos números (06/12/2026)
Tela só de leitura no Painel: menu Ver › Visão geral › **Conferência dos números**. Mostra:
Power BI bruto × Painel (11 linhas de produto, mês a mês, recalculadas do arquivo com regras próprias, sem usar o código do Painel),
meses zerados ou com queda forte, deck × Painel, dashs CRIA/Integra/Cashback × Painel e os 6 números para alguém do negócio conferir antes de apresentar.
A cada atualização (Power BI, Painel ou deck novo):
1. `python3 tools/conferencia/conferencia.py <PowerBI.xlsx> <Painel.html> <deck.pptx> <pasta_htmls> <saida> --corte AAAA-MM-DD` → `conferencia.json` + `conferencia.md`
2. `python3 tools/conferencia/painel_conferencia.py <Painel.html> <saida>/conferencia.json <Leite_Alta_Painel_AAAAMMDD.html>` (depois do `painel_layout.py`), e o `gerar.py`.
3. Deck: `python3 tools/conferencia/slide_conferencia.py <deck.pptx> <saida>/conferencia.json <deck_novo.pptx>` (2 slides de anexo ocultos no fim; troca os anteriores).
Diferença já entendida vai no dicionário `EXPLICADAS` do conferencia.py (volta a aparecer se o valor mudar).

## Filtro único no CRIA e no Integra — 08/12/2026
Pedido do Fael: um filtro só, no topo, valendo para todas as abas. `filtro-unico.js` (aplicado pelo `dash.html` ao abrir,
depois do `clientes-extra.js`) mostra o filtro do topo em Clientes cadastrados, Prospectos, Budget e Novos clientes e tira
os filtros próprios dessas abas (Técnico, Gerente distrital, Regional, "Todos os técnicos"). Ficam as buscas por nome e o
Ordenar por. Budget passa a seguir o filtro do topo; Novos clientes segue Distrital e Regional do topo. Sem filtro, os números
são os mesmos de antes; carteiras e acessos não mudam.

## Ficha 360° do cliente — 09/12/2026
Pedido do Fael: tudo de um cliente numa tela só (`ficha.html`, card "Ficha 360° do cliente" no início).
Mostra compras mês a mês 2026 × 2025, mix por linha de produto, Cow Watch (assinatura e equipamentos),
Colostro e AltaLYTE, cashback gerado, Alta CRIA (cadastro ao vivo do Hub) e Alta Integra, produtos que
mais comprou, contatos e oportunidades (sem compra há +90 dias, queda, linha que parou, sem Cow Watch/
Colostro/AltaLYTE, pouco sexado). Botões: copiar resumo (WhatsApp), copiar link (`ficha.html#c=NOME`), imprimir/PDF.
- Dados: `data/c360/<dash>/<id>.bin` = resumo por cliente de CADA versão publicada de CRIA, Integra, Cashback,
  Colostro e AltaLYTE, cifrado com a MESMA chave da versão (AAD `c360/<dash>`). Quem recebe a chave de uma versão
  recebe o resumo dela e só dela: carteira e perfis valem sozinhos (técnico só a carteira e sem Colostro/AltaLYTE,
  distrital/regional só a carteira). Nada muda no Apps Script.
- Gerar: `python3 -I tools/c360/gerar_c360.py <chaves.json> <repo>` depois do `gerar.py` (uns 50 s). Usa
  `tools/c360/extrair.js` (Node), que roda a classificação de produto do próprio dash, então os números batem.
- Cashback do resumo: % da regra do dash Cashback sobre as compras da janela (padrão 5%, mar–jul, sem Cow Watch e VAS);
  se houver regra salva no servidor ("Salvar alteração" do Cashback), a ficha usa a salva.
- Clientes com mais de um nome no cadastro do CRIA/Integra (nome2, nome3) são somados numa ficha só.


## Sincronização de metas 2027 entre Painel, Colostro e AltaLYTE (10/12/2026)

- Fonte gerencial privada: registro `painel / phasing_2027` em Ajustes dos dashs. Nenhum valor comercial novo é colocado no repositório.
- O portal consulta o ajuste de cada produto ao abrir. O Apps Script verifica a sessão e o escopo do próprio dash; Colostro recebe somente seus percentuais e SOS Beef, AltaLYTE somente seus percentuais e eventual meta anual. Os dois endpoints são somente leitura. Quem já tem acesso ao Painel usa a leitura autorizada do Painel como compatibilidade enquanto o Apps Script não for reimplantado. Outros perfis veem aviso explícito de base publicada se a consulta falhar.
- **Implantação necessária**: atualizar o arquivo Ajustes do Apps Script vinculado à planilha de acessos com `tools/Ajustes.gs` e criar nova versão da implantação web existente, mantendo URL, sessão e permissões atuais. Não criar acesso público à planilha.
- O ajuste é aplicado exclusivamente em `DB.metas_2027`; realizado e `DB.metas` (2026) permanecem iguais. Colostro preserva os totais anuais da base publicada e redistribui R$ e kg por formato; AltaLYTE aplica revisão anual se houver. Se o HTML não contiver metas 2027, avisa e não inventa dados.
- A geração mensal continua obrigatória quando Finanças ou as bases mudam: extrair o Budget do Painel e gerar ambas as versões em conjunto, com `metas_colyte.py` (que agora guarda totais anuais sem arredondamento em `DB.metas_2027_anuais`). As versões antigas usam os totais mensais publicados; a próxima geração elimina a diferença potencial de arredondamento.
- Antes de considerar a publicação validada, comparar os 12 meses e o ano de cada formato e do AltaLYTE com o Painel autenticado, em todos os perfis aplicáveis. O Budget oficial de Finanças é referência independente, não sobrescrever com revisão gerencial. CRIA, Integra e Cashback mantêm budgets de carteira.


## Abas Budget 2027 dos produtos (10/12/2026)

- AltaLYTE e Colostro recebem a aba Budget 2027 pelo portal, dentro do HTML autenticado. Nenhum dado comercial novo no GitHub. Metas corporativas, independentes do filtro de carteira; Colostro possui seleção própria de embalagem/SOS.
- A aba mostra faturamento, volume, preço médio, phasing mensal e trimestral, comparativos e realizado até o corte quando a versão for completa. Não compara vendas regionais com uma meta nacional. Dados ausentes aparecem como traço, nunca previsão inventada.
- A geração mensal agora incorpora também `DB.real_forecast_2026`, lido de `a2026` do Painel; arquivos publicados antes dessa geração exibem Budget 2026 e realizado até o corte, sem inventar forecast. Não exige mudança adicional no Apps Script para a interface.


### Referência comparativa 2026 (10/12/2026)

Se `DB.real_forecast_2026` não estiver incorporado, a aba Budget 2027 pode usar a referência privada `phasing_2027.ref2026`, extraída do Painel com data explícita. O servidor retorna apenas `products[<dash autorizado>]`; a série incorporada pelo gerador tem prioridade. Não modifica vendas nem Budget 2026 e não representa realizado atualizado. O reset do phasing apaga também essa referência de contingência; a geração regular continua sendo a fonte preferencial. Para distribuir a referência a usuários sem acesso ao Painel, reimplantar `tools/Ajustes.gs` na implantação existente. Gestores já autorizados ao Painel usam o caminho de compatibilidade enquanto isso.

## Metas 2027 por carteira e resumo semanal — 09/12/2026
Pedido do Fael: meta 2027 até o cliente, técnico e distrital, com acompanhamento mês a mês, ranking e e-mail semanal.
- Regra da meta (Fael, 09/12/2026): o Budget 2027 de cada produto (Painel) se divide entre os clientes com o mesmo
  percentual. Meta do cliente = o que ele comprou do produto no período base × (Budget 2027 ÷ venda total do produto
  no período base). Meta do técnico/distrital = soma dos clientes da carteira. Mês a mês = phasing oficial do Budget.
  Meta é sempre do cliente (uma só), nunca "do CRIA" ou "do Integra".
- Produtos: Europeu conv./sexado, Tropical conv./sexado (Power BI, regra do Painel), Colostro + SOS Beef e Alta LYTE
  (relatório do sistema, sem doação).
- Fonte do dash: `python3 tools/metas/gerar_metas.py --bi ... --corte AAAA-MM-DD ...` gera Leite_Alta_Metas_*.html;
  o `tools/gerar.py` cifra a versão completa (Gestor, Gestor de pasta, Coordenador(a)) e uma por técnico ('T:nome') e
  distrital (só a carteira e a própria posição no ranking) e grava `data/metas/resumo.bin` para o e-mail.
- E-mail: `tools/ResumoSemanal.gs` (arquivo "ResumoSemanal" no Apps Script do login). Chave RESUMO_KEY nas
  propriedades do script. `enviarResumoTeste` manda 3 exemplos só para o dono; `instalarGatilhoResumo` liga toda
  segunda às 7h. Regional ainda não recebe.

## Leite no celular (09/12/2026)
`celular.html` + `celular.js`: versão enxuta para o técnico no campo (Fael aprovou a proposta 9). Abas Início, Clientes, Cashback e Cadastro.
- Cashback: o portal baixa o MESMO .bin do Cashback que a pessoa já recebe (com as regras salvas no servidor, `ajustes.js`),
  roda o dash num quadro escondido e lê o resultado que ele mesmo calcula (`cashD`). Os números são exatamente os do dash.
- Clientes: cashback + cadastro do Alta CRIA Hub (`hub-cria.js`, ação `hub_cria`, já na carteira) + lista publicada do Integra
  (`BASE_CLIENTS` da versão que a pessoa recebe). "Minha carteira" do técnico = clientes com o nome dele no Hub ou no Integra
  (o Cashback não tem técnico: desde 26/12/2026 nenhum dash mostra vendedor, ver `tools/sem_vendedor.py`). Técnico pode trocar para "Todos" (Cashback completo, regra de 07/12).
- Cadastro: cliente novo só pelo formulário (link, WhatsApp, copiar); atalho para as fichas do Hub (`#ficha=ID` abre direto a ficha). Registro de visitas fica fora daqui (outro projeto do Fael, 09/12).
- Nada novo é publicado: o resultado fica só na aba do navegador (sessionStorage, 30 min). Registro de uso: tela `celular` no painel de Acessos.
- Se o Cashback for regerado com outro código e `cashD`/`cashDias` mudarem de nome, a tela avisa "Não consegui abrir o Cashback".

## Cartões e filtros iguais (21/12/2026)

Os 11 dashs usam um desenho só, em `padrao-alta.js` (bloco "CARTÕES E FILTROS IGUAIS"), aplicado ao abrir. Não precisa regerar nada.

- Ordem da tela: cabeçalho azul, abas, filtros, conteúdo.
- Cartão de número: branco, faixa de cima na cor do dash, rótulo em maiúsculas, número de até 24px, apoio de 12px.
- Filtro: rótulo em cima, campo de 32px, colunas da mesma largura e botão "Limpar".
- Dash novo: incluir as classes dele nas listas `KPI`, `KPI_ROTULO`, `KPI_NUMERO` e `ROTULO_FILTRO`, e um bloco em `MOLDURA`.
- Na Margem entra só este CSS; as outras camadas continuam fora dela.
- Gestão do Leite e Ficha 360° usam o mesmo cartão por `padrao-alta.css`.

## Tabelas e botões iguais (21/12/2026)

Mesma ideia, no bloco "TABELAS E BOTÕES IGUAIS" de `padrao-alta.js`: cabeçalho de tabela azul-claro em maiúsculas, total no mesmo tom, linhas de 13px; botões em pílula (principal azul, comum branco, pequeno para PNG/Excel e linhas de tabela). Botão novo: incluir a classe em BTN_PRINCIPAL, BTN_COMUM ou BTN_PEQUENO. Tabela muito larga: incluir em DENSA, que mantém o respiro próprio.
Gestão do Leite e Ficha 360° seguem o mesmo desenho por `padrao-alta.css` (nos formulários respondidos por fora, só as tabelas). O Alta Prime tem o visual no fim do `<style>` de `alta-prime/index.html`; o dourado fica só como detalhe.

## Layout 10: data dos dados, gráficos e botão "Salvar alteração" (22/12/2026)
- **"Dados até dd/mm/aaaa"** fica na barra do topo, embaixo do nome do dash (e da Ficha 360°). `dados-ate.js` lê a data da frase que o próprio dash mostra; não há data escrita no código. Dash novo: pôr a frase em `TEXTO`. Se a frase mudar e não for achada, a linha some e o console avisa.
- **Gráficos** (`graficos()` em `padrao-alta.js`): ano atual azul, ano anterior cinza, meta/budget roxo, produto com a cor dele; legenda em cima (rosca embaixo); eixo "R$ 500 mil" / "R$ 2 mi". Só aparência, os valores não mudam. No Integra, laranja vira azul-petróleo.
- **Salvar alteração**: pílula como as outras; fica âmbar (classe `pendente`, posta por `ajustes.js`) enquanto há alteração não salva.
- O botão flutuante "← Dashs Leite" do `auth.js` não aparece em tela que já tem a pílula `#voltar` no topo.

- 23/12/2026: Cashback OCULTO sozinho a partir de 26/12/2026, 00h de Brasília (pedido do Fael; o resgate vale até 25/12). Some do portal, do link direto, das abas do CRIA e do Integra, da Ficha 360°, da versão celular e dos textos do Painel. É só ocultar: data/cashback, chaves, regras salvas e scripts continuam, e **a atualização mensal deve seguir gerando o Cashback** (a versão celular lê dali as compras dos clientes).
  - Para voltar: em `dashs.js`, `CASHBACK_ATE = null` (ou outra data) e publicar.
  - Para ver antes como fica: abrir o portal com `?semcash=1` (vale só para aquela aba do navegador).
  - Onde: `dashs.js` (data e liberação), `sem-cashback.js` (abas e textos dentro dos dashs), `ficha.html`, `celular.js`, `ajustes.js`, `gestao/acessos.html`.
- 23/12/2026: dash Metas OCULTO a pedido do Fael (entrada "metas" comentada no CATALOGO do dashs.js; some do portal, do celular e do link direto). Arquivos data/metas, chaves no Apps Script e scripts continuam. Resumo semanal segue desligado.

## Guia do Alta CRIA (23/12/2026)
`guia-alta-cria/`: página pública com regras, agenda 2027, coleta e contatos, cópia corrigida do guia feito no ChatGPT (sem link para o formulário de cadastro, de propósito). As datas são as da aba Agenda do Hub: mudou lá, mudar aqui também. O `#regras` abre direto na aba de regras. A página é pública e vai para clientes: só entram os eventos gerais.
- Portal com "ação desconhecida" (24/12/2026): o Google às vezes entrega o pedido vazio ao servidor de login. O `auth.js` (função `pedir`) repete até 3 vezes e, se não der, trata como falha de rede, sem encerrar a sessão. Mudou o `auth.js`: atualizar o `?v=` (8 primeiros do md5) em todas as telas.
