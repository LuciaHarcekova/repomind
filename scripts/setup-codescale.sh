#!/bin/sh
set -eu
[ "$(uname -sm)" = "Darwin arm64" ] || { echo "Requires macOS on Apple Silicon" >&2; exit 1; }
rev=be019f25f081fd7a44ede302cd274e4bc89689ed
mkdir -p .benchmark/codescale
cd .benchmark/codescale
archive=go1.27.5.darwin-arm64.tar.gz
if [ ! -f "$archive" ]; then
  curl -fsSL "https://go.dev/dl/$archive" -o "$archive.part"
  mv "$archive.part" "$archive"
fi
echo "fc3e42ad253316ca380b8c79650e5949a2070035240bcba14020400eef19d2b0  $archive" | shasum -a 256 -c -
tar -xzf "$archive"
export GOPATH="$PWD/gopath" GOCACHE="$PWD/cache" GOBIN="$PWD" GOTOOLCHAIN=local
go/bin/go install "github.com/syphon1c/code-scale-mcp/cmd/code-scale-mcp@$rev"
go/bin/go version -m ./code-scale-mcp | grep "github.com/syphon1c/code-scale-mcp.*$(echo "$rev" | cut -c1-12)"
