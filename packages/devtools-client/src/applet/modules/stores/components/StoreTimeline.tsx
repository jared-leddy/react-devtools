import { useMemo } from 'react';
import type { TimelineEventRecord } from '@devtools/core/browser';
import { Timeline } from '../../../components/timeline/Timeline';
import { DevToolsHeader } from '../../../components/DevToolsHeader';
import { Navbar } from '../../../components/Navbar';

/** Port of applet modules/pinia/components/timeline/Index.vue: the Timeline for the stores' layers. */
export function StoreTimeline({
    docLink,
    events,
    githubRepoLink,
    layerIds
}: {
    docLink: string;
    events: TimelineEventRecord[];
    githubRepoLink?: string;
    layerIds: string[];
}) {
    const filtered = useMemo(
        () => events.filter((event) => layerIds.includes(event.layerId)),
        [events, layerIds]
    );
    return (
        <Timeline
            events={filtered}
            header={
                <DevToolsHeader
                    docLink={docLink}
                    githubRepoLink={githubRepoLink}
                >
                    <Navbar />
                </DevToolsHeader>
            }
        />
    );
}
