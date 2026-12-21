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
    'applet/src/components/timeline/index.vue':
        'packages/devtools-client/src/applet/components/timeline/Timeline.tsx',
    'overlay/src/composables/iframe.ts':
        'packages/devtools-overlay/src/iframeTransport.ts',
    'overlay/src/constants/index.ts':
        'packages/devtools-overlay/src/constants.ts',
    'overlay/src/utils/index.ts': 'packages/devtools-overlay/src/utils.ts',
    'applet/src/modules/router/index.vue':
        'packages/devtools-client/src/applet/modules/router/RouterPanel.tsx',
    'applet/src/modules/router/components/routes/Index.vue':
        'packages/devtools-client/src/applet/modules/router/components/RoutesView.tsx',
    'applet/src/modules/router/components/timeline/Index.vue':
        'packages/devtools-client/src/applet/modules/stores/components/StoreTimeline.tsx',
    'applet/src/modules/router/components/DevToolsLogo.vue':
        'packages/devtools-client/src/components/common/DevToolsLogo.tsx',
    'applet/src/modules/custom-inspector/index.vue':
        'packages/devtools-client/src/applet/modules/custom-inspector/CustomInspectorPanel.tsx',
    'applet/src/modules/custom-inspector/components/state/Index.vue':
        'packages/devtools-client/src/applet/modules/stores/components/StoreView.tsx',
    'applet/src/modules/custom-inspector/components/timeline/Index.vue':
        'packages/devtools-client/src/applet/modules/stores/components/StoreTimeline.tsx',
    'applet/src/modules/custom-inspector/components/DevToolsLogo.vue':
        'packages/devtools-client/src/components/common/DevToolsLogo.tsx',
    'client/src/components/assets/AssetFontPreview.vue':
        'packages/devtools-client/src/components/assets/AssetPreview.tsx',
    'client/src/pages/pinia.vue':
        'packages/devtools-client/src/pages/stores.tsx',
    'applet/src/modules/pinia/index.vue':
        'packages/devtools-client/src/applet/modules/stores/StoresPanel.tsx',
    'applet/src/modules/pinia/components/store/Index.vue':
        'packages/devtools-client/src/applet/modules/stores/components/StoreView.tsx',
    'applet/src/modules/pinia/components/timeline/Index.vue':
        'packages/devtools-client/src/applet/modules/stores/components/StoreTimeline.tsx',
    'applet/src/modules/pinia/components/About.vue':
        'packages/devtools-client/src/applet/modules/stores/components/About.tsx',
    'applet/src/modules/pinia/components/DevToolsLogo.vue':
        'packages/devtools-client/src/components/common/DevToolsLogo.tsx',
    'applet/src/composables/virtual-router.ts':
        'packages/devtools-client/src/applet/composables/virtual-router.tsx',
    'applet/src/components/basic/DevToolsHeader.vue':
        'packages/devtools-client/src/applet/components/DevToolsHeader.tsx',
    'applet/src/components/basic/Navbar.vue':
        'packages/devtools-client/src/applet/components/Navbar.tsx',
    'applet/src/components/basic/Empty.vue':
        'packages/devtools-client/src/applet/components/Empty.tsx',
    'client/src/App.vue': 'packages/devtools-client/src/ShellApp.tsx',
    'applet/src/composables/hover.ts':
        'packages/devtools-client/src/composables/hover.ts',
    'applet/src/composables/select.ts':
        'packages/devtools-client/src/composables/select.tsx',
    'applet/src/composables/state-editor.ts':
        'packages/devtools-client/src/composables/inspector.tsx',
    'applet/src/utils/index.ts':
        'packages/devtools-client/src/applet/utils/state.ts',
    'applet/src/components/basic/NodeTag.vue':
        'packages/devtools-client/src/applet/components/NodeTag.tsx',
    'applet/src/components/basic/ToggleExpanded.vue':
        'packages/devtools-client/src/applet/components/ToggleExpanded.tsx',
    'applet/src/components/tree/TreeViewer.vue':
        'packages/devtools-client/src/applet/components/TreeViewer.tsx',
    'applet/src/modules/components/index.vue':
        'packages/devtools-client/src/applet/modules/components/ComponentsPanel.tsx',
    'applet/src/modules/components/components/RenderCode.vue':
        'packages/devtools-client/src/applet/components/RenderCode.tsx'
};
/** Rows whose existing target is the old hand-made file, not a port. */
const notStarted = new Set();
const composableNote =
    'refs become React state; provide/inject becomes a Provider component (.tsx)';
