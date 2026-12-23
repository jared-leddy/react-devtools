import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;
const RULE = '='.repeat(72);

/** Finds `name` the way Node does: in `node_modules` of `from` or a parent. */
export function resolvePackageDirectory(name, from) {
    for (let current = from; ; current = dirname(current)) {
        const candidate = join(current, 'node_modules', name);

        if (existsSync(join(candidate, 'package.json'))) {
            return candidate;
        }

        if (dirname(current) === current) {
            return null;
        }
    }
}

function readJson(file) {
    return JSON.parse(readFileSync(file, 'utf8'));
}

function licenseText(directory) {
    const file = readdirSync(directory).find((name) => LICENSE_FILE.test(name));

    return file ? readFileSync(join(directory, file), 'utf8').trim() : null;
}

/**
 * The npm packages a build can contain: the production dependencies of a
 * package, and theirs in turn. Workspace packages (`@devtools/*`) are this
 * repository's own code, so they are walked for their dependencies and not
 * listed.
 */
export function collectRuntimePackages(packageRoot, ownScope = '@devtools/') {
    const found = new Map();
    const visit = (directory) => {
        const manifest = readJson(join(directory, 'package.json'));

        for (const name of Object.keys({
            ...manifest.dependencies,
            ...manifest.optionalDependencies
        })) {
            const dependency = resolvePackageDirectory(name, directory);

            if (!dependency) {
                if (manifest.optionalDependencies?.[name] === undefined) {
                    throw new Error(
                        `${name} (needed by ${manifest.name}) is not installed`
                    );
                }
                continue;
            }

            const { version } = readJson(join(dependency, 'package.json'));
            const key = `${name}@${version}`;

            if (found.has(key) && !name.startsWith(ownScope)) {
                continue;
            }

            found.set(key, dependency);
            visit(dependency);
        }
    };
    visit(packageRoot);

    return [...found]
        .filter(([key]) => !key.startsWith(ownScope))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, directory]) => {
            const manifest = readJson(join(directory, 'package.json'));

            return {
                license:
                    typeof manifest.license === 'string'
                        ? manifest.license
                        : (manifest.license?.type ?? 'see license text'),
                name: manifest.name,
                text: licenseText(directory),
                version: manifest.version
            };
        });
}

/**
 * The Iconify sets whose icons were written into the UI package's icon table,
 * with the license each set declares. The longest set name wins a key, so
 * `material-symbols-light` is not counted as `material-symbols`.
 */
export function collectIconSets(root = repoRoot) {
    const table = readFileSync(
        join(root, 'packages/devtools-ui/src/icons/icon-data.ts'),
        'utf8'
    );
    const directory = join(root, 'node_modules/@iconify-json');
    const sets = readdirSync(directory).sort((a, b) => b.length - a.length);
    const used = new Set();

    for (const [, key] of table.matchAll(/^ {4}'i-([^']+)'/gm)) {
        const set = sets.find(
            (name) => key.startsWith(`${name}:`) || key.startsWith(`${name}-`)
        );

        if (set) {
            used.add(set);
        }
    }

    return [...used].sort().map((set) => {
        const { author, license } = readJson(join(directory, set, 'info.json'));

        return {
            author: author?.name ?? 'unknown',
            license: license?.spdx ?? license?.title,
            name: set,
            url: author?.url
        };
    });
}

function section(title, body) {
    return `${RULE}\n${title}\n${RULE}\n\n${body.trim()}\n`;
}

/**
 * The notice file of a store build: the pinned hook notice that the build
 * already carries, then everything else the bundles contain.
 */
export function createNotices({
    apacheText,
    hookNotices,
    iconSets,
    packages,
    vueDevToolsLicense
}) {
    const parts = [hookNotices.trim() + '\n'];

    parts.push(
        section(
            'Vue DevTools',
            `The interface is a React port of the Vue DevTools extension: layout, class names,\nand the structure of its pages follow https://github.com/vuejs/devtools\n(v7.3.2). That project's license:\n\n${vueDevToolsLicense}`
        )
    );
    parts.push(
        section(
            'Icons',
            `Icons are inlined from Iconify sets at build time. Their sets, authors and licenses:\n\n${iconSets
                .map(
                    (set) =>
                        `- ${set.name}: ${set.author}, ${set.license}${set.url ? ` (${set.url})` : ''}`
                )
                .join(
                    '\n'
                )}\n\nSets under CC-BY-4.0 are used under https://creativecommons.org/licenses/by/4.0/ ;\nthe icon shapes are copied unchanged, scaled to the size of their use.\nSets under Apache-2.0 are covered by the license text at the end of this file.`
        )
    );
    parts.push(
        section(
            'npm packages that the bundles may contain',
            packages
                .map(
                    (item) =>
                        `----- ${item.name} ${item.version} (${item.license}) -----\n\n${item.text ?? '(this package ships no license file; its manifest names the license above)'}\n`
                )
                .join('\n')
        )
    );
    parts.push(section('Apache License 2.0', apacheText));

    return parts.join('\n');
}

/** Builds the notices for one extension package, reading what is installed. */
export function buildNotices({ hookNotices, packageRoot, root = repoRoot }) {
    return createNotices({
        apacheText: readFileSync(
            join(root, 'scripts/licenses/Apache-2.0.txt'),
            'utf8'
        ),
        hookNotices,
        iconSets: collectIconSets(root),
        packages: collectRuntimePackages(join(root, packageRoot)),
        vueDevToolsLicense: readFileSync(
            join(root, 'scripts/licenses/Vue-DevTools-MIT.txt'),
            'utf8'
        ).trim()
    });
}
