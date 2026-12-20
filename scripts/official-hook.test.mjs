import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import {
    officialHookNotices,
    officialHookSource,
    verifyPinnedHookAsset
} from './official-hook.mjs';

for (const browser of ['chrome', 'firefox']) {
    test(`${browser}: installs the pinned hook without inventing interfaces`, () => {
        const listeners = new Map();
        const context = createContext({
            console,
            setTimeout,
            clearTimeout,
            performance: { now: () => 0 },
            navigator: { userAgent: 'coexistence-test' },
            addEventListener: (name, callback) => listeners.set(name, callback),
            removeEventListener: (name) => listeners.delete(name),
            postMessage() {}
        });
        runInContext('window=globalThis;', context);
        runInContext(officialHookSource(browser), context);
        const hook = context.__REACT_DEVTOOLS_GLOBAL_HOOK__;
        assert.equal(hook.supportsFiber, true);
        assert.equal(hook.renderers.size, 0);
        assert.equal(hook.rendererInterfaces.size, 0);
        assert.equal(typeof hook.backends.get, 'function');
        runInContext(officialHookSource(browser), context);
        assert.equal(context.__REACT_DEVTOOLS_GLOBAL_HOOK__, hook);
    });
    test(`${browser}: leaves unknown hooks and their settings untouched`, () => {
        const unknown = Object.freeze({ settings: { marker: 'owned' } });
        const context = createContext({
            __REACT_DEVTOOLS_GLOBAL_HOOK__: unknown
        });
        runInContext('window=globalThis;', context);
        runInContext(officialHookSource(browser), context);
        assert.equal(context.__REACT_DEVTOOLS_GLOBAL_HOOK__, unknown);
    });
}

test('rejects unknown platforms and emits verified notices', () => {
    assert.throws(() => officialHookSource('unknown'), /Unknown hook platform/);
    const emitted = [];
    officialHookNotices().generateBundle.call({
        emitFile: (asset) => emitted.push(asset)
    });
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].fileName, 'THIRD_PARTY_NOTICES.txt');
    assert.match(emitted[0].source.toString(), /MIT License/);
});

test('rejects modified pinned assets before publication', () => {
    assert.throws(
        () =>
            verifyPinnedHookAsset(
                'changed',
                'expected-sha',
                'Pinned hook changed'
            ),
        /Pinned hook changed/
    );
});
