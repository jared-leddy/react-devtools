import { useState } from 'react';
import { Dropdown, DropdownButton, IconSvg } from '@devtools/ui/kit';
import { useCopy } from '../../../composables';
import { cx } from '../../../utils/cx';
import { toCopyText, toPathText } from '../../utils/copy';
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
                    buttonProps={{
                        'aria-label': 'More actions',
                        flat: true,
                        size: 'mini'
                    }}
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
                                            copy(toCopyText(data.value))
                                        }
                                    />
                                    <DropdownButton
                                        icon={
                                            <>
                                                <IconSvg name="i-material-symbols-copy-all-rounded" />
                                                Copy Path
                                            </>
                                        }
                                        onClick={() =>
                                            copy(
                                                toPathText(
                                                    data.path ?? [data.key]
                                                )
                                            )
                                        }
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
