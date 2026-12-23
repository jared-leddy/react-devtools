import { IcIcon, Tooltip } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';

export interface TimelineLayer {
    id: string;
    label: string;
}

/**
 * Port of components/timeline/TimelineLayers.vue. Per-layer enable/disable is
 * not ported: the page records one React layer plus plugin layers and has no
 * per-layer switch to call. `onToggleRecording` is omitted when the session
 * cannot pause the page, which hides the recording control.
 */
export function TimelineLayers({
    data,
    onClear,
    onSelect,
    onToggleRecording,
    recording = true,
    selected
}: {
    data: TimelineLayer[];
    onClear: () => void;
    onSelect: (id: string) => void;
    onToggleRecording?: () => void;
    recording?: boolean;
    selected: string;
}) {
    return (
        <div className="flex h-full flex-col p-2">
            <div className="relative mb-1 flex w-full items-center justify-end border-b border-dashed border-base pb-1">
                {onToggleRecording && !recording ? (
                    <span className="absolute left-0 text-xs text-gray-300 dark:text-gray-500">
                        Not recording
                    </span>
                ) : null}
                <div className="flex items-center gap-2 px-1">
                    {onToggleRecording ? (
                        <Tooltip
                            placement="bottom-end"
                            popper={
                                recording ? 'Stop recording' : 'Start recording'
                            }
                        >
                            <div
                                aria-label={
                                    recording
                                        ? 'Stop recording'
                                        : 'Start recording'
                                }
                                aria-pressed={recording}
                                className="flex items-center gap-1"
                                onClick={onToggleRecording}
                                onKeyDown={(event) => {
                                    if (
                                        event.key === 'Enter' ||
                                        event.key === ' '
                                    ) {
                                        event.preventDefault();
                                        onToggleRecording();
                                    }
                                }}
                                role="button"
                                tabIndex={0}
                            >
                                <span
                                    className={cx(
                                        'inline-flex h-3.5 w-3.5 cursor-pointer rounded-full',
                                        recording
                                            ? 'animate-pulse bg-[#ef4444] shadow-[0_0_8px_#ef4444] motion-reduce:animate-none'
                                            : 'bg-black opacity-70 hover:opacity-100 dark:bg-white'
                                    )}
                                />
                            </div>
                        </Tooltip>
                    ) : null}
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
