#!/bin/sh
set -eu
# StarQuant/codegraph-mcp documents the upstream npm distribution.
version=1.4.1
dir=.benchmark/codegraph-mcp
npm install --prefix "$dir" --ignore-scripts --no-audit --no-fund --save-exact "@colbymchenry/codegraph@$version"
actual=$(HOME="$PWD/$dir" "$dir/node_modules/.bin/codegraph" --version)
echo "CodeGraph MCP $actual"
[ "$actual" = "$version" ]
