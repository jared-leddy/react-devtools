import type { CustomTab } from '@devtools/kit';

/**
 * Whether a custom tab may load a page into a frame. Only web addresses and
 * inline HTML documents are loadable; script, file, blob and extension
 * addresses are not, whoever registered the tab.
 */
export function isAllowedFrameUrl(value: unknown): value is string {
    if (typeof value !== 'string' || value.length === 0) {
        return false;
    }

    if (value.length > 100_000) {
        return false;
    }

    let url: URL;

    try {
        url = new URL(value, 'https://devtools.invalid');
    } catch {
        return false;
    }

    if (url.protocol === 'http:' || url.protocol === 'https:') {
        return true;
    }

    return url.protocol === 'data:' && /^data:text\/html[;,]/i.test(value);
}

/**
 * The address a tab asks to load, from `iframeUrl` or an iframe `view`, if it
 * is allowed. React views, component views and anything else the panel cannot
 * load from another realm give `undefined`.
 */
export function getTabFrameUrl(tab: CustomTab): string | undefined {
    const view = tab.view;
    const candidate =
        typeof view === 'object' &&
        view !== null &&
        'type' in view &&
        view.type === 'iframe' &&
        'src' in view
            ? view.src
            : tab.iframeUrl;

    return isAllowedFrameUrl(candidate) ? candidate : undefined;
}

/**
 * The tab as it is sent to the panel: only an allowed frame address survives,
 * as a plain `iframeUrl`. Views that hold code or components are dropped.
 */
export function toSerializableTab(tab: CustomTab): CustomTab {
    const { iframeUrl: _iframeUrl, view: _view, ...rest } = tab;
    const frameUrl = getTabFrameUrl(tab);

    return frameUrl ? { ...rest, iframeUrl: frameUrl } : rest;
}
