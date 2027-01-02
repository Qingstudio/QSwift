#!/usr/bin/env bash
# 重建音标课堂 48 音标提示音 + 全部例词的美/英双口音内置音频与 manifest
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
export PATH="/opt/homebrew/bin:$PATH"
cd "$ROOT"

python pipeline/audio/synth_phonetics.py "$@"
python pipeline/audio/verify_phonetics.py

# uni-app dev bundle reads src/static; keep both accents in sync
rsync -a --delete "$ROOT/static/audio/builtin/" "$ROOT/src/static/audio/builtin/"
