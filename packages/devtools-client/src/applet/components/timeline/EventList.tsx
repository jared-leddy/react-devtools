import { useEffect, useMemo, useRef } from 'react';
import type { TimelineEventRecord } from '@devtools/core/browser';
import { formatTime } from '../../utils/date';

const colors = ['#3e5770', '#42b983', '#0098c4'];

export interface TimelineListItem {
    color: string;
    event: TimelineEventRecord;
    id: number;
}

/** Port of the colour grouping in EventList.vue: a new colour starts whenever the group id changes. */
export function toListItems(data: TimelineEventRecord[]): TimelineListItem[] {
    let colorIndex = -1;
    let currentGroupId: string | undefined = '0';
    return data.map((event, id) => {
        if (event.groupId !== currentGroupId || colorIndex === -1)
            colorIndex = (colorIndex + 1) % colors.length;
        currentGroupId = event.groupId ?? currentGroupId;
        return { color: colors[colorIndex] ?? colors[0]!, event, id };
    });
}

/** Port of applet components/timeline/EventList.vue (without the virtual scroller). */
export function EventList({
    data,
    onSelect,
    selected
}: {
    data: TimelineEventRecord[];
    onSelect: (index: number) => void;
    selected: number;
}) {
    const items = useMemo(() => toListItems(data), [data]);
    const end = useRef<HTMLLIElement>(null);
    useEffect(() => {
        end.current?.scrollIntoView?.({ block: 'nearest' });
    }, [items.length]);
    return (
        <div className="p-3">
            <ul>
                {items.map((item) => (
                    <li key={item.id}>
                        <div
                            className="relative mb-7 h-6 cursor-pointer"
                            onClick={() => onSelect(item.id)}
                            style={{
                                color: selected === item.id ? item.color : ''
                            }}
                        >
                            <span
                                className="absolute top-1.5 inline-block h-3 w-3 rounded-full border"
                                style={{ border: `3px solid ${item.color}` }}
                            />
                            {item.id < items.length - 1 ? (
                                <span className="absolute top-4.5 left-[5px] h-10 w-0 border-l-2 border-solid border-gray-200" />
                            ) : null}
                            <p className="flex h-full items-center truncate pl-5">
                                <span className="absolute top-5 pr-2 text-[0.75rem] opacity-40">
                                    [{formatTime(item.event.time ?? 0)}]
                                </span>
                                {item.event.title}
                                <span className="pl-2 opacity-30">
                                    {item.event.subtitle}
                                </span>
                            </p>
                        </div>
                    </li>
                ))}
                <li ref={end} />
            </ul>
        </div>
    );
}
