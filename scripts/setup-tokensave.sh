#!/bin/sh
set -eu
if [ "$(uname -sm)" != "Darwin arm64" ]; then
  echo "This verified build requires macOS on Apple Silicon." >&2
  exit 1
fi

version=$(node src/tool-config.ts tokensave)
archive="tokensave-v$version-aarch64-macos.tar.gz"
sha=59498b8082a0af59d960bc7ddc9a74b8d75bab38d8f0e86a05cb8c89d46f7a40
mkdir -p .benchmark/tokensave
cd .benchmark/tokensave
verify() {
  printf '%s  %s\n' "$sha" "$1" | shasum -a 256 -c -
}
if [ -f "$archive" ]; then
  verify "$archive"
else
  curl -fsSL "https://github.com/tokensave-dev/tokensave-cli/releases/download/v$version/$archive" -o "$archive.part"
  verify "$archive.part"
  mv "$archive.part" "$archive"
fi

tar -xzf "$archive" tokensave
actual=$(HOME="$PWD" TOKENSAVE_TELEMETRY=off ./tokensave --version)
printf '%s\n' "$actual"
[ "$actual" = "tokensave $version" ] || { echo "Expected tokensave $version" >&2; exit 1; }
