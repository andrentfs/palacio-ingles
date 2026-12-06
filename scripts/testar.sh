#!/usr/bin/env bash
# Roda todos os testes. Precisa de Node 18+ e de Python 3 com pytest e playwright
# (pip install pytest playwright && python3 -m playwright install chromium).
# Nada disso vai para o site: são ferramentas só de desenvolvimento (ADR 0001).
set -euo pipefail
cd "$(dirname "$0")/.."
echo "== unitários (node --test)"
TZ=America/Sao_Paulo node --test tests/unit/*.test.js
echo "== conteúdo e navegador (pytest + Playwright)"
python3 -m pytest
