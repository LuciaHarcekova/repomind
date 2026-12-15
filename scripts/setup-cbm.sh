#!/bin/sh
set -eu
if [ "$(uname -sm)" != "Darwin arm64" ]; then
  echo "This verified build requires macOS on Apple Silicon." >&2
  exit 1
fi
version=$(node src/tool-config.ts codebase-memory)
archive=codebase-memory-mcp-darwin-arm64.tar.gz
sha=c4ec889c02b6d002173090ac12edd4e4070186b09375650bdf42336be63093ba
mkdir -p .benchmark/cbm
cd .benchmark
if [ ! -f "$archive" ]; then
  curl -fsSL "https://github.com/DeusData/codebase-memory-mcp/releases/download/v$version/$archive" -o "$archive.part"
  mv "$archive.part" "$archive"
fi
printf '%s  %s\n' "$sha" "$archive" | shasum -a 256 -c -
tar -xzf "$archive" -C cbm codebase-memory-mcp
HOME="$PWD/cbm" cbm/codebase-memory-mcp --version
