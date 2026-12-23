import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';

export interface ConfirmProps {
    autoClose?: boolean;
    cancelText?: string;
    children?: ReactNode;
    confirmText?: string;
    content: string;
    height?: string;
    loading?: boolean;
    onCancel?: () => void;
    onChange: (open: boolean) => void;
    onClose?: () => void;
    onConfirm?: () => void;
    open: boolean;
    title?: string;
    width?: string;
}

/** Port of ui/src/components/Confirm.vue (v-model becomes open/onChange). */
export function Confirm({
    autoClose = true,
    cancelText = 'Cancel',
    children,
    confirmText = 'Confirm',
    content,
    height = '9rem',
    loading = false,
    onCancel,
    onChange,
    onClose,
    onConfirm,
    open,
    title = 'Warning',
    width = '20%'
}: ConfirmProps) {
    const wasOpen = useRef(open);
    useEffect(() => {
        if (wasOpen.current && !open) onClose?.();
        wasOpen.current = open;
    }, [onClose, open]);

    function close(force = false) {
        if (autoClose || force) onChange(false);
    }

    return (
        <Dialog
            closable={false}
            footer={
                <div className="ui-fec gap-2.5">
                    <Button
                        onClick={() => {
                            onCancel?.();
                            close(true);
                        }}
                    >
                        {cancelText}
                    </Button>
                    <Button
                        loading={loading}
                        onClick={() => {
                            onConfirm?.();
                            close();
                        }}
                        variant="primary"
                    >
                        {confirmText}
                    </Button>
                </div>
            }
            height={height}
            onChange={onChange}
            open={open}
            title={title}
            width={width}
        >
            {children ?? content}
        </Dialog>
    );
}
