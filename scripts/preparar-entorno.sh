#!/usr/bin/env bash
# Prepara el entorno de trabajo de vants-arena: lo usan Codex (script de instalación del entorno),
# Claude Code en la nube y cualquier máquina local. Se puede repetir sin problema.
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci

# Playwright no es dependencia del proyecto (igual que en .github/workflows/pruebas.yml):
# se instala sin tocar package.json.
npm install --no-save playwright@1.63.0

# Chromium solo se descarga si esta versión de Playwright no lo encuentra ya instalado.
if ! node -e "const fs=require('fs');process.exit(fs.existsSync(require('playwright').chromium.executablePath())?0:1)"; then
  npx playwright install --with-deps chromium
fi

echo "Entorno listo. Pruebas: npm test (todas) · npm run test:worker (sin navegador)"
