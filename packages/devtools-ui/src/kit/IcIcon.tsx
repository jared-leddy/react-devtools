import type { HTMLAttributes } from 'react';
import { iconData } from '../icons/icon-data';

export interface IcIconProps extends HTMLAttributes<HTMLDivElement> {
    /** Material icon name from the Iconify `ic` set, for example `baseline-delete`. */
    name: string;
}

/**
 * Port of ui/src/components/IcIcon.vue. Style with font-size and color. Names
 * are resolved from build-time data (see scripts/generate-icons.mjs).
 */
export function IcIcon({ name, ...props }: IcIconProps) {
    const icon = iconData[`i-ic:${name}`];
    return (
        <div {...props}>
            <svg
                className="custom-svg h-[1em] w-[1em]"
                dangerouslySetInnerHTML={{ __html: icon?.body ?? '' }}
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
            />
        </div>
    );
}
