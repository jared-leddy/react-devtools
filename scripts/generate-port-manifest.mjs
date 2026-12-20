import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const vueRoot = join(root, 'devtools/packages');
const sources = [
    ['UI kit', 'ui/src/components', 'packages/devtools-ui/src/kit'],
    ['Client', 'client/src', 'packages/devtools-client/src'],
    ['Applet', 'applet/src', 'packages/devtools-client/src/applet'],
    ['Overlay', 'overlay/src', 'packages/devtools-overlay/src']
];

const extensionShells = [
    ['Chrome shell', 'chrome-extension', 'packages/devtools-chrome-extension'],
    [
        'Firefox shell',
        'firefox-extension',
        'packages/devtools-firefox-extension'
    ]
];
const shellDirs = ['pages', 'popups', 'src', 'icons'];

function isPortable(full) {
    return (
        full.endsWith('.vue') ||
        /\/composables\/[^/]+\.ts$/.test(full) ||
        /\/(utils|constants)\/[^/]+\.ts$/.test(full)
    );
}

function walk(dir, accept = isPortable) {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) return walk(full, accept);
        return accept(full) ? [full] : [];
    });
}

function reactName(rel) {
    if (rel.endsWith('.vue')) return rel.replace(/\.vue$/, '.tsx');
    return rel;
}

/** Vue files whose React counterpart lives under a different name. */
const targetOverrides = {
    'client/src/App.vue': 'packages/devtools-client/src/ShellApp.tsx'
};
/** Rows whose existing target is the old hand-made file, not a port. */
const notStarted = new Set(['overlay/src/App.vue']);
const composableNote =
    'refs become React state; provide/inject becomes a Provider component (.tsx)';
