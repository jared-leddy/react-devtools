import { IconSvg } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';

/** Port of applet components/basic/ToggleExpanded.vue. */
export function ToggleExpanded({
    className,
    onClick,
    value
}: {
    className?: string;
    onClick?: (event: React.MouseEvent) => void;
    value: boolean;
}) {
    return (
        <i
            className={cx(
                'ui-base flex-none text-[1rem] opacity-50 transition-base [&>svg]:block!',
                value && 'rotate-90 transform',
                className
            )}
            onClick={onClick}
        >
            <IconSvg name="i-radix-icons:triangle-right" />
        </i>
    );
}
