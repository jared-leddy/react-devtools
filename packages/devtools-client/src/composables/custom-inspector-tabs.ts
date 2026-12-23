import { useMemo } from 'react';
import { CUSTOM_INSPECTOR_TAB_VIEW } from '../constants/tab';
import type { CustomInspectorTab } from '../types';
import { useDevToolsState } from './devtools-state';

/** Port of `useCustomInspectorTabs()`: one tab per registered custom inspector. */
export function useCustomInspectorTabs(): CustomInspectorTab[] {
    const { customInspectors } = useDevToolsState();
    return useMemo(
        () =>
            customInspectors.map((inspector, order): CustomInspectorTab => ({
                category: 'modules',
                fallbackIcon: inspector.icon,
                icon: inspector.icon,
                name: inspector.id,
                order,
                path: `${CUSTOM_INSPECTOR_TAB_VIEW}/${inspector.id}`,
                pluginId: inspector.pluginId ?? '',
                title: inspector.label
            })),
        [customInspectors]
    );
}
