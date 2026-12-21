import { useMemo } from 'react';
import { useDevToolsState } from '../../composables';

export interface CustomInspectorType {
    homepage: string | undefined;
    icon: string | undefined;
    id: string;
    label: string;
    logo: string | undefined;
    packageName: string | undefined;
    pluginId: string | undefined;
}

/**
 * Port of `useCustomInspector`. Vue subscribes to an `INSPECTOR_UPDATED` RPC
 * event; the session already re-renders on change, so the registered
 * inspectors are derived straight from `state.customInspectors` (deduplicated
 * by id, as `register` does).
 */
export function useCustomInspector() {
    const { state } = useDevToolsState();
    const customInspectors = state?.customInspectors;
    const registeredInspector = useMemo<CustomInspectorType[]>(() => {
        const seen = new Set<string>();
        const list: CustomInspectorType[] = [];
        for (const inspector of customInspectors ?? []) {
            if (seen.has(inspector.id)) continue;
            seen.add(inspector.id);
            list.push({
                homepage: undefined,
                icon: inspector.icon,
                id: inspector.id,
                label: inspector.label,
                logo: undefined,
                packageName: undefined,
                pluginId: inspector.pluginId
            });
        }
        return list;
    }, [customInspectors]);
    return { registeredInspector };
}
