import { isValidElement, useEffect, useState } from 'react';
import { getTabFrameUrl } from '@devtools/core/browser';
import type { CustomTab } from '@devtools/kit';
import { IconSvg } from '@devtools/ui/kit';
import { IframeView } from './common/IframeView';
import { SFCView } from './common/SFCView';

export interface CustomTabComponentProps {
    className?: string;
    iframeInline?: boolean;
    tab?: CustomTab;
}

interface TabView {
    sfc?: string;
    src?: string;
    type?: string;
    vnode?: unknown;
}

/** Port of CustomTabComponent.vue. */
export function CustomTabComponent({
    className,
    iframeInline,
    tab
}: CustomTabComponentProps) {
    const tabName = tab?.name;
    const [iframeVisible, setIframeVisible] = useState(true);
    useEffect(() => {
        setIframeVisible(false);
        const timer = setTimeout(() => setIframeVisible(true), 100);
        return () => clearTimeout(timer);
    }, [tabName]);

    if (!tab)
        return (
            <div className="flex h-full flex-col items-center justify-center">
                <div className="mx-auto flex flex-col items-center gap-2">
                    <IconSvg
                        className="mb-2 text-5xl opacity-50"
                        name="i-carbon-queued"
                    />
                    <p className="text-xl">Tab not found</p>
                    <p className="mt-8 animate-pulse">
                        Redirecting to overview page...
                    </p>
                </div>
            </div>
        );
    const view = tab.view as TabView | undefined;
    const iframeSrc = getTabFrameUrl(tab);
    if (iframeSrc)
        return (
            <div className={className}>
                {iframeVisible ? (
                    <IframeView inline={iframeInline} src={iframeSrc} />
                ) : null}
            </div>
        );
    if (view?.type === 'vnode' && isValidElement(view.vnode))
        return <div className={className}>{view.vnode}</div>;
    if (view?.type === 'sfc' && view.sfc)
        return (
            <div className={className}>
                <SFCView name={tab.name} sfc={view.sfc} />
            </div>
        );
    return (
        <div className={className}>
            <div className="ui-base-br border-base flex h-full flex-col items-center justify-center rounded-lg border p-4">
                This tab&apos;s view cannot be loaded here. Only web pages and
                inline HTML can be shown in the panel.
            </div>
        </div>
    );
}
