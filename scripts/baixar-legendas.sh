#!/usr/bin/env bash
# Baixa as legendas em inglês (manuais ou automáticas) de cada vídeo listado em data/semana-XX.json.
# Uso: ./scripts/baixar-legendas.sh data/semana-01.json
# Requer: yt-dlp e jq. As legendas vão para legendas/<id>.en.srt e servem de base
# para gerar os exercícios "com base no vídeo" (exemplos reais do professor).
set -euo pipefail
arquivo="${1:-data/semana-01.json}"
mkdir -p legendas
jq -r '.dias[].aulas[].video.id' "$arquivo" | while read -r id; do
  echo ">> $id"
  yt-dlp --skip-download --write-subs --write-auto-subs --sub-langs "en.*,en" \
    --convert-subs srt -o "legendas/%(id)s.%(ext)s" "https://www.youtube.com/watch?v=${id}" || echo "   sem legenda para $id"
done
echo "Pronto. Mande a pasta legendas/ para o Claude gerar as perguntas de cada aula."
