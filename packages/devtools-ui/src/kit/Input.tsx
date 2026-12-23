import {
    useEffect,
    useRef,
    useState,
    type ChangeEvent,
    type KeyboardEvent
} from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { LoadingIndicator } from './LoadingIndicator';

export interface InputProps {
    /** Accessible name when there is no visible label or placeholder. */
    'aria-label'?: string;
    autoFocus?: boolean;
    /** Classes for the root element (the Vue `class` attribute). */
    className?: string;
    disabled?: boolean;
    leftIcon?: string;
    /** Extra classes for the left icon (Vue passes them inside the icon token). */
    leftIconClassName?: string;
    loading?: boolean;
    onChange: (value: string) => void;
    onFocusedChange?: (focused: boolean) => void;
    onKeyTab?: (event: KeyboardEvent<HTMLInputElement>) => void;
    placeholder?: string;
    readonly?: boolean;
    rightIcon?: string;
    type?: string;
    value: string;
    variant?: 'accent' | 'flat' | 'normal' | 'warning';
}

const iconClasses =
    'transition-colors ui-fcc text-gray-500 dark:text-gray-300 group-[.focused]:text-primary-500 group-[.accent.focused]:text-accent-500';

/** Port of ui/src/components/Input.vue (v-model becomes value/onChange). */
export function Input({
    'aria-label': ariaLabel,
    autoFocus = false,
    className,
    disabled: disabledProp = false,
    leftIcon,
    leftIconClassName,
    loading = false,
    onChange,
    onFocusedChange,
    onKeyTab,
    placeholder = '',
    readonly = false,
    rightIcon,
    type = 'text',
    value,
    variant = 'normal'
}: InputProps) {
    const [focused, setFocusedState] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const disabled = disabledProp || loading;
    const noFocusAnimation =
        variant === 'flat' || variant === 'warning' || disabled || readonly;

    function setFocused(next: boolean) {
        setFocusedState(next);
        onFocusedChange?.(next);
    }

    useEffect(() => {
        if (autoFocus) setFocusedState(true);
    }, [autoFocus]);

    useEffect(() => {
        if (focused) inputRef.current?.focus();
    }, [focused, disabled]);

    return (
        <div
            className={cx(
                'group relative flex w-auto items-center justify-between gap-0.5 overflow-hidden rounded-[0.25rem] border px-3 py-0.75 text-gray-800 dark:text-gray-100',
                variant === 'flat' && 'border-none bg-transparent',
                disabled && 'cursor-not-allowed opacity-50',
                variant === 'accent' && 'accent',
                focused && 'focused',
                variant === 'warning'
                    ? 'border-warning-500 dark:border-warning-300'
                    : focused && !noFocusAnimation
                      ? 'border-primary-700 dark:border-primary-500'
                      : 'border-primary-100 dark:border-gray-700',
                className
            )}
            onClick={() => setFocused(true)}
        >
            {leftIcon ? (
                <div className={iconClasses}>
                    <Icon className={leftIconClassName} icon={leftIcon} />
                </div>
            ) : null}
            <input
                aria-label={ariaLabel}
                className="ui-base w-full bg-transparent text-inherit outline-none placeholder:text-gray-500 dark:placeholder:text-gray-300"
                disabled={disabled || readonly}
                onBlur={() => setFocused(false)}
                onFocus={() => setFocused(true)}
                onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    onChange(event.target.value)
                }
                onKeyDown={(event) => {
                    if (event.key === 'Tab') onKeyTab?.(event);
                }}
                placeholder={placeholder}
                ref={inputRef}
                type={type}
                value={value}
            />
            {loading ? (
                <div className={iconClasses}>
                    <LoadingIndicator />
                </div>
            ) : rightIcon ? (
                <div className={iconClasses}>
                    <Icon icon={rightIcon} />
                </div>
            ) : null}
            {!noFocusAnimation ? (
                <div className="pointer-events-none absolute right-1/2 bottom-[-0.0625rem] left-1/2 z-9999 h-0.75 bg-primary-500 opacity-0 transition-all duration-240 group-[.accent.focused]:bg-accent-500 group-[.focused]:right-0 group-[.focused]:left-0 group-[.focused]:opacity-100" />
            ) : null}
        </div>
    );
}
