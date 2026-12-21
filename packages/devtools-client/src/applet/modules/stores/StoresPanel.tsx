import { useMemo } from 'react';
import type {
    CustomInspectorRecord,
    TimelineEventRecord
} from '@devtools/core/browser';
import {
    VirtualRouter,
    type VirtualRoute
} from '../../composables/virtual-router';
import { About } from './components/About';
import { StoreTimeline } from './components/StoreTimeline';
import { StoreView } from './components/StoreView';

const docLink = 'https://github.com/jared-leddy/react-devtools';
const githubRepoLink = 'https://github.com/jared-leddy/react-devtools';

/** Port of applet modules/pinia/index.vue: Store, Timeline and About views behind a virtual router. */
export function StoresPanel({
    events,
    inspector,
    layerIds
}: {
    events: TimelineEventRecord[];
    inspector: CustomInspectorRecord;
    layerIds: string[];
}) {
    const routes = useMemo<VirtualRoute[]>(
        () => [
            {
                icon: 'i-carbon-tree-view-alt',
                name: 'Store',
                path: '/store',
                render: () => (
                    <StoreView
                        docLink={docLink}
                        githubRepoLink={githubRepoLink}
                        inspector={inspector}
                    />
                )
            },
            {
                icon: 'i-mdi:timeline-clock-outline',
                name: 'Timeline',
                path: '/timeline',
                render: () => (
                    <StoreTimeline
                        docLink={docLink}
                        events={events}
                        githubRepoLink={githubRepoLink}
                        layerIds={layerIds}
                    />
                )
            },
            {
                name: 'About',
                path: '/',
                render: () => (
                    <About
                        docLink={docLink}
                        githubRepoLink={githubRepoLink}
                        title={`${inspector.label} DevTools`}
                    />
                )
            }
        ],
        [events, inspector, layerIds]
    );
    return (
        <div className="h-full w-full">
            <VirtualRouter defaultRoutePath="/store" routes={routes} />
        </div>
    );
}
