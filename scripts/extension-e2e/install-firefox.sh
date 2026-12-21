#!/usr/bin/env bash
# Installs a pinned Firefox into /opt/firefox. Run as root in the Playwright image.
#
#   FIREFOX_VERSION=140.17.0esr bash install-firefox.sh
#
# The default is the release the Linux runs are pinned to. The other versions
# are the oldest and newest builds the support range in
# docs/recovery/FIREFOX_SIGNING.md was tested on.
set -euo pipefail

version="${FIREFOX_VERSION:-162.0.2}"
case "$version" in
128.14.0esr) ext=bz2 sha256=f497aa512bebd0b1e4fc64f9bc4f487219bcb597d1ad37aaa7ca92112792aeab ;;
140.17.0esr) ext=xz sha256=86d049070ad80b74d8e674793e22d28923b4a7a1da06b4d65402f91c67a10314 ;;
153.9.0esr) ext=xz sha256=59d3245692ab4522bac50a8fe06d55e5783f95fe0bae9416bc93b113d3d8bc99 ;;
162.0.2) ext=xz sha256=3d49013a713e8b3d17782bfc691fc1990f8a29b95c6548b6916b9c7a15106a31 ;;
*)
    echo "No pinned checksum for Firefox $version" >&2
    exit 1
    ;;
esac
archive="/tmp/firefox.tar.$ext"

apt-get update -qq
apt-get install -qq -y xz-utils bzip2 >/dev/null
curl -sSfL -o "$archive" \
    "https://ftp.mozilla.org/pub/firefox/releases/$version/linux-x86_64/en-US/firefox-$version.tar.$ext"
echo "$sha256  $archive" | sha256sum --check --quiet
tar -xf "$archive" -C /opt
rm "$archive"
/opt/firefox/firefox --version
