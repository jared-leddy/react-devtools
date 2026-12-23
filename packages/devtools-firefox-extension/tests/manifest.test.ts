import { existsSync, readFileSync } from 'node:fs';
jest.mock('../../../scripts/official-hook.mjs', () => ({
    officialHookSource: jest.fn(() => ''),
    officialHookNotices: () => ({ name: 'official-browser-hook-notices' })
}));
jest.mock('../../../scripts/extension-classic-scripts.mjs', () => ({
    extensionClassicScripts: jest.fn(() => ({
        name: 'extension-classic-scripts'
    }))
}));
import { join } from 'node:path';
import viteConfig from '../vite.config';

jest.mock('../../../scripts/bundle-checks.mjs', () => ({
    browserBoundaryPlugin: () => ({ name: 'react-devtools-browser-boundaries' })
}));

jest.mock('vite', () => ({
    defineConfig: (config: unknown) => config
}));
jest.mock('@vitejs/plugin-react', () => ({
    __esModule: true,
    default: () => ({ name: 'react' })
}));

interface FirefoxExtensionManifest {
    background: {
        persistent: boolean;
        scripts: string[];
    };
    browser_action: {
        default_popup: string;
        default_title: string;
    };
    browser_specific_settings: {
        gecko: {
            id: string;
            strict_min_version: string;
        };
    };
    content_scripts: Array<{
        all_frames: boolean;
        js: string[];
        matches: string[];
        run_at: string;
        world?: string;
    }>;
    content_security_policy: string;
    devtools_page: string;
    host_permissions?: string[];
    manifest_version: number;
    permissions?: string[];
    version: string;
    web_accessible_resources?: string[];
}

const manifestPath = join(__dirname, '..', 'public', 'manifest.json');
const packagePath = join(__dirname, '..', 'package.json');

function readJson<T>(path: string): T {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
}

describe('firefox extension manifest', () => {
    const manifest = readJson<FirefoxExtensionManifest>(manifestPath);

    it('keeps the manifest version aligned with the package version', () => {
        const packageJson = readJson<{ version: string }>(packagePath);

        expect(manifest.version).toBe(packageJson.version);
    });

    it('uses the Firefox MV2 extension surface intentionally', () => {
        expect(manifest.manifest_version).toBe(2);
        expect(manifest.browser_action).toEqual({
            default_icon: {
                '16': 'icons/16-gray.png',
                '48': 'icons/48-gray.png',
                '128': 'icons/128-gray.png'
            },
            default_popup: 'popups/not-found.html',
            default_title: 'React DevTools'
        });
        expect(manifest.background).toEqual({
            persistent: false,
            scripts: ['background.js']
        });
        expect(manifest.browser_specific_settings.gecko).toEqual({
            data_collection_permissions: { required: ['none'] },
            id: 'react-devtools-firefox@carbondigital.us',
            strict_min_version: '128.0'
        });
    });

    it('declares only the minimum extension API permission', () => {
        expect(manifest.permissions).toBeUndefined();
        expect(manifest.host_permissions).toBeUndefined();
    });

    it('installs the hook before page scripts in Firefox MAIN world and isolates the proxy', () => {
        expect(manifest.content_scripts).toHaveLength(2);
        expect(manifest.content_scripts).toEqual([
            {
                js: ['prepare.js', 'detector.js', 'user-app.js'],
                world: 'MAIN',
                matches: ['http://*/*', 'https://*/*'],
                run_at: 'document_start'
            },
            {
                js: ['proxy.js'],
                matches: ['http://*/*', 'https://*/*'],
                run_at: 'document_start'
            }
        ]);
        expect(manifest.content_scripts[1].world).toBeUndefined();
    });

    it('uses extension-owned popup, background, devtools, entrypoints', () => {
        expect(manifest.browser_action.default_popup).toBe(
            'popups/not-found.html'
        );
        expect(manifest.devtools_page).toBe('devtools.html');
        // nothing is exposed to web pages, and no permission is asked for
        expect(manifest.web_accessible_resources).toBeUndefined();
        expect(manifest).not.toHaveProperty('permissions');
    });

    it('emits every manifest script and resource under its declared filename', () => {
        const config = viteConfig as {
            build: {
                rollupOptions: {
                    input: Record<string, string>;
                    output: { entryFileNames: string };
                };
            };
        };
        const { input, output } = config.build.rollupOptions;
        const emittedFiles = Object.entries(input).map(([name, source]) =>
            source.endsWith('.html')
                ? `${name}.html`
                : output.entryFileNames.replace('[name]', name)
        );
        const { extensionClassicScripts } = jest.requireMock(
            '../../../scripts/extension-classic-scripts.mjs'
        ) as { extensionClassicScripts: jest.Mock };
        emittedFiles.push(
            ...Object.keys(extensionClassicScripts.mock.calls[0][0]).map(
                (name) => `${name}.js`
            )
        );
        const requiredFiles = [
            ...manifest.background.scripts,
            ...manifest.content_scripts.flatMap((script) => script.js),
            ...(manifest.web_accessible_resources ?? []),
            manifest.devtools_page
        ];

        for (const file of requiredFiles) {
            expect(emittedFiles).toContain(file);
        }
    });

    it('locks extension pages to self-owned code and frames', () => {
        const csp = manifest.content_security_policy;

        expect(csp).toContain("default-src 'self'");
        expect(csp).toContain("script-src 'self'");
        expect(csp).toContain("style-src 'self'");
        expect(csp).toContain("object-src 'none'");
        expect(csp).toContain("frame-src 'self'");
        expect(csp).toContain("connect-src 'self'");
        expect(csp).not.toContain("'unsafe-eval'");
        expect(csp).not.toContain("'unsafe-inline'");
        expect(csp).not.toContain('https:');
        expect(csp).not.toContain('http:');
    });
    it('ships the static popups and toolbar icons it references', () => {
        const root = join(__dirname, '..', 'public');
        const files = [
            'popups/disabled.html',
            'popups/enabled.html',
            'popups/not-found.html',
            'popups/popup.css',
            'popups/devtools-screenshot.png',
            ...[16, 48, 128].flatMap((size) => [
                `icons/${size}.png`,
                `icons/${size}-gray.png`
            ])
        ];

        for (const file of files) {
            expect(existsSync(join(root, file))).toBe(true);
        }
    });
});
