#!/usr/bin/env bash
# Atualização mensal num comando só, com trava de conferência (prioridade 3 da auditoria de 16/12/2026).
#
#   tools/atualizar.sh <pasta_htmls> <chaves.json> [--sem-publicar] [--aceitar painel,intel,...] [--rotacionar]
#                      [--intel <PowerBI.xlsx> <AAAA-MM-DD fechamento> <achados_asbia.json>]
#                      [--margem <exportacao_fiscal.xlsx>] [--sem-hub]
#
# 1. baixa o que está publicado (ramo dados) e tira o retrato dos números de hoje;
# 1c. lê no Hub o técnico de cada cliente do CRIA e do Integra e troca só esse campo nos HTMLs da pasta e na Inteligência
#    (tools/tecnicos_hub.py; sem lista à parte). Se o Hub não responder, para. O que veio fica em <pasta>/tecnicos_hub.json,
#    que é o --hub do tools/metas/gerar_metas.py;
# 2. com --intel (no fechamento do mês), refaz a Inteligência de Mercado (tools/inteligencia/motor.py + montar_html.py)
#    a partir dos HTMLs mais novos da pasta; o motor para se o realizado não bater com o Painel;
#    gera os dashs (tools/gerar.py), a ficha 360° (tools/c360/gerar_c360.py) e a base do Novos clientes do
#    Hub do Integra (tools/entradas_hub.py, sempre que houver Integra novo, para a lista não ficar velha);
# 3. abre cada tela de cada dash (tools/testar_telas.js), confere as camadas do portal (tools/testar_camadas.js), as configurações dos servidores (tools/conferir_servidores.py) e os números (tools/conferir_publicacao.py): tudo abre, meses fechados iguais aos de antes, CRIA/Integra/Intel
#    batem com o Painel, nenhuma carteira com cliente de fora, mesma data de corte no CRIA/Integra/Cashback;
# 4. SÓ publica (tools/dados.sh publicar) se a conferência passar. Se falhar, nada vai para o site.
#
# O relatório fica em <pasta_htmls>/conferencia_publicacao_<data>.md.
# --sem-publicar: roda tudo e para antes de publicar (ensaio).
# --aceitar: dashs em que a mudança nos meses fechados é de propósito (ex.: base revisada). Vira aviso, não falha.
# --rotacionar: troca as chaves de todos os dashs refeitos (a cada 3 meses). Sai um chaves_rotacao_<data>.gs ao lado do
#   chaves.json: colar no Apps Script do login e rodar gravarChavesNovas logo depois de publicar.
# --sem-hub: segue com os técnicos que já estão nos HTMLs (só se o Hub estiver fora do ar e a publicação não puder esperar).
# --intel: só no fechamento do mês. Sem ele, a Inteligência fica como está (ela usa só meses fechados).
# --margem: exportação fiscal nova ("Export") da Margem de Produtos Leite. Parte da base mais nova em
#   <pasta_htmls>/../margem_fontes (Margem_base_AAAAMMDD.html; na 1ª vez, o Rev7 original), troca os anos do arquivo
#   (tools/margem/atualizar_fiscal.py: marcações antigas mantidas, triagem só nas notas novas; para se sumirem notas
#   antigas), guarda a base nova lá e gera o Leite_Alta_Margem_<data>.html na pasta (tools/margem/ajustar.py).
# Rodar na raiz do repositório (checkout da main). chaves.json e os HTMLs NUNCA vão ao GitHub.
set -euo pipefail
[ $# -ge 2 ] || { sed -n '2,33p' "$0"; exit 1; }
SRC=$(realpath "$1"); KEYS=$(realpath "$2"); shift 2
PUBLICAR=1; ACEITAR=""; ROT=""; INTEL_PB=""; INTEL_FECH=""; INTEL_ASBIA=""; MARGEM_XLSX=""; SEM_HUB=0
while [ $# -gt 0 ]; do
  case "$1" in
    --sem-publicar) PUBLICAR=0 ;;
    --sem-hub) SEM_HUB=1 ;;
    --aceitar) ACEITAR="$2"; shift ;;
    --rotacionar) ROT=--rotacionar ;;
    --intel) [ $# -ge 4 ] || { echo "--intel precisa de: PowerBI.xlsx AAAA-MM-DD achados_asbia.json"; exit 1; }
             INTEL_PB=$(realpath "$2"); INTEL_FECH="$3"; INTEL_ASBIA=$(realpath "$4"); shift 3
             [[ "$INTEL_FECH" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "--intel: fechamento tem que ser AAAA-MM-DD"; exit 1; } ;;
    --margem) [ $# -ge 2 ] || { echo "--margem precisa da exportação fiscal (.xlsx)"; exit 1; }
              MARGEM_XLSX=$(realpath "$2"); shift ;;
    *) echo "opção desconhecida: $1"; exit 1 ;;
  esac
  shift
done
cd "$(git rev-parse --show-toplevel)"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
REL="$SRC/conferencia_publicacao_$(TZ=America/Sao_Paulo date +%Y%m%d_%H%M).md"

echo "== 1/4 baixar o que está publicado"
tools/dados.sh baixar
python3 -I tools/conferir_publicacao.py retrato "$KEYS" . "$TMP/antes.json"

# HTML-fonte mais novo de cada dash na pasta (o mesmo que o gerar.py usa)
ult() { ls "$SRC"/Leite_Alta_"$1"_*.html 2>/dev/null | sort | tail -1; }

if [ "$SEM_HUB" = 0 ]; then
  echo "== 1c/4 técnicos do CRIA e do Integra direto do Hub"
  # com --intel a Inteligência é refeita logo abaixo, já a partir destes HTMLs
  python3 -I tools/tecnicos_hub.py "$SRC" "$KEYS" --site . --guardar "$SRC/tecnicos_hub.json" $([ -n "$INTEL_PB" ] || echo --intel) \
    || { echo "NÃO PUBLICADO: não deu para trazer os técnicos do Hub (mensagem acima). Tente de novo ou use --sem-hub."; exit 1; }
else
  echo "== 1c/4 AVISO: --sem-hub, os técnicos são os que já estavam nos HTMLs"
fi

if [ -n "$INTEL_PB" ]; then
  echo "== 2/4 refazer a Inteligência de Mercado (fechamento $INTEL_FECH)"
  for n in Painel CRIA Integra Colostro AltaLYTE MarketShare; do
    [ -n "$(ult $n)" ] || { echo "NÃO PUBLICADO: falta Leite_Alta_${n}_*.html na pasta para refazer a Inteligência."; exit 1; }
  done
  W="$TMP/intel"; mkdir -p "$W"
  python3 -I tools/inteligencia/motor.py "$INTEL_PB" "$(ult Painel)" "$(ult CRIA)" "$(ult Integra)" "$INTEL_FECH" "$W" \
    "$(ult Colostro)" "$(ult AltaLYTE)" "$(ult MarketShare)" "$INTEL_ASBIA"
  DIA=$(TZ=America/Sao_Paulo date +%Y%m%d); SUF=""
  for s in "" b c d e f g h; do [ -e "$SRC/Leite_Alta_Inteligencia_$DIA$s.html" ] || { SUF=$s; break; }; done
  INTEL_HTML="$SRC/Leite_Alta_Inteligencia_$DIA$SUF.html"
  python3 -I tools/inteligencia/montar_html.py "$W/intel_dados.json" "$W/intel.html"
  # Valores informados à mão sem cliente (Cow Watch assinatura, MyDC, Dairy Comp): sem isso a Inteligência fica
  # R$ 0,51 mi abaixo do Painel e a conferência barra (foi o que aconteceu na regeração de 09/12).
  python3 -I tools/conferencia/patch_intel_manual.py "$W/intel.html" "$INTEL_HTML" tools/conferencia/manual.json
  [ "$(ult Inteligencia)" = "$INTEL_HTML" ] || { echo "NÃO PUBLICADO: a Inteligência nova não é a mais nova da pasta ($(ult Inteligencia))."; exit 1; }
fi

if [ -n "$MARGEM_XLSX" ]; then
  echo "== 1b/4 Margem de Produtos Leite: base fiscal nova"
  MF="$SRC/../margem_fontes"
  BASE=$(ls "$MF"/Margem_base_*.html 2>/dev/null | sort | tail -1 || true)
  [ -n "$BASE" ] || BASE=$(ls "$MF"/Margem_de_Produtos_Leite_V10_*Rev7*.html 2>/dev/null | sort | tail -1 || true)
  [ -n "$BASE" ] || { echo "NÃO PUBLICADO: não achei a base da Margem em $MF (Margem_base_*.html ou o Rev7 original)."; exit 1; }
  echo "  base: $(basename "$BASE")"
  python3 -I tools/margem/atualizar_fiscal.py "$BASE" "$TMP/margem_base.html" "$MARGEM_XLSX" \
    || { echo "NÃO PUBLICADO: a base fiscal nova da Margem não passou (mensagem acima)."; exit 1; }
  ASOF=$(python3 -I -c 'import re,sys,json;t=open(sys.argv[1],encoding="utf8").read();print(json.loads(re.search(r"(?m)^const M=(\{.*\});$",t).group(1))["meta"]["asof"].replace("-",""))' "$TMP/margem_base.html")
  ( umask 077; cp "$TMP/margem_base.html" "$MF/Margem_base_$ASOF.html" )
  python3 -I tools/margem/ajustar.py "$MF/Margem_base_$ASOF.html" "$SRC"
fi

echo "== 1d/4 tirar o vendedor (só regional e distrital, decisão do Fael de 26/12/2026)"
python3 -I tools/sem_vendedor.py "$SRC" || { echo "NÃO PUBLICADO: não deu para tirar o vendedor de algum dash (mensagem acima)."; exit 1; }

echo "== 2/4 gerar os dashs, a ficha 360° e o Novos clientes do Hub"
echo "Fontes desta rodada:"; for n in Painel CRIA Integra Cashback Colostro AltaLYTE Neonatos MarketShare Inteligencia Metas Margem; do echo "  $n: $(basename "$(ult $n)" 2>/dev/null)"; done
python3 -I tools/gerar.py "$SRC" . "$KEYS" $ROT
python3 -I tools/c360/gerar_c360.py "$KEYS" .
# Novos clientes do Hub do Integra: sai do Integra recém-gerado (mesma conta do dash). Sem isso a lista fica velha.
if [ -n "$(ult Integra)" ]; then
  python3 -I tools/entradas_hub.py "$SRC" "$KEYS" . || { echo "NÃO PUBLICADO: o Novos clientes do Hub não foi gerado (tools/entradas_hub.py)."; exit 1; }
fi

echo "== 3/4 conferir"
if ! node tools/testar_camadas.js "$SRC"; then
  echo
  echo "NÃO PUBLICADO: alguma camada do portal falharia ao abrir um dash (tools/testar_camadas.js). O site continua com a versão anterior."
  exit 1
fi
if ! node tools/testar_telas.js "$SRC"; then
  echo
  echo "NÃO PUBLICADO: alguma tela de dash dá erro ou mostra NaN/undefined (tools/testar_telas.js, lista acima). O site continua com a versão anterior."
  exit 1
fi
if ! python3 -I tools/conferir_servidores.py "$KEYS" $ROT; then
  echo
  echo "NÃO PUBLICADO: falta configuração num servidor (lista acima; o que é cada uma: tools/CONFIGURACOES.md). O site continua com a versão anterior."
  exit 1
fi
if ! python3 -I tools/conferir_publicacao.py conferir "$KEYS" . "$TMP/antes.json" \
      --manual tools/conferencia/manual.json --relatorio "$REL" ${ACEITAR:+--aceitar "$ACEITAR"}; then
  echo
  echo "NÃO PUBLICADO: a conferência falhou (relatório em $REL). O site continua com a versão anterior."
  exit 1
fi

if [ "$PUBLICAR" = 0 ]; then
  echo "== 4/4 ensaio (--sem-publicar): conferência ok, nada foi publicado. Relatório: $REL"
  exit 0
fi
echo "== 4/4 publicar"
tools/dados.sh publicar
echo "Publicado. Relatório da conferência: $REL"
if [ -n "$ROT" ]; then
  echo "TROCA DE CHAVES: cole agora no Apps Script do login o chaves_rotacao_*.gs mais novo (pasta do chaves.json) e rode gravarChavesNovas."
  echo "Até rodar, todo mundo continua abrindo a versão anterior (os arquivos velhos ficam no site até a próxima atualização)."
else
  echo "Lembrete: colar o DASH_KEYS no Apps Script do login só se o gerar.py criou chave nova (versão nova)."
fi