const deviations = {
    'client/src/App.vue':
        'named ShellApp and mounted with `?__devtools_shell=vue` until every page is ported; then it replaces the legacy App.tsx. No RPC to the overlay (panel toggle, client-detected) yet',
    'client/src/components/common/SideNav.vue':
        'no `toggleDevtoolsClientVisible` event (no overlay RPC yet); dropdown dismissal is handled by the popper',
    'client/src/components/common/DockingPanel.vue':
        'app selector omitted until the session can select a root',
    'client/src/components/common/Splitpanes.tsx': '',
    'client/src/components/common/SFCView.vue':
        'shows a notice: React has no runtime single-file-component loader',
    'client/src/components/common/DevToolsLogo.vue':
        'React atom with a text wordmark instead of the Vue logo',
    'client/src/components/AppConnecting.vue': 'React atom logo',
    'client/src/components/CommandPalette.vue':
        'small subsequence matcher instead of Fuse.js; docs command lists react.dev pages',
    'client/src/components/common/SplitScreen.vue':
        'custom inspector views join when the applet is ported',
    'client/src/components/common/IframeView.vue':
        'iframe is positioned with a ResizeObserver instead of VueUse element bounds',

    'client/src/composables/app.ts':
        'backed by session roots instead of devtools-kit app records',
    'client/src/composables/collapse.ts': composableNote,
    'client/src/composables/custom-inspector-tabs.ts':
        'reads session customInspectors; no Vue plugin logo',
    'client/src/composables/editor.ts':
        'useClipboard replaced by navigator.clipboard',
    'client/src/composables/host.ts':
        'host detection inlined (no @vue/devtools-shared); optional window argument for tests',
    'client/src/composables/hover.ts': 'takes a RefObject instead of a ref',
    'client/src/composables/inspector.ts': composableNote,
    'client/src/composables/open-in-editor.ts':
        'asks the session to open a source location instead of an RPC to the Vite plugin',
    'client/src/composables/select.ts': composableNote,
    'client/src/composables/state-tab.ts':
        'computed values are memoised hooks; getCategorizedTabs takes plain values',
    'client/src/composables/state.ts':
        'VueUse useLocalStorage replaced by a small external store; key is `__REACT_DEVTOOLS_CLIENT_STATE__`',
    'client/src/constants/tab.ts':
        'Pinia tab becomes Stores; extra `inChromePanelOrElectron` argument',

    'ui/src/components/Button.vue':
        '`type` prop is `variant` (clashes with the HTML attribute); `router-link` becomes `as`/`href`; slots become `icon`/`iconRight` props',
    'ui/src/components/Checkbox.vue': 'v-model becomes `value`/`onChange`',
    'ui/src/components/CodeBlock.vue':
        'shiki loads jsx/tsx grammars instead of vue/vue-html; plain branch keeps line numbers',
    'ui/src/components/Confirm.vue': 'v-model becomes `open`/`onChange`',
    'ui/src/components/DarkToggle.vue':
        'default slot becomes a render-prop child; storage key is `__react-devtools-theme__`',
    'ui/src/components/Dialog.vue':
        'v-model becomes `open`/`onChange`; Teleport is a portal; Transition is a local helper',
    'ui/src/components/Drawer.vue':
        'v-model becomes `open`/`onChange`; `top` takes an element, not a selector',
    'ui/src/components/Dropdown.vue':
        'floating-vue replaced by @floating-ui/react (Popper.tsx); slots become props',
    'ui/src/components/DropdownButton.vue':
        '`v-close-popper` becomes a dropdown context `hide()`',
    'ui/src/components/FormField.vue': 'v-model becomes `value`/`onChange`',
    'ui/src/components/IcIcon.vue':
        'icon data is generated at build time from @iconify-json/ic',
    'ui/src/components/Icon.vue':
        'renders inline SVG from build-time data instead of a CSS mask class',
    'ui/src/components/Input.vue': 'v-model becomes `value`/`onChange`',
    'ui/src/components/Notification.vue':
        'imperative `showNotification` lives in showNotification.tsx',
    'ui/src/components/Select.vue':
        'v-model becomes `value`/`onChange`; slots become render props',
    'ui/src/components/Switch.vue': 'v-model becomes `value`/`onChange`',
    'ui/src/components/Tooltip.vue':
        'floating-vue replaced by @floating-ui/react (Popper.tsx)'
};
const rows = [];
for (const [group, vueDir, reactDir] of sources) {
    for (const file of walk(join(vueRoot, vueDir)).sort()) {
        const rel = relative(join(vueRoot, vueDir), file);
        const target =
            targetOverrides[`${vueDir}/${rel}`] ??
            join(reactDir, reactName(rel));
        const status =
            !notStarted.has(`${vueDir}/${rel}`) &&
            [target, target.replace(/\.ts$/, '.tsx')].some((file) =>
                existsSync(join(root, file))
            )
                ? 'ported'
                : 'not started';
        const deviation = deviations[`${vueDir}/${rel}`] ?? '';
        rows.push(
            `| ${group} | \`devtools/packages/${vueDir}/${rel}\` | \`${target}\` | ${status} | ${deviation} |`
        );
    }
}

for (const [group, vueDir, reactDir] of extensionShells) {
    const base = join(vueRoot, vueDir);
    const files = shellDirs
        .flatMap((dir) => {
            try {
                return walk(join(base, dir), () => true);
            } catch {
                return [];
            }
        })
        .concat([join(base, 'manifest.json')]);
    for (const file of files.sort()) {
        const rel = relative(base, file);
        const ts = rel.endsWith('.ts') ? rel : rel;
        rows.push(
            `| ${group} | \`devtools/packages/${vueDir}/${rel}\` | \`${reactDir}/${ts}\` | not started | |`
        );
    }
}

writeFileSync(
    join(root, 'docs/port/MANIFEST.md'),
    [
        '# Vue DevTools to React port manifest',
        '',
        'Generated by `node scripts/generate-port-manifest.mjs`. Edit status and deviation columns only; regenerate to add missing rows.',
        '',
        '| Group | Vue source | React target | Status | Deviation (reason) |',
        '| ----- | ---------- | ------------ | ------ | ------------------ |',
        ...rows,
        ''
    ].join('\n')
);
console.log(`${rows.length} rows`);
