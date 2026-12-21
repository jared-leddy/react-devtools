#!/usr/bin/env bash
# The half of linux.sh that runs inside the container.
set -euo pipefail

mkdir /work
tar -C /src --exclude=node_modules --exclude=dist --exclude=.turbo \
    --exclude=.next --exclude=artifacts --exclude=coverage -cf - . |
    tar -C /work -xf -
cd /work

bash scripts/extension-e2e/install-firefox.sh
export FIREFOX_EXECUTABLE_PATH=/opt/firefox/firefox
npm install --global "$(node -p "require('./package.json').packageManager")"
npm install --no-audit --no-fund
npm run build
npm run extensions:package -- --skip-build
# As in CI: the suites load what a store would receive.
export REACT_DEVTOOLS_STORE_BUILD=1

failed=0
for script in "$@"; do
    echo "=== $script"
    # shellcheck disable=SC2086 # a script may carry its own arguments
    if xvfb-run --auto-servernum npm run $script; then
        echo "=== passed: $script"
    else
        echo "=== FAILED: $script"
        failed=1
    fi
done

rm -rf /out/extension-*
cp -r artifacts/extension-* /out/ 2>/dev/null || true
if [ -d scripts/extension-e2e/baselines ]; then
    cp -r scripts/extension-e2e/baselines/. /baselines/
fi
exit "$failed"
