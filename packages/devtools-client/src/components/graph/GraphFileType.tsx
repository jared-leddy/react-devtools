import { useState } from 'react';
import { IconSvg } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';
import { capitalizeFileTypes, fileTypes } from '../../utils/graph';

/** Port of components/graph/GraphFileType.vue (the legend). */
export function GraphFileType() {
    const [show, setShow] = useState(true);
    return (
        <div
            data-graph-legend=""
            className={cx(
                'group glass-effect border-base absolute bottom-0 grid w-[260px] grid-cols-3 gap-2 rounded-tr-lg border border-l-0 px-4 py-2 text-[0.875rem] transition-transform duration-300',
                !show &&
                    'translate-x-[calc(-100%+30px)] translate-y-[calc(100%-30px)]'
            )}
        >
            <div
                className={cx(
                    'group absolute right-0 flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-tr-lg bg-primary-500 text-white transition-opacity',
                    show && 'rounded-bl-lg opacity-0 group-hover:opacity-100'
                )}
                onClick={() => setShow(!show)}
                role="button"
                title="Toggle file types"
            >
                <IconSvg
                    className={cx('transition-transform', show && 'rotate-45')}
                    name={
                        show
                            ? 'i-material-symbols-arrow-downward-alt'
                            : 'i-mdi-file-outline'
                    }
                />
            </div>
            {Object.entries(fileTypes).map(([key, value]) => (
                <div className="flex items-center gap-2" key={key}>
                    <div
                        className="h-[12px] w-[12px] rounded-full"
                        style={{ backgroundColor: value.color }}
                    />
                    <span
                        className={
                            capitalizeFileTypes.includes(key)
                                ? 'capitalize'
                                : 'uppercase'
                        }
                    >
                        {key}
                    </span>
                </div>
            ))}
        </div>
    );
}
