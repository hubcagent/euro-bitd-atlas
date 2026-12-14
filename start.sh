#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

echo "=== Euro-BITD & Energy Atlas — Démarrage complet ==="

# 1. Environnement virtuel Python & dépendances backend
if [ ! -d "$BACKEND_DIR/.venv" ]; then
  echo "[1/4] Création de l'environnement virtuel Python..."
  python3 -m venv "$BACKEND_DIR/.venv" 2>/dev/null || python -m venv "$BACKEND_DIR/.venv"
fi

if [ -f "$BACKEND_DIR/.venv/Scripts/activate" ]; then
  # Windows Git Bash
  # shellcheck disable=SC1091
  source "$BACKEND_DIR/.venv/Scripts/activate"
else
  # Linux / macOS
  # shellcheck disable=SC1091
  source "$BACKEND_DIR/.venv/bin/activate"
fi

echo "[2/4] Installation des dépendances backend..."
pip install --quiet -r "$BACKEND_DIR/requirements.txt"

# 2. Dépendances frontend
echo "[3/4] Installation des dépendances frontend..."
cd "$FRONTEND_DIR"
if [ ! -d "node_modules" ]; then
  npm install
fi

# 3. Lancement parallèle Backend FastAPI + Frontend Vite
echo "[4/4] Lancement de l'API FastAPI (port 8000) et du Frontend Vite (port 5173)..."

cleanup() {
  echo ""
  echo "Arrêt des services..."
  kill "${BACKEND_PID:-}" "${FRONTEND_PID:-}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

cd "$BACKEND_DIR"
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

cd "$FRONTEND_DIR"
npm run dev &
FRONTEND_PID=$!

echo ""
echo "Application prête :"
echo "  - Interface Web : http://localhost:5173"
echo "  - API Backend   : http://localhost:8000"
echo "  - Swagger Docs  : http://localhost:8000/docs"
echo ""

wait
