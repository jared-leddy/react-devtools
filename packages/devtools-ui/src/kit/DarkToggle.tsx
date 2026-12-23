import { flushSync } from 'react-dom';
import type { MouseEvent, ReactNode } from 'react';
import { useDevToolsColorMode } from './colorMode';

export interface DarkToggleRenderProps {
    isDark: boolean;
    mode: 'auto' | 'dark' | 'light';
    toggle: (event?: MouseEvent) => void;
}

export interface DarkToggleProps {
    animation?: boolean;
    animationDuration?: number;
    children: (props: DarkToggleRenderProps) => ReactNode;
    isDark?: boolean;
    onIsDarkChange?: (isDark: boolean) => void;
}

/**
 * Port of ui/src/components/DarkToggle.vue. Uses the View Transitions API
 * for the circular reveal when available (credit: @hooray, vitepress#2347).
 */
export function DarkToggle({
    animation = true,
    animationDuration = 400,
    children,
    isDark: initialIsDark = false,
    onIsDarkChange
}: DarkToggleProps) {
    const { colorMode, isDark, setColorMode } = useDevToolsColorMode({
        initialValue: initialIsDark ? 'dark' : 'light',
        onChanged: (value) => onIsDarkChange?.(value === 'dark')
    });

    function toggle(event?: MouseEvent) {
        const next = isDark ? 'light' : 'dark';
        const isAppearanceTransition =
            typeof document.startViewTransition === 'function' &&
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!isAppearanceTransition || !event || !animation) {
            setColorMode(next);
            return;
        }
        const x = event.clientX;
        const y = event.clientY;
        const endRadius = Math.hypot(
            Math.max(x, innerWidth - x),
            Math.max(y, innerHeight - y)
        );
        const transition = document.startViewTransition(() => {
            flushSync(() => setColorMode(next));
        });
        void transition.ready.then(() => {
            const clipPath = [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`
            ];
            document.documentElement.animate(
                {
                    clipPath:
                        next === 'dark' ? [...clipPath].reverse() : clipPath
                },
                {
                    duration: animationDuration,
                    easing: 'ease-in',
                    pseudoElement:
                        next === 'dark'
                            ? '::view-transition-old(root)'
                            : '::view-transition-new(root)'
                }
            );
        });
    }

    return (
        <span className="ui-dark-toggle-vtr">
            {children({ isDark, mode: colorMode, toggle })}
        </span>
    );
}
