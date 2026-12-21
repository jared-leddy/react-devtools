#!/usr/bin/env bash
# Installs the Firefox release the Linux runs are pinned to, into /opt/firefox.
# Run as root in the Playwright image.
set -euo pipefail

version=162.0.2
sha256=3d49013a713e8b3d17782bfc691fc1990f8a29b95c6548b6916b9c7a15106a31
archive=/tmp/firefox.tar.xz

apt-get update -qq
apt-get install -qq -y xz-utils >/dev/null
curl -sSfL -o "$archive" \
    "https://ftp.mozilla.org/pub/firefox/releases/$version/linux-x86_64/en-US/firefox-$version.tar.xz"
echo "$sha256  $archive" | sha256sum --check --quiet
tar -xJf "$archive" -C /opt
rm "$archive"
/opt/firefox/firefox --version
