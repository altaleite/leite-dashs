#!/usr/bin/env bash
# Atualização mensal num comando só, com trava de conferência (prioridade 3 da auditoria de 16/12/2026).
#
#   tools/atualizar.sh <pasta_htmls> <chaves.json> [--sem-publicar] [--aceitar painel,intel,...] [--rotacionar]
#
# 1. baixa o que está publicado (ramo dados) e tira o retrato dos números de hoje;
# 2. gera os dashs (tools/gerar.py) e a ficha 360° (tools/c360/gerar_c360.py);
# 3. confere as camadas do portal (tools/testar_camadas.js) e os números (tools/conferir_publicacao.py): tudo abre, meses fechados iguais aos de antes, CRIA/Integra/Intel
#    batem com o Painel, nenhuma carteira com cliente de fora, mesma data de corte no CRIA/Integra/Cashback;
# 4. SÓ publica (tools/dados.sh publicar) se a conferência passar. Se falhar, nada vai para o site.
#
# O relatório fica em <pasta_htmls>/conferencia_publicacao_<data>.md.
# --sem-publicar: roda tudo e para antes de publicar (ensaio).
# --aceitar: dashs em que a mudança nos meses fechados é de propósito (ex.: base revisada). Vira aviso, não falha.
# --rotacionar: troca as chaves de todos os dashs refeitos (a cada 3 meses). Sai um chaves_rotacao_<data>.gs ao lado do
#   chaves.json: colar no Apps Script do login e rodar gravarChavesNovas logo depois de publicar.
# Rodar na raiz do repositório (checkout da main). chaves.json e os HTMLs NUNCA vão ao GitHub.
set -euo pipefail
[ $# -ge 2 ] || { sed -n '2,15p' "$0"; exit 1; }
SRC=$(realpath "$1"); KEYS=$(realpath "$2"); shift 2
PUBLICAR=1; ACEITAR=""; ROT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --sem-publicar) PUBLICAR=0 ;;
    --aceitar) ACEITAR="$2"; shift ;;
    --rotacionar) ROT=--rotacionar ;;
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

echo "== 2/4 gerar os dashs e a ficha 360°"
python3 -I tools/gerar.py "$SRC" . "$KEYS" $ROT
python3 -I tools/c360/gerar_c360.py "$KEYS" .

echo "== 3/4 conferir"
if ! node tools/testar_camadas.js "$SRC"; then
  echo
  echo "NÃO PUBLICADO: alguma camada do portal falharia ao abrir um dash (tools/testar_camadas.js). O site continua com a versão anterior."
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
