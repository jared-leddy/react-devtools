import { useMemo } from 'react';
import type { CustomInspectorRecord } from '@devtools/core/browser';
import { useDevToolsState } from '../../../composables';
import {
    VirtualRouter,
    type VirtualRoute
} from '../../composables/virtual-router';
import { inspectorLayerIds } from '../../utils/inspector';
import { StoreTimeline } from '../stores/components/StoreTimeline';
import { StoreView } from '../stores/components/StoreView';
import { About as InspectorAbout } from './components/About';

const docLink = 'https://github.com/jared-leddy/react-devtools';

/**
 * Port of applet modules/custom-inspector/index.vue: State, Timeline and
 * About behind a virtual router. State and Timeline reuse the Stores views,
 * which already render any inspector record. The session has no plugin
 * settings, so there is no Settings route.
 */
export function CustomInspectorPanel({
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
                name: 'State',
                path: '/state',
                render: () => (
                    <StoreView docLink={docLink} inspector={inspector} />
                )
            },
            ...(layerIds.length
                ? [
                      {
                          icon: 'i-mdi:timeline-clock-outline',
                          name: 'Timeline',
                          path: '/timeline',
                          render: () => (
                              <StoreTimeline
                                  docLink={docLink}
                                  events={events ?? []}
                                  layerIds={layerIds}
                              />
                          )
                      }
                  ]
                : []),
            {
                name: 'About',
                path: '/about',
                render: () => (
                    <InspectorAbout
                        hasTimeline={layerIds.length > 0}
                        label={inspector.label}
                    />
                )
            }
        ],
        [events, inspector, layerIds]
    );
    return (
        <div className="h-full w-full">
            <VirtualRouter defaultRoutePath="/state" routes={routes} />
        </div>
    );
}
