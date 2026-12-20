import { IconSvg } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';

/** Port of common/ExpandIcon.vue. */
export function ExpandIcon({ value }: { value: boolean }) {
    return (
        <IconSvg
            className={cx(
                'transition-base flex-none text-[1.25rem] opacity-50',
                value && 'rotate-90 transform'
            )}
            name="i-radix-icons:triangle-right"
        />
    );
}
