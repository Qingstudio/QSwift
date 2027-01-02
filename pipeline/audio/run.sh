#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
VENV="$ROOT/pipeline/audio/.venv"
PY="${PY:-/opt/homebrew/bin/python3.12}"

if [[ ! -x "$PY" ]]; then
  PY="$(command -v python3.12 || command -v python3)"
fi

if [[ ! -d "$VENV" ]]; then
  echo "Creating venv at $VENV"
  "$PY" -m venv "$VENV"
fi
# shellcheck disable=SC1091
source "$VENV/bin/activate"
pip install -q -U pip
pip install -q -r "$ROOT/pipeline/audio/requirements.txt"

export PATH="/opt/homebrew/bin:$PATH"
cd "$ROOT"
python pipeline/audio/synth_challenge_100.py "$@"

# uni-app dev bundle reads src/static; keep in sync with static/audio/builtin
mkdir -p "$ROOT/src/static/audio/builtin"
rsync -a "$ROOT/static/audio/builtin/" "$ROOT/src/static/audio/builtin/"