#!/usr/bin/env bash
# Dados cifrados (data/) ficam no ramo "dados", com UM commit só (sem histórico).
# O site é montado pela automação .github/workflows/publicar-site.yml (código da main + data/ do ramo dados).
#
#   tools/dados.sh baixar     # põe em ./data o que está publicado (rodar ANTES do gerar.py / gerar_regional.py / gerar_c360.py)
#   tools/dados.sh publicar   # troca o ramo dados pelo ./data atual e dispara a publicação
#
# Rodar na raiz do repositório. Não commitar data/ na main.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
REPO=altaleite/leite-dashs
case "${1:-}" in
  baixar)
    git fetch --depth 1 origin dados
    rm -rf data
    git archive FETCH_HEAD data | tar -x
    echo "data/ = ramo dados ($(git log -1 --format='%h %ci' FETCH_HEAD)), $(find data -name '*.bin' | wc -l) arquivos .bin"
    ;;
  publicar)
    test -f data/versao.json || { echo "falta data/versao.json"; exit 1; }
    n=$(find data -name '*.bin' | wc -l); test "$n" -gt 50 || { echo "só $n .bin em data/: confira antes de publicar"; exit 1; }
    idx=$(mktemp); trap 'rm -f "$idx"' EXIT
    export GIT_INDEX_FILE="$idx"
    git read-tree --empty
    git add -f data
    tree=$(git write-tree)
    unset GIT_INDEX_FILE
    msg="Dados publicados em $(TZ=America/Sao_Paulo date '+%d/%m/%Y %H:%M') ($n arquivos .bin)"
    commit=$(git commit-tree "$tree" -m "$msg")
    git -c push.negotiate=true push --force origin "$commit:refs/heads/dados"
    echo "ramo dados = $commit"
    if command -v gh >/dev/null && gh api -X POST "repos/$REPO/actions/workflows/publicar-site.yml/dispatches" -f ref=main >/dev/null 2>&1; then
      echo "publicação disparada: https://github.com/$REPO/actions/workflows/publicar-site.yml"
    else
      echo "Dispare a publicação: https://github.com/$REPO/actions/workflows/publicar-site.yml → Run workflow (ou espere a rodada das 06h)."
    fi
    ;;
  *) sed -n '2,9p' "$0"; exit 1 ;;
esac
