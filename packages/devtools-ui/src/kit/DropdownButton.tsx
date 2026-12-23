import { Button, type ButtonProps } from './Button';
import { cx } from './cx';
import { useDropdown } from './Dropdown';

export interface DropdownButtonProps extends ButtonProps {
    /** Keep the dropdown open after click (Vue `keepOpen`). */
    keepOpen?: boolean;
}

/** Port of ui/src/components/DropdownButton.vue */
export function DropdownButton({
    className,
    keepOpen = false,
    onClick,
    ...props
}: DropdownButtonProps) {
    const dropdown = useDropdown();
    return (
        <Button
            {...props}
            className={cx(
                'w-full justify-start transition-colors not-action:bg-transparent!',
                className
            )}
            disabled={dropdown?.disabled ?? props.disabled}
            onClick={(event) => {
                onClick?.(event);
                if (!keepOpen) dropdown?.hide();
            }}
            round={false}
        />
    );
}
