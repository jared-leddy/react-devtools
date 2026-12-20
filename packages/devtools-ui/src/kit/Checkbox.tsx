import { cx } from './cx';

export interface CheckboxProps {
    onChange: (value: boolean) => void;
    value: boolean;
    variant?: 'accent' | 'normal';
}

/** Port of ui/src/components/Checkbox.vue (v-model becomes value/onChange). */
export function Checkbox({
    onChange,
    value,
    variant = 'normal'
}: CheckboxProps) {
    return (
        <div
            className={cx(
                'ui-base ui-inline-fcc relative h-5 w-5 cursor-pointer rounded-[0.3125rem] border-[0.125rem] transition-colors duration-200 ease-in-out',
                value
                    ? variant === 'normal'
                        ? 'border-primary-200 bg-primary-500 dark:border-primary-100'
                        : 'border-accent-200 bg-accent-500 dark:border-accent-100'
                    : undefined
            )}
            onClick={() => onChange(!value)}
        >
            <div
                className={cx(
                    value ? 'opacity-100' : 'opacity-0',
                    'h-[60%] w-[35%] translate-y-[-0.0625rem] rotate-45 [border-style:solid] [border-width:0_0.125rem_0.125rem_0] border-white transition-opacity duration-200 ease-in-out'
                )}
            />
        </div>
    );
}
