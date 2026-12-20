import { useEffect, useState } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { Transition } from './Transition';

export type NotificationPlacement =
    | 'bottom-center'
    | 'bottom-left'
    | 'bottom-right'
    | 'top-center'
    | 'top-left'
    | 'top-right';

export interface NotificationOptions {
    classes?: string;
    duration?: number;
    message: string;
    onClose?: () => void;
    placement?: NotificationPlacement;
    type?: 'error' | 'info' | 'success' | 'warning';
}

type NotificationType = NonNullable<NotificationOptions['type']>;

const icons: Record<NotificationType, string> = {
    error: 'i-carbon-close',
    info: 'i-material-symbols-light-info',
    success: 'i-carbon-checkmark',
    warning: 'i-carbon-warning'
};

const typeClasses: Record<NotificationType, string> = {
    error: 'text-red-400 border-red-200 dark:border-red-400',
    info: 'text-blue-400 border-blue-200 dark:text-blue-200 dark:border-blue-400',
    success:
        'text-primary-500 border-primary-200 dark:text-primary-200 dark:border-primary-500',
    warning: 'text-amber-400 border-amber-200 dark:border-amber-400'
};

/** Port of ui/src/components/Notification.vue */
export function Notification({
    classes,
    duration = 3000,
    message,
    onClose,
    placement = 'top-center',
    type = 'info'
}: NotificationOptions) {
    const [show, setShow] = useState(false);
    useEffect(() => {
        setShow(true);
        const timer = setTimeout(() => setShow(false), duration);
        return () => clearTimeout(timer);
    }, [duration]);

    const top = placement.startsWith('top');
    const hidden = top ? '-translate-y-[300%]' : 'translate-y-[300%]';
    return (
        <div
            className={cx(
                'ui-z-max-override fixed right-0 left-0 text-center',
                top && 'top-0',
                placement.startsWith('bottom') && 'bottom-0'
            )}
        >
            <Transition
                enterFrom={hidden}
                leaveTo={hidden}
                onAfterLeave={onClose}
                show={show}
            >
                {(phase) => (
                    <div
                        className={cx(
                            'flex transition-all duration-300',
                            phase
                        )}
                        style={{
                            justifyContent: placement.includes('right')
                                ? 'right'
                                : placement.includes('left')
                                  ? 'left'
                                  : 'center'
                        }}
                    >
                        <div
                            className={cx(
                                'm-3 inline-flex items-center gap-2 rounded border ui-bg-base px-4 py-1 shadow-sm transition-all duration-300',
                                classes,
                                typeClasses[type]
                            )}
                        >
                            <Icon icon={icons[type]} />
                            <div>{message}</div>
                        </div>
                    </div>
                )}
            </Transition>
        </div>
    );
}
