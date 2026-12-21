import {
    getTabFrameUrl,
    isAllowedFrameUrl,
    toSerializableTab
} from '../src/tabs.js';

describe('custom tab views', () => {
    it.each([
        'https://example.test/panel',
        'http://localhost:3000/x',
        '/relative/panel',
        'data:text/html,<p>hi</p>',
        'data:text/html;charset=utf-8,<p>hi</p>'
    ])('loads %s', (url) => {
        expect(isAllowedFrameUrl(url)).toBe(true);
    });

    it.each([
        'javascript:alert(1)',
        'JaVaScRiPt:alert(1)',
        'file:///etc/passwd',
        'blob:https://example.test/1',
        'chrome-extension://abc/page.html',
        'data:application/javascript,alert(1)',
        'data:image/svg+xml,<svg/>',
        'ftp://example.test',
        '',
        undefined,
        42
    ])('refuses %p', (url) => {
        expect(isAllowedFrameUrl(url)).toBe(false);
    });

    it('takes the address from an iframe view or iframeUrl', () => {
        expect(
            getTabFrameUrl({
                name: 'a',
                title: 'A',
                view: { src: 'https://a.test', type: 'iframe' }
            })
        ).toBe('https://a.test');
        expect(
            getTabFrameUrl({
                iframeUrl: 'https://b.test',
                name: 'b',
                title: 'B'
            })
        ).toBe('https://b.test');
        expect(
            getTabFrameUrl({
                name: 'c',
                title: 'C',
                view: { sfc: '<template/>', type: 'sfc' }
            })
        ).toBeUndefined();
    });

    it('sends only a safe address and never code or components', () => {
        expect(
            toSerializableTab({
                category: 'app',
                iframeUrl: 'javascript:alert(1)',
                name: 'x',
                title: 'X',
                view: { kind: 'react', render: () => null }
            })
        ).toEqual({ category: 'app', name: 'x', title: 'X' });
        expect(
            toSerializableTab({
                name: 'y',
                title: 'Y',
                view: { src: 'https://y.test', type: 'iframe' }
            })
        ).toEqual({ iframeUrl: 'https://y.test', name: 'y', title: 'Y' });
    });
});
