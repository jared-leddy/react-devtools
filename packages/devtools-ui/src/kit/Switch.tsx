import type { ReactNode } from 'react';
import { cx } from './cx';

export interface SwitchProps {
    children?: ReactNode;
    disabled?: boolean;
    onChange: (value: boolean) => void;
    value: boolean;
}

/** Port of ui/src/components/Switch.vue (v-model becomes value/onChange). */
export function Switch({ children, disabled, onChange, value }: SwitchProps) {
    return (
        <div
            aria-checked={value}
            className={cx(
                disabled ? 'cursor-not-allowed' : 'cursor-pointer',
                'ui-base ui-if-sc cursor-pointer gap-1.25 align-middle text-[0.875rem] select-none'
            )}
            onClick={() => {
                if (!disabled) onChange(!value);
            }}
            role="checkbox"
        >
            {children}
            <div
                className={cx(
                    'group ui-base relative h-4 w-8 rounded-lg transition-colors',
                    value
                        ? 'selected bg-primary-500!'
                        : 'bg-primary-100 dark:bg-gray-700'
                )}
            >
                <div
                    className={cx(
                        'h-4 w-4 rounded-full bg-primary-800 transition-transform group-[.selected]:translate-x-4 dark:bg-white',
                        !disabled &&
                            'group-hover:opacity-75 group-active:scale-85',
                        disabled && 'opacity-65'
                    )}
                />
            </div>
        </div>
    );
}
