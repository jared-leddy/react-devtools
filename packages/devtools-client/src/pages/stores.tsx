import { useMemo } from 'react';
import { EmptyPane } from '../components/common/EmptyPane';
import { StoresPanel } from '../applet/modules/stores/StoresPanel';
import { useDevToolsState } from '../composables';
import { isStoresInspector } from '../applet/utils/inspector';

const none: never[] = [];

/** Port of client/src/pages/pinia.vue: the Stores tab over the registered stores inspector. */
export function StoresPage() {
    const { customInspectors, state } = useDevToolsState();
    const inspector = customInspectors.find(isStoresInspector);
    const layers = state?.timelineLayers ?? none;
    const layerIds = useMemo(() => {
        const prefix = inspector?.id.replace(/-?stores?$/, '') ?? '';
        return layers
            .filter((layer) =>
                prefix
                    ? layer.id === prefix || layer.id.startsWith(`${prefix}-`)
                    : layer.id.includes('store')
            )
            .map((layer) => layer.id);
    }, [inspector?.id, layers]);
    if (!inspector)
        return (
            <EmptyPane icon="i-carbon-queued">
                No stores inspector registered.
            </EmptyPane>
        );
    return (
        <StoresPanel
            events={state?.timelineEvents ?? none}
            inspector={inspector}
            layerIds={layerIds}
        />
    );
}
