import { useState } from 'react';
import { Dropdown, DropdownButton, IconSvg } from '@devtools/ui/kit';
import { useCopy } from '../../../composables';
import { cx } from '../../../utils/cx';
import type { InspectorStateField } from '../../utils/state';

/**
 * Port of StateFieldEditor.vue: the copy menu, plus Edit Value when the page
 * allows editing this field (`onEdit` is only passed for those).
 */
export function StateFieldEditor({
    data,
    hovering,
    onEdit
}: {
    data: InspectorStateField;
    hovering: boolean;
    onEdit?: () => void;
}) {
    const { copy } = useCopy();
    const [popupVisible, setPopupVisible] = useState(false);
    const supported = typeof navigator !== 'undefined' && !!navigator.clipboard;
    return (
        <div className="flex pl-[5px]">
            <div className={cx(!hovering && !popupVisible && 'opacity-0')}>
                <Dropdown
                    buttonIcon={<IconSvg name="i-material-symbols:more-vert" />}
                    buttonProps={{ flat: true, size: 'mini' }}
                    disabled={!supported && !onEdit}
                    onVisibleChange={setPopupVisible}
                    popper={() => (
                        <div className="w-[160px] py-[5px]">
                            {onEdit ? (
                                <DropdownButton
                                    icon={
                                        <>
                                            <IconSvg name="i-material-symbols-edit" />
                                            Edit Value
                                        </>
                                    }
                                    onClick={onEdit}
                                />
                            ) : null}
                            {supported ? (
                                <>
                                    <DropdownButton
                                        icon={
                                            <>
                                                <IconSvg name="i-material-symbols-copy-all-rounded" />
                                                Copy Value
                                            </>
                                        }
                                        onClick={() =>
                                            copy(stringify(data.value))
                                        }
                                    />
                                    <DropdownButton
                                        icon={
                                            <>
                                                <IconSvg name="i-material-symbols-copy-all-rounded" />
                                                Copy Path
                                            </>
                                        }
                                        onClick={() => copy(data.key)}
                                    />
                                </>
                            ) : null}
                        </div>
                    )}
                />
            </div>
        </div>
    );
}

function stringify(value: unknown): string {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') {
        const custom = (
            value as { _custom?: { display?: string; value?: unknown } }
        )._custom;
        if (custom) {
            return custom.value === undefined
                ? String(custom.display ?? '')
                : JSON.stringify(custom.value);
        }
        return JSON.stringify(value);
    }
    return String(value);
}
