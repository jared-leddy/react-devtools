import {
    createDevToolsHook,
    type ReactDevToolsHookTarget
} from '@devtools/kit/hook';

const installation = createDevToolsHook({
    target: window as Window & ReactDevToolsHookTarget
});
window.dispatchEvent(
    new CustomEvent('__react_devtools_prepare_ready__', {
        detail: {
            mode: installation.mode,
            reason: installation.reason,
            source: 'react-devtools-extension'
        }
    })
);
export {};
