import { useMemo, useState, type ReactNode } from 'react';
import type { TimelineEventRecord } from '@devtools/core/browser';
import { Pane, Splitpanes } from '../../../components/common/Splitpanes';
import { ExpandedProvider } from '../../composables/toggle-expanded';
import type { InspectorStateField } from '../../utils/state';
import { Empty } from '../Empty';
import { RootStateViewer } from '../state/RootStateViewer';
import { EventList } from './EventList';

function toFields(
    type: string,
    entries: Array<[string, unknown]>
): InspectorStateField[] {
    return entries.map(([key, value]) => ({
        editable: false,
        key,
        stateType: type,
        value
    }));
}

/** Port of applet components/timeline/index.vue (header and recording switcher hidden, as the client page uses it). */
export function Timeline({
    events,
    header
}: {
    events: TimelineEventRecord[];
    header?: ReactNode;
}) {
    const [selected, setSelected] = useState(0);
    const info = events[selected];
    const displayed = useMemo(() => {
        const data = (info?.data ?? {}) as Record<string, unknown>;
        const result: Record<string, InspectorStateField[]> = {
            'Event Info': toFields('Event Info', Object.entries(data))
        };
        if (info?.groupId !== undefined) {
            const group = events.filter((e) => e.groupId === info.groupId);
            const duration =
                (group[group.length - 1]?.time ?? 0) - (group[0]?.time ?? 0);
            result['Group Info'] = toFields('Group Info', [
                ['events', group.length],
                ...(duration
                    ? [['duration', `${duration}ms`] as [string, unknown]]
                    : [])
            ]);
        }
        return result;
    }, [events, info]);
    return (
        <div className="relative flex h-full flex-col">
            {header}
            {events.length ? (
                <div className="flex-1 overflow-hidden">
                    <ExpandedProvider id="timeline-state" initial={['0', '1']}>
                        <Splitpanes className="h-full">
                            <Pane className="h-full" size={40}>
                                <div className="no-scrollbar h-full overflow-scroll select-none">
                                    <EventList
                                        data={events}
                                        onSelect={setSelected}
                                        selected={selected}
                                    />
                                </div>
                            </Pane>
                            <Pane size={60}>
                                <div className="no-scrollbar h-full overflow-scroll">
                                    <RootStateViewer
                                        className="p-3"
                                        data={displayed}
                                        disableEdit
                                        expandedStateId="timeline-state"
                                        inspectorId=""
                                        nodeId=""
                                    />
                                </div>
                            </Pane>
                        </Splitpanes>
                    </ExpandedProvider>
                </div>
            ) : (
                <Empty className="flex-1">No events</Empty>
            )}
        </div>
    );
}
