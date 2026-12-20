import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'node:util';

Object.assign(globalThis, {
    TextDecoder,
    TextEncoder
});

/*
 * jsdom's selector engine is pathologically slow on the pseudo-classes that
 * Floating UI probes for. They have no meaning in jsdom, so answer directly.
 */
const nativeMatches = Element.prototype.matches;
Element.prototype.matches = function matches(selector: string) {
    if (
        selector === ':popover-open' ||
        selector === ':modal' ||
        selector === ':focus-visible'
    ) {
        return false;
    }
    return nativeMatches.call(this, selector);
};

class ResizeObserverStub {
    disconnect() {}
    observe() {}
    unobserve() {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver =
        ResizeObserverStub as unknown as typeof ResizeObserver;
}

if (typeof window.matchMedia === 'undefined') {
    window.matchMedia = (query: string) =>
        ({
            addEventListener: () => {},
            addListener: () => {},
            dispatchEvent: () => false,
            matches: false,
            media: query,
            onchange: null,
            removeEventListener: () => {},
            removeListener: () => {}
        }) as MediaQueryList;
}
