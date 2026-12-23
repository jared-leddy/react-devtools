import { useEffect, useMemo, useRef, useState } from 'react';
import { Pane, Splitpanes } from '../components/common/Splitpanes';
import { Timeline } from '../applet/components/timeline/Timeline';
import { TimelineLayers } from '../components/timeline/TimelineLayers';
import { useDevToolsState } from '../composables';
import { useDevToolsSession } from '../session';

const none: never[] = [];

/** Port of client/src/pages/timeline.vue, fed by the session's timeline layers and events. */
export function TimelinePage() {
    const { state } = useDevToolsState();
    const session = useDevToolsSession();
    const recording = state?.timelineRecording ?? true;
    const dropped = state?.timelineDropped ?? 0;
    const layers = state?.timelineLayers ?? none;
    const allEvents = state?.timelineEvents ?? none;
    const [activeLayer, setActiveLayer] = useState('');
    const [cleared, setCleared] = useState(0);
    const splitRef = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const node = splitRef.current;
        if (!node) return undefined;
        const update = () => setWidth(node.getBoundingClientRect().width);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        if (!activeLayer && layers[0]) setActiveLayer(layers[0].id);
    }, [activeLayer, layers]);
    const events = useMemo(
        () => allEvents.slice(cleared).filter((e) => e.layerId === activeLayer),
        [activeLayer, allEvents, cleared]
    );
    const clear = () => {
        if (session?.clearTimeline) void session.clearTimeline();
        else setCleared(allEvents.length);
    };
    const toggleRecording = session?.setTimelineRecording
        ? () => void session.setTimelineRecording?.(!recording)
        : undefined;
    return (
        <div className="h-full w-full" ref={splitRef}>
            <Splitpanes
                className="flex-1 overflow-auto"
                horizontal={width > 0 && width < 700}
            >
                <Pane className="h-full" size={35}>
                    <div className="flex h-full flex-col">
                        <div className="no-scrollbar flex h-full gap-2 overflow-scroll select-none">
                            <TimelineLayers
                                data={layers}
                                onClear={clear}
                                onSelect={setActiveLayer}
                                onToggleRecording={toggleRecording}
                                recording={recording}
                                selected={activeLayer}
                            />
                        </div>
                    </div>
                </Pane>
                <Pane className="relative h-full" size={65}>
                    <div className="flex h-full flex-col p-2">
                        {dropped > 0 ? (
                            <p className="px-3 pb-1 text-xs opacity-50">
                                {dropped} older event{dropped === 1 ? '' : 's'}{' '}
                                dropped to keep the timeline bounded.
                            </p>
                        ) : null}
                        <Timeline
                            emptyNote={
                                recording
                                    ? 'React commits appear here as the page updates.'
                                    : 'Recording is paused. Start recording to capture React commits.'
                            }
                            events={events}
                        />
                    </div>
                </Pane>
            </Splitpanes>
        </div>
    );
}
