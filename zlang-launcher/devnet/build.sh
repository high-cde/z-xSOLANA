#!/bin/bash
set -e
cd "$(dirname "$0")"
rm -rf out && mkdir -p out
npx esbuild src/core.js src/launch.js --bundle --splitting --format=esm --minify --platform=browser --target=es2020 --outdir=out --define:process.env.NODE_ENV='"production"' --define:global=globalThis --inject:src/shim.js --alias:util=./src/util-stub.js --legal-comments=none
echo "{\"type\":\"module\"}" > out/package.json; ls -la out
