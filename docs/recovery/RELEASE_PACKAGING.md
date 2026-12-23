# R35: reproducible and licensed release packaging

## License

`LICENSE` is MIT (Copyright (c) 2026 Jared Ledbetter). Every `package.json` said
`UNLICENSED`, which contradicted it. They now say `MIT`, and a test fails if the
root, Chrome or Firefox manifest disagrees with `LICENSE`. Each store build
carries `LICENSE`.

If the owner wants a different license, change `LICENSE` and the `license` fields together; the Vue
DevTools code the interface is ported from is MIT, so MIT-compatible terms are required for that part.

## Third-party notices

`THIRD_PARTY_NOTICES.txt` in each store build is written at packaging time, from what is installed. It holds:

1. the pinned React DevTools browser hook notice (Meta; unchanged);
2. the Vue DevTools license (the interface is a port of it);
3. the 12 Iconify icon sets the UI inlines, with each set's author and license
   (Apache-2.0, MIT, CC-BY-4.0), taken from the set's `info.json`;
4. every production npm package the extension's dependency closure reaches (65), each with its license text,
   including the three bundled OFL fonts;
5. the Apache-2.0 text (`scripts/licenses/Apache-2.0.txt`).

The list says "may contain" because it is the dependency closure, not a trace of the bundler's tree-shaking; it can
list a package whose code was not included, and cannot omit one that was.

## Reproducibility

- Pinned inputs: `.nvmrc`, `packageManager`, and `package-lock.json`, which is now tracked (it was in `.gitignore`).
  CI and the Linux runner use `npm ci`.
- `npm run release:reproduce` (needs `unzip`, a clean tracked tree, and a changelog whose newest section names both
  extension versions) builds and packages, writes `dist/extensions/react-devtools-source-v<version>.zip` with its
  `.sha256`, then unpacks that archive in a temporary directory, runs `npm ci`, builds, packages, and compares the two
  extension archives byte for byte.
- `BUILDING.md` is in the source archive and gives a reviewer the steps.

## Version policy

Every workspace package, both extension manifests and the root package share one version, currently 0.1.17.
To change it, set the same version in every `package.json` and in both `manifest.json` files (the packaging step
refuses a manifest that differs from its package), then run `npm install --package-lock-only`.

## Not done

- A signed or uploaded release. Publishing is R37 and needs the owner's store accounts.
- The root `CHANGELOG.md` is hand-written. The Gulp release tasks refer to packages that no longer exist
  (`apps/devtools`, `apps/next`, `apps/eslint-plugin`) and were left alone.
