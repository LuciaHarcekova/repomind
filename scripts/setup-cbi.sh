#!/bin/sh
set -eu
version=$(node src/tool-config.ts codebase-index)
venv="$PWD/.benchmark/cbi"
python3 -m venv "$venv"
"$venv/bin/python" -m pip install --only-binary=:all: "codebase-index[mcp]==$version"
"$venv/bin/python" -m pip check
# Tree-sitter downloads grammars on first use. Keep downloads outside timed runs.
HOME="$venv" XDG_CACHE_HOME="$venv" "$venv/bin/python" -c \
  'from tree_sitter_language_pack import get_parser; get_parser("typescript")'
