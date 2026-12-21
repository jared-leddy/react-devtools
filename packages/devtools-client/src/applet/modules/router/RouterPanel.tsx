import { useMemo } from 'react';
import type { CustomInspectorRecord } from '@devtools/core/browser';
import { useDevToolsState } from '../../../composables';
import {
    VirtualRouter,
    type VirtualRoute
} from '../../composables/virtual-router';
import { inspectorLayerIds } from '../../utils/inspector';
import { StoreTimeline } from '../stores/components/StoreTimeline';
import { About } from './components/About';
import { RoutesView } from './components/RoutesView';

const repoLink = 'https://github.com/jared-leddy/react-devtools';

/** Port of applet modules/router/index.vue: Routes, Timeline and About behind a virtual router. */
export function RouterPanel({
    inspector
}: {
    inspector: CustomInspectorRecord;
}) {
    const { state } = useDevToolsState();
    const events = state?.timelineEvents;
    const layers = state?.timelineLayers;
    const layerIds = useMemo(
        () => inspectorLayerIds(inspector, layers ?? []),
        [inspector, layers]
    );
    const routes = useMemo<VirtualRoute[]>(
        () => [
            {
                icon: 'i-carbon-tree-view-alt',
                name: 'Routes',
                path: '/routes',
                render: () => <RoutesView inspector={inspector} />
            },
            {
                icon: 'i-mdi:timeline-clock-outline',
                name: 'Timeline',
                path: '/timeline',
                render: () => (
                    <StoreTimeline
                        docLink={repoLink}
                        events={events ?? []}
                        githubRepoLink={repoLink}
                        layerIds={layerIds}
                    />
                )
            },
            {
                icon: 'i-ri-route-line',
                name: 'About',
                path: '/about',
                render: () => <About />
            }
        ],
        [events, inspector, layerIds]
    );
    return (
        <div className="h-full w-full">
            <VirtualRouter defaultRoutePath="/routes" routes={routes} />
        </div>
    );
}
