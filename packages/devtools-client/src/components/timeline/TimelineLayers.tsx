import { IcIcon, Tooltip } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';

export interface TimelineLayer {
    id: string;
    label: string;
}

/**
 * Port of components/timeline/TimelineLayers.vue. Recording and per-layer
 * enable/disable are RPC calls to the Vue backend; the session has neither,
 * so only layer selection and clear remain.
 */
export function TimelineLayers({
    data,
    onClear,
    onSelect,
    selected
}: {
    data: TimelineLayer[];
    onClear: () => void;
    onSelect: (id: string) => void;
    selected: string;
}) {
    return (
        <div className="flex h-full flex-col p-2">
            <div className="relative mb-1 flex w-full items-center justify-end border-b border-dashed border-base pb-1">
                <div className="flex items-center gap-2 px-1">
                    <Tooltip
                        placement="bottom-end"
                        popper="Clear all timelines"
                    >
                        <div
                            className="flex items-center gap-1"
                            onClick={onClear}
                        >
                            <IcIcon
                                className="cursor-pointer text-xl opacity-70 hover:opacity-100"
                                name="baseline-delete"
                            />
                        </div>
                    </Tooltip>
                    <Tooltip
                        placement="bottom-end"
                        popper={
                            <p style={{ width: 285 }}>
                                Timeline events can cause significant
                                performance overhead in large applications, so
                                we recommend enabling it only when needed and
                                on-demand.{' '}
                            </p>
                        }
                    >
                        <div className="flex items-center gap-1">
                            <IcIcon
                                className="cursor-pointer text-xl opacity-70 hover:opacity-100"
                                name="baseline-tips-and-updates"
                            />
                        </div>
                    </Tooltip>
                </div>
            </div>
            <ul className="p-2">
                {data.map((item) => (
                    <li
                        className={cx(
                            'selectable-item group relative',
                            item.id === selected && 'active'
                        )}
                        key={item.id}
                        onClick={() => onSelect(item.id)}
                    >
                        {item.label}
                    </li>
                ))}
            </ul>
        </div>
    );
}