const deviations = {
    'applet/src/components/settings/Settings.vue':
        'no `updatePluginSettings` RPC in the session, so the owner passes `onUpdate`; no page renders it yet',
    'applet/src/components/basic/SelectiveList.vue':
        'v-model becomes `selected`/`onSelect`; tags render through the plain-string NodeTag',
    'applet/src/components/basic/AppConnecting.vue':
        'React logo instead of the Vue logo; the client AppConnecting re-exports this file',
    'applet/src/utils/search.ts':
        'no kit sentinel constants: `undefined`, `NaN` and the infinities are matched as native values',
    'applet/src/composables/custom-inspector.ts':
        'derived from `state.customInspectors` instead of the `getCustomInspector` RPC and `INSPECTOR_UPDATED` event',
    'applet/src/composables/custom-inspector-state.ts':
        'provide/inject becomes a React context provider plus `[state, setState]` hook',
    'overlay/src/App.vue':
        'same floating panel, glow, drag-to-dock and hide-on-inactive; the React logo and blue replace the Vue ones; the element picker, page backend and session relay are React-specific and stay; the panel hides while the picker is active and returns after (as the Vue inspector does); an extra "open in separate window" button shows while the panel is open; no `__TOGGLE_OVERLAY__` global and no `toggle-panel` RPC; the safe-area margins are fixed at 10px',
    'overlay/src/components/FrameBox.vue':
        'same resize handles and size limits; no xs/fullscreen view modes (Vue never switches away from default); settings arrive by postMessage instead of the `update-client-state` RPC',
    'overlay/src/composables/state.ts':
        'localStorage key `__react-devtools-frame-state__`; a small external store replaces `useLocalStorage`',
    'overlay/src/composables/position.ts':
        'no device safe-area margins (fixed 10px)',
    'overlay/src/composables/panel.ts':
        'the shortcut is a prop on the overlay (default alt+shift+D)',
    'overlay/src/composables/iframe.ts':
        'the lazy iframe controller and RPC transport live in iframeTransport.ts (React-specific: session relay)',
    'overlay/src/composables/index.ts': 'also exports the colour-mode hook',
    'client/src/pages/router.vue':
        'the Router tab reads the registered `router-inspector` from the session instead of the vue-router inspector found through `useCustomInspector`; without one the page says so',
    'applet/src/modules/router/index.vue':
        'no RPC: the inspector record and its layers come from the session; layers are matched by inspector id prefix',
    'applet/src/modules/router/components/routes/Index.vue':
        'route search filters the tree locally after 300ms; the session holds one state per inspector, so the state pane shows that state for every selected route; no live tree or state events; links point at this repo',
    'applet/src/modules/router/components/timeline/Index.vue':
        'rendered by the shared StoreTimeline.tsx; links point at this repo',
    'applet/src/modules/router/components/About.vue':
        'documentation and GitHub links point at this repo (there is no React router to name)',
    'applet/src/modules/router/components/DevToolsLogo.vue':
        'uses the shared React DevTools logo',
    'client/src/pages/custom-inspector-tab-view.vue':
        'the inspector is read from the session instead of an RPC; an unregistered inspector takes the `loadError` path (message, then redirect to the overview after 2s)',
    'client/src/pages/custom-tab-view.vue':
        'same lookup and redirect; the tab list comes from the session',
    'applet/src/modules/custom-inspector/index.vue':
        'no RPC: the inspector record and its layers come from the session; no Settings route (no plugin settings RPC); timeline layers are matched by inspector or plugin id prefix',
    'applet/src/modules/custom-inspector/components/state/Index.vue':
        'rendered by the shared inspector view in StoreView.tsx; no tree/node actions, no per-node state fetch (the session holds one state per inspector), no live tree or state update events',
    'applet/src/modules/custom-inspector/components/timeline/Index.vue':
        'rendered by the shared StoreTimeline.tsx',
    'applet/src/modules/custom-inspector/components/About.vue':
        'no plugin logo or homepage in the session: the label is shown as text and there is no documentation link',
    'applet/src/modules/custom-inspector/components/DevToolsLogo.vue':
        'uses the shared React DevTools logo',
    'applet/src/modules/custom-inspector/components/Settings.vue':
        'not ported: the session has no plugin settings RPC (P6)',
    'client/src/pages/settings.vue':
        'same sections and options; v-model becomes `value`/`onChange` writes to the client state; the pin buttons have titles; the Features card shows outside the Chrome panel as in Vue; Reset reloads the page',
    'client/src/pages/graph.vue':
        'vis-network is not bundled (it would roughly double the standalone bundle): an SVG force layout (`utils/forceLayout.ts`) with wheel zoom and drag pan replaces it, with the same node size, shape and colour rules; modules come from the session (`state.graph`), no live `graphModuleUpdated` event; the project root is inferred from the module paths; no stabilizing overlay (layout is computed up front)',
    'client/src/composables/graph.ts':
        'split into `utils/graph.ts` (parse, filter, search, drawer data) and `utils/forceLayout.ts`; search is a substring match on the last three path segments as in Vue; module `virtual` is inferred from the id; style-module de-duplication is dropped (no Vue SFCs)',
    'client/src/components/graph/GraphDrawer.vue':
        'no editor RPC: a path in the lists selects that module in the graph, and the path under the title copies it',
    'client/src/pages/assets.vue':
        'assets come from the session (`state.assets`), not the Vite RPC; no live `assetsUpdated` event; search is a subsequence match instead of Fuse.js; `relativePath` is derived from `path`; the extension filter starts with every extension selected',
    'client/src/components/assets/AssetDetails.vue':
        'the session reports no file size, mtime, image metadata, text content or importer list: those rows and the text preview are dropped, the importer comes from `asset.importer`; no open-in-editor; the snippet is a plain `pre` (CodeBlock would bundle every Shiki grammar, about 1 MB of chunks)',
    'client/src/components/assets/AssetFontPreview.vue':
        'merged into AssetPreview.tsx; the @font-face style tag becomes a `FontFace` loaded at runtime',
    'client/src/components/assets/AssetPreview.vue':
        'session asset types are font/image/media/style/other, so there is no text, audio or wasm preview',
    'client/src/components/assets/AssetListItem.vue':
        'v-model becomes `selected`/`onSelect`; the tree is built from asset paths',
    'client/src/components/assets/FilepathItem.vue':
        'v-tooltip becomes the Tooltip component',
    'client/src/pages/pinia.vue':
        'Pinia becomes Stores: the page shows the registered stores inspector (id `stores` or `<plugin>-stores`, for example the Nekuta plugin). The tab only appears when one exists',
    'applet/src/modules/pinia/index.vue':
        'no plugin settings route and no RPC: tree and state are read from the inspector record in the session, so state shows what the plugin last sent, not per-node state',
    'applet/src/modules/pinia/components/store/Index.vue':
        'no inspector or node actions (the session cannot call them); store filter runs locally; placeholders come from the inspector',
    'applet/src/modules/pinia/components/timeline/Index.vue':
        'shows the timeline layers that belong to the stores plugin; no recording switcher',
    'applet/src/modules/pinia/components/About.vue':
        'uses the shared React DevTools logo and the title from the inspector label; links point at this repo',
    'applet/src/modules/pinia/components/DevToolsLogo.vue':
        'not ported: the shared React DevTools logo is used',
    'applet/src/modules/pinia/components/Settings.vue':
        'not ported: plugin settings need an RPC the session lacks',
    'client/src/pages/timeline.vue':
        'layers and events come from the session (timelineLayers/timelineEvents), not the four fixed Vue layers; no app list pane; Clear hides events recorded so far',
    'client/src/components/timeline/TimelineLayers.vue':
        'no recording toggle or per-layer Enable/Disable: they are RPC calls to the Vue backend and the session has no equivalent',
    'applet/src/components/timeline/index.vue':
        'receives the events as props; header and switcher stay hidden as the client page uses it',
    'applet/src/components/timeline/EventList.vue':
        'plain list instead of vue-virtual-scroller',
    'applet/src/components/basic/Empty.vue': '',
    'client/src/pages/pages.vue':
        'the session has no current route, router or navigation: the input tests which registered routes a path matches (matched locally, shown as "next") and route buttons fill it. No route meta pane. Routes stay empty until a router plugin reports them',
    'client/src/components/pages/RoutePathItem.vue':
        '"Navigate" fills the route input instead of navigating the page',
    'client/src/components/pages/RoutesTable.vue':
        'no active badge, route meta column or open-in-editor: React routes carry only id, path and component',
    'client/src/components/pages/RouteMetaDetail.vue':
        'not ported: no route meta exists in the session',
    'client/src/pages/overview.vue':
        'fed by the session snapshot, not RPC: React version from the first renderer, pages from routes, components counted from the tree; GitHub links point at this repo; version comes from a build-time define',
    'applet/src/composables/hover.ts':
        'shares the client port (identical in Vue)',
    'applet/src/composables/select.ts':
        'shares the client port (identical in Vue); the Components panel keeps its selection in page state',
    'applet/src/composables/state-editor.ts':
        'shares the client inspector.tsx port',
    'applet/src/utils/index.ts':
        '`filterInspectorState` and `normalizeComponentState` only; no lodash grouping or sorting',
    'applet/src/modules/components/index.vue':
        'fed by the session, not RPC: no app list pane, no inspect-DOM or render-code actions (no backend API), arrow keys walk the visible rows, Ctrl/Cmd+S calls preventDefault',
    'applet/src/modules/components/components/RenderCode.vue':
        'ported but not wired: React has no render-code API',
    'applet/src/components/basic/NodeTag.vue':
        'React tags are plain strings, so no tag colours or tooltip',
    'applet/src/components/state/StateFieldEditor.vue':
        'copy menu plus Edit Value for custom-inspector fields the page marks editable; component sections stay copy-only (`editing: false`)',
    'applet/src/components/state/StateFieldViewer.vue':
        'values come from `_custom` display data instead of formatInspectorStateValue; fields keep hook order (no key sort); inline editing only for top-level primitive fields of custom inspectors',
    'applet/src/components/state/StateFieldInputEditor.vue':
        'strings, numbers, booleans and null only: no date or object editing; no add/remove property drafting',
    'applet/src/composables/component-highlight.ts':
        'debounced with a timer; calls session highlight/clear',
    'client/src/App.vue':
        'named ShellApp; it is the only client shell (the legacy App was deleted). The client posts its panel settings to the overlay with `postMessage` (`react-devtools:client-state`); no panel-toggle or client-detected RPC yet',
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
        const staticAsset = /^(popups|icons)\/|^manifest\.json$/.test(rel);
        const notApplicable =
            /nuxt|vitepress|vue2|migration|-beta|popups\/(index|vue)/i.test(
                rel
            );
        const target = staticAsset
            ? `${reactDir}/public/${rel}`
            : `${reactDir}/${rel}`;
        const status = notApplicable
            ? 'not applicable'
            : staticAsset && existsSync(join(root, target))
              ? 'ported'
              : 'not started';
        const deviation = notApplicable
            ? 'Vue-framework-specific variant (Nuxt, VitePress, Vue 2, migration or beta channel); React has no equivalent'
            : rel === 'popups/popup.css'
              ? 'no remote font import (extensions load nothing from the network); local font stack; link color is the React docs blue'
              : rel === 'popups/devtools-screenshot.png'
                ? 'a capture of the React client, not the Vue screenshot'
                : rel === 'popups/disabled.html'
                  ? 'the detector reports no production/disabled flag yet, so this popup ships but is not switched in'
                  : staticAsset && rel.startsWith('icons/')
                    ? 'React atom drawn in #61dafb (gray when idle), rendered at build-prep time'
                    : '';
        rows.push(
            `| ${group} | \`devtools/packages/${vueDir}/${rel}\` | \`${target}\` | ${status} | ${deviation} |`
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
