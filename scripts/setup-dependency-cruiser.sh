#!/bin/sh
set -eu
version=18.9.1
dir=.benchmark/dependency-cruiser
npm install --prefix "$dir" --ignore-scripts --no-audit --no-fund --save-exact "dependency-cruiser@$version"
actual=$("$dir/node_modules/.bin/depcruise" --version)
echo "Dependency Cruiser $actual"
[ "$actual" = "$version" ]
