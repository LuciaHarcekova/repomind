#!/bin/sh
set -eu
[ "$(uname -sm)" = "Darwin arm64" ] || { echo "Requires macOS on Apple Silicon" >&2; exit 1; }
version=0.21.0
sha=a4f70942f9283ff2327a711ccf777cfa932187503c8945067aa6a21c82bc5f3b
mkdir -p .benchmark/codegraph
cd .benchmark/codegraph
verify() {
  printf '%s  %s\n' "$sha" "$1" | shasum -a 256 -c -
}
if [ ! -f codegraph-server ] || ! verify codegraph-server; then
  curl -fsSL "https://github.com/codegraph-ai/CodeGraph/releases/download/v$version/codegraph-server-darwin-arm64" -o codegraph-server.part
  verify codegraph-server.part
  mv codegraph-server.part codegraph-server
fi
chmod +x codegraph-server
HOME="$PWD" ./codegraph-server --version
