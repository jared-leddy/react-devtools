import type { SVGProps } from 'react';
import { iconData } from './icon-data';

export interface IconSvgProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
    /** Iconify token as used by Vue DevTools, for example `i-carbon-add`. */
    name: string;
}

/**
 * Inline SVG icon resolved from build-time data. Sizes like UnoCSS
 * `presetIcons` (scale 1.2, inline-block, vertical-align middle).
 */
export function IconSvg({ name, ...props }: IconSvgProps) {
    const icon = iconData[name];
    if (!icon) return null;
    return (
        <svg
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: icon.body }}
            fill="currentColor"
            height="1.2em"
            style={{ display: 'inline-block', verticalAlign: 'middle' }}
            viewBox={`0 0 ${icon.width} ${icon.height}`}
            width="1.2em"
            {...props}
        />
    );
}
