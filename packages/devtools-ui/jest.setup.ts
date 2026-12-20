import '@testing-library/jest-dom';

/*
 * jsdom's selector engine is pathologically slow on the pseudo-classes that
 * Floating UI probes for (top-layer and focus-visible detection). These have
 * no meaning in jsdom, so answer them directly.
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
