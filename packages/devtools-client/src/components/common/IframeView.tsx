import { useEffect, useRef, useState } from 'react';
import { IconSvg, useDevToolsColorMode } from '@devtools/ui/kit';

const iframeCache = new Map<string, HTMLIFrameElement>();

export interface IframeViewProps {
    inline?: boolean;
    src: string;
}

/**
 * Port of common/IframeView.vue. The iframe lives on `document.body` and is
 * positioned over an anchor element, so it survives tab switches.
 */
export function IframeView({ inline = false, src }: IframeViewProps) {
    const anchor = useRef<HTMLDivElement>(null);
    const iframe = useRef<HTMLIFrameElement | null>(null);
    const [loaded, setLoaded] = useState(false);
    const { isDark } = useDevToolsColorMode();

    useEffect(() => {
        let frame = iframeCache.get(src);
        if (frame) {
            frame.style.visibility = 'visible';
            frame.style.opacity = '1';
            setLoaded(true);
        } else {
            frame = document.createElement('iframe');
            iframeCache.set(src, frame);
            frame.src = src;
            frame.style.opacity = '0.01';
            frame.onload = () => {
                frame!.style.opacity = '1';
                setLoaded(true);
            };
            document.body.appendChild(frame);
        }
        iframe.current = frame;
        const timer = setTimeout(() => {
            frame!.style.visibility = 'visible';
            frame!.style.opacity = '1';
        }, 100);
        return () => {
            clearTimeout(timer);
            frame!.style.visibility = 'hidden';
            frame!.style.opacity = '0';
        };
    }, [src]);

    useEffect(() => {
        const element = anchor.current;
        if (!element) return undefined;
        const update = () => {
            const frame = iframe.current;
            if (!frame) return;
            const box = element.getBoundingClientRect();
            Object.assign(frame.style, {
                height: `${inline ? box.height - box.top : box.height}px`,
                left: `${box.left}px`,
                outline: 'none',
                position: 'fixed',
                top: `${box.top}px`,
                width: `${box.width}px`
            });
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(element);
        window.addEventListener('resize', update);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', update);
        };
    }, [inline, loaded]);

    useEffect(() => {
        const sync = () => {
            try {
                const html =
                    iframe.current?.contentWindow?.document.querySelector(
                        'html'
                    );
                html?.classList.toggle('dark', isDark);
                html?.classList.toggle('light', isDark);
            } catch {
                // cross-origin frames cannot be styled
            }
        };
        sync();
        const timer = setTimeout(sync, 100);
        return () => clearTimeout(timer);
    }, [isDark, loaded]);

    return (
        <div className="h-full w-full" ref={anchor}>
            {!loaded ? (
                <div className="absolute inset-0 flex items-center justify-center">
                    <IconSvg
                        className="animate-spin text-3xl"
                        name="i-mdi-loading"
                    />
                </div>
            ) : null}
        </div>
    );
}
