import { Button, IconSvg, Input, Tooltip } from '@devtools/ui/kit';
import type { KeyboardEvent } from 'react';
import { useEffect, useState } from 'react';
import { getEditableKind, parseEditedValue } from '../../utils/edit';

/**
 * Port of StateFieldInputEditor.vue: a text input with cancel and save. Escape
 * cancels, Enter saves, and the input turns to a warning when the text cannot
 * be read as the kind the field already has.
 */
export function StateFieldInputEditor({
    current,
    onCancel,
    onChange,
    onSubmit,
    value
}: {
    current: unknown;
    onCancel: () => void;
    onChange: (value: string) => void;
    onSubmit: () => void;
    value: string;
}) {
    const kind = getEditableKind(current) ?? 'string';
    const [warning, setWarning] = useState(false);
    useEffect(() => {
        const timer = setTimeout(
            () => setWarning(!parseEditedValue(kind, value).ok),
            300
        );
        return () => clearTimeout(timer);
    }, [kind, value]);
    useEffect(() => {
        const listener = (event: globalThis.KeyboardEvent) => {
            if (event.key === 'Escape') onCancel();
        };
        window.addEventListener('keydown', listener);
        return () => window.removeEventListener('keydown', listener);
    }, [onCancel]);
    const submitOnEnter = (event: KeyboardEvent<HTMLSpanElement>) => {
        if (event.key === 'Enter' && parseEditedValue(kind, value).ok)
            onSubmit();
    };
    return (
        <span
            className="inline-flex items-center gap-[4px]"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={submitOnEnter}
        >
            <Input
                autoFocus
                className="h-[25px] w-[120px] px-[4px]"
                onChange={onChange}
                value={value}
                variant={warning ? 'warning' : 'normal'}
            />
            <Tooltip popper="Esc to cancel">
                <Button
                    className="p-[2px]!"
                    flat
                    icon={<IconSvg name="i-material-symbols-cancel" />}
                    onClick={onCancel}
                    size="mini"
                />
            </Tooltip>
            {warning ? (
                <Tooltip popper="Invalid value">
                    <IconSvg
                        className="text-warning-500 dark:text-warning-300"
                        name="i-material-symbols-warning"
                    />
                </Tooltip>
            ) : (
                <Tooltip popper="Enter to submit change">
                    <Button
                        className="p-[2px]!"
                        flat
                        icon={<IconSvg name="i-material-symbols-save" />}
                        onClick={onSubmit}
                        size="mini"
                    />
                </Tooltip>
            )}
        </span>
    );
}
