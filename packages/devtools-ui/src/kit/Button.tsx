import { type ElementType, type MouseEvent, type ReactNode } from 'react';
import { cx } from './cx';
import { LoadingIndicator } from './LoadingIndicator';

export type ButtonVariant =
    | 'accent'
    | 'danger'
    | 'default'
    | 'info'
    | 'primary'
    | 'success'
    | 'warning';

export interface ButtonProps {
    /** Accessible name for icon-only buttons. */
    'aria-label'?: string;
    /** Render as another element, for example a router link (Vue `router-link`). */
    as?: ElementType;
    children?: ReactNode;
    className?: string;
    disabled?: boolean;
    flat?: boolean;
    href?: string;
    /** Content before the label (Vue `icon` slot). */
    icon?: ReactNode;
    /** Content after the label (Vue `icon-right` slot). */
    iconRight?: ReactNode;
    loading?: boolean;
    onClick?: (event: MouseEvent<HTMLElement>) => void;
    outlined?: boolean;
    round?: 'full' | 'normal' | false;
    size?: 'mini' | 'normal';
    title?: string;
    to?: string;
    /** Vue's `type` prop; renamed because it collides with the HTML attribute. */
    variant?: ButtonVariant;
}

const common: Record<ButtonVariant, string> = {
    accent: 'active:bg-accent-500-darker',
    danger: 'active:bg-danger-500-darker',
    default: 'active:bg-primary-100-darker dark:active:bg-gray-800-darker',
    info: 'active:bg-primary-100-darker dark:active:bg-gray-800-darker',
    primary: 'active:bg-primary-500-darker',
    success: 'active:bg-primary-100-darker dark:active:bg-gray-800-darker',
    warning: 'active:bg-warning-500-darker'
};

const normal: Record<ButtonVariant, string> = {
    accent: 'text-white bg-accent-500 hover:bg-accent-500-lighter dark:bg-accent-500-darker',
    danger: 'text-white bg-danger-500 hover:bg-danger-500-lighter dark:hover:bg-danger-500-darker',
    default:
        'bg-primary-100 hover:bg-primary-100-lighter dark:bg-gray-800 dark:hover:bg-gray-800-lighter dark:hover:text-white',
    info: 'text-info-500 bg-primary-100 hover:bg-primary-100-lighter dark:bg-gray-800 dark:hover:bg-gray-800-lighter',
    primary:
        'text-white bg-primary-500 hover:bg-primary-500-lighter dark:hover:bg-primary-500-darker',
    success:
        'text-primary-500 bg-primary-100 hover:bg-primary-100-lighter dark:bg-gray-800 dark:hover:bg-gray-800-lighter',
    warning:
        'text-white bg-warning-500 hover:bg-warning-500-lighter dark:hover:bg-warning-500-darker'
};

const flatStyles: Record<ButtonVariant, string> = {
    accent: 'hover:bg-accent-500 hover:text-white',
    danger: 'hover:bg-danger-500 hover:text-white',
    default:
        'hover:bg-primary-100 hover:text-black dark:text-white! dark:hover:bg-primary-800',
    info: 'hover:bg-primary-100 hover:text-info-500 dark:hover:bg-gray-800 dark:hover:text-info-400',
    primary: 'hover:bg-primary-500 hover:text-white',
    success:
        'hover:bg-primary-100 hover:text-primary-500 dark:hover:bg-primary-800 dark:hover:text-primary-400',
    warning: 'hover:bg-warning-500 hover:text-white'
};

const outlinedStyles: Record<ButtonVariant, string> = {
    accent: 'hover:border-accent-500 hover:text-accent-500 active:ring-accent-500/5 active:bg-accent-500/5',
    danger: 'hover:border-danger-500 hover:text-danger-500 active:ring-danger-500/5 active:bg-danger-500/5',
    default:
        'hover:border-primary-100 hover:text-primary-300 hover:active:ring-primary-100/5 hover:active:bg-primary-100/5',
    info: 'hover:border-info-500 hover:text-info-500 active:ring-info-500/5 active:bg-info-500/5',
    primary:
        'hover:border-primary-500 hover:text-primary-500 active:ring-primary-500/5 active:bg-primary-500/5',
    success:
        'hover:border-primary-500 hover:text-primary-500 active:ring-primary-500/5 active:bg-primary-500/5',
    warning:
        'hover:border-warning-500 hover:text-warning-500 active:ring-warning-500/5 active:bg-warning-500/5'
};

/** Port of ui/src/components/Button.vue */
export function Button({
    as,
    children,
    className,
    disabled: disabledProp = false,
    flat = false,
    href,
    icon,
    iconRight,
    loading = false,
    onClick,
    outlined = false,
    round = 'normal',
    size = 'normal',
    to,
    variant = 'default',
    ...rest
}: ButtonProps) {
    const Tag: ElementType = as ?? (to || href ? 'a' : 'button');
    const disabled = loading || disabledProp;
    const variantClasses = flat
        ? flatStyles[variant]
        : outlined
          ? outlinedStyles[variant]
          : normal[variant];
    return (
        <Tag
            aria-disabled={disabled}
            className={cx(
                'ui-base ui-inline-fcc ui-transition inline-flex cursor-pointer gap-1.25 py-0 no-underline select-none',
                common[variant],
                round === 'full' && 'rounded-full',
                round === 'normal' && 'ui-base-br',
                disabled && 'cursor-not-allowed opacity-50',
                (flat || outlined) && 'bg-transparent',
                outlined
                    ? 'ui-border-base border active:ring-3 shadow-xs'
                    : 'border-none',
                size === 'mini'
                    ? 'h-5.5 px-1 text-[0.75rem]'
                    : 'h-8 px-3.5 text-[0.875rem]',
                variantClasses,
                className
            )}
            href={href ?? to}
            onClickCapture={(event: MouseEvent<HTMLElement>) => {
                if (disabled) {
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
                onClick?.(event);
            }}
            role="button"
            {...rest}
        >
            {loading ? (
                <LoadingIndicator className="mt-0.5 h-full w-3" />
            ) : icon ? (
                <span className="ui-inline-fcc h-full w-3">{icon}</span>
            ) : null}
            {children ? <div>{children}</div> : null}
            {iconRight}
        </Tag>
    );
}
