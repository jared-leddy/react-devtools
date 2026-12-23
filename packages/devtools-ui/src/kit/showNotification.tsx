import { createRoot } from 'react-dom/client';
import { Notification, type NotificationOptions } from './Notification';

/** Port of ui/src/composables/notification.ts (`showVueNotification`). */
export function showNotification(options: NotificationOptions) {
    const container = document.createElement('div');
    container.classList.add('ui-z-max-override', 'fixed');
    document.body.appendChild(container);
    const root = createRoot(container);
    root.render(
        <Notification
            {...options}
            onClose={() => {
                root.unmount();
                container.remove();
                options.onClose?.();
            }}
        />
    );
}
