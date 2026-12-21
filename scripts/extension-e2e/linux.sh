#!/usr/bin/env bash
# Runs npm scripts in the Linux image CI uses, on a clean copy of the checkout.
# Needs Docker. Screenshot baselines written inside are copied back.
#
#   scripts/extension-e2e/linux.sh test:extension-visual
#   scripts/extension-e2e/linux.sh "test:extension-visual -- --update"
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
# Keep in step with the container image in .github/workflows/ci.yml.
image=mcr.microsoft.com/playwright:v1.63.0-noble
mkdir -p "$root/artifacts/linux" "$root/scripts/extension-e2e/baselines"

# Four CPUs, as on a GitHub runner: otherwise every test runner inside starts a
# worker for each CPU of this machine and Docker runs out of memory.
docker run --rm --init --ipc=host --platform linux/amd64 --cpuset-cpus=0-3 \
    -e CI=true -e HOME=/root ${FIREFOX_VERSION:+-e FIREFOX_VERSION=$FIREFOX_VERSION} \
    -v "$root:/src:ro" \
    -v "$root/artifacts/linux:/out" \
    -v "$root/scripts/extension-e2e/baselines:/baselines" \
    -v react-devtools-npm-cache:/root/.npm \
    "$image" bash /src/scripts/extension-e2e/linux-inner.sh "$@"
