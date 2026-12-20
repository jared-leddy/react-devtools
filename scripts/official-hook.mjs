import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const directory = new URL(
    '../vendor/react-devtools-hook/8.0.1/',
    import.meta.url
);
const provenance = JSON.parse(
    readFileSync(new URL('provenance.json', directory))
);

export function verifyPinnedHookAsset(source, expectedSha256, message) {
    if (createHash('sha256').update(source).digest('hex') !== expectedSha256)
        throw new Error(message);
}

export function officialHookSource(browser) {
    const asset = provenance.assets[browser];
    if (!asset) throw new Error(`Unknown hook platform: ${browser}`);
    const source = readFileSync(new URL(asset.file, directory), 'utf8');
    verifyPinnedHookAsset(
        source,
        asset.sha256,
        `Pinned ${browser} hook changed; review provenance and coexistence first`
    );
    // This host protocol supplies configuration, never component data. Only the
    // first installer owns defaults; existing hooks and their settings are preserved.
    const bootstrap = `(()=>{
        const key=Symbol.for('react-devtools.browser-bootstrap.v1');
        if(window[key])return;
        const existing=Object.prototype.hasOwnProperty.call(window,'__REACT_DEVTOOLS_GLOBAL_HOOK__');
        Object.defineProperty(window,key,{value:{owner:existing?'existing-hook':'our-bootstrap',version:'8.0.1'}});
        if(existing)return;
        const listener=event=>{
            if(event.source!==window||event.data?.source!=='react-devtools-hook-installer'||event.data?.payload?.handshake!==true)return;
            window.removeEventListener('message',listener);
            window.postMessage({source:'react-devtools-settings-injector',payload:{hookSettings:{appendComponentStack:false,breakOnConsoleErrors:false,showInlineWarningsAndErrors:false,hideConsoleLogsInStrictMode:false,disableSecondConsoleLogDimmingInStrictMode:true},componentFilters:[]}},'*');
        };
        window.addEventListener('message',listener);
    })();`;
    return (
        bootstrap +
        '\n' +
        source.replace(/\/\/# sourceMappingURL=.*$/m, '') +
        '\n'
    );
}

export function officialHookNotices() {
    return {
        name: 'official-browser-hook-notices',
        generateBundle() {
            const source = readFileSync(
                new URL('THIRD_PARTY_NOTICES.txt', directory)
            );
            verifyPinnedHookAsset(
                source,
                provenance.noticesSha256,
                'Pinned hook notices changed'
            );
            this.emitFile({
                type: 'asset',
                fileName: 'THIRD_PARTY_NOTICES.txt',
                source
            });
        }
    };
}
