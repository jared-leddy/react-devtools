import { useState } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { Input } from './Input';

export interface FormFieldProps {
    message?: string;
    onChange: (value: string) => void;
    placeholder?: string;
    showMessage?: boolean;
    status?: 'danger' | 'normal' | 'success' | 'warning';
    value: string;
}

const statusMapping = {
    danger: 'text-danger-500 dark:text-danger-200',
    normal: 'text-gray-600 dark:text-gray-400',
    success: 'text-primary-700 dark:text-primary-500',
    warning: 'text-warning-500 dark:text-warning-200'
};

const iconMapping = {
    danger: 'i-ic-round-error',
    success: 'i-ep:success-filled',
    warning: 'i-bx:bxs-error'
};

/** Port of ui/src/components/FormField.vue */
export function FormField({
    message = '',
    onChange,
    placeholder,
    showMessage = true,
    status = 'normal',
    value
}: FormFieldProps) {
    const [focused, setFocused] = useState(false);
    const shouldRenderMessage = message.length > 0 && showMessage;
    return (
        <div className="ui-base">
            <Input
                onChange={onChange}
                onFocusedChange={setFocused}
                placeholder={placeholder}
                value={value}
            />
            <div
                className={cx(
                    'ui-base mt-2 text-[0.875rem]',
                    statusMapping[status],
                    !focused && 'opacity-65'
                )}
            >
                {status !== 'normal' && shouldRenderMessage ? (
                    <>
                        <Icon icon={iconMapping[status]} inline />{' '}
                    </>
                ) : null}
                {shouldRenderMessage ? message : ''}
            </div>
        </div>
    );
}
