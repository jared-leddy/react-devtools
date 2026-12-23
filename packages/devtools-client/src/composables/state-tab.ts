import { useMemo } from 'react';
import type { CustomTab } from '@devtools/kit';
import { getBuiltinTab, viteOnlyTabs } from '../constants/tab';
import type { ModuleBuiltinTab } from '../types';
import { useCustomInspectorTabs } from './custom-inspector-tabs';
import { useDevToolsState } from './devtools-state';
import { isInChromePanel, isInElectron } from './host';
import { useDevtoolsClientState, type TabSettings } from './state';

export type { TabSettings };

export interface CategorizedTab extends ModuleBuiltinTab {
    hidden: boolean;
}

export interface CategorizedCategory {
    hidden: boolean;
    name: string;
}

export type CategorizedTabs = [CategorizedCategory, CategorizedTab[]][];
type AnyTab = CustomTab | ModuleBuiltinTab;

/** Port of `useAllTabs()`: every tab, grouped by category, filtered by the user's tab settings. */
export function useAllTabs() {
    const { tabs: customTabs, vitePluginDetected } = useDevToolsState();
    const customInspectorTabs = useCustomInspectorTabs();
    const [{ tabSettings }] = useDevtoolsClientState();

    return useMemo(() => {
        const hostless = isInElectron() || isInChromePanel();
        const allTabs: [string, AnyTab[]][] = getBuiltinTab(
            vitePluginDetected,
            hostless,
            customInspectorTabs
        );
        customTabs.forEach((tab) => {
            const entry = allTabs.find(
                ([category]) => category === tab.category
            );
            if (!entry || entry[1].some((item) => item.name === tab.name))
                return;
            if (
                (!vitePluginDetected || hostless) &&
                viteOnlyTabs.includes(tab.name)
            )
                return;
            entry[1].push({ ...tab });
        });
        const flattenedTabs = allTabs.flatMap(([, tabs]) => tabs);

        const { hiddenTabCategories, hiddenTabs, pinnedTabs } = tabSettings;
        const pinnedHidden = hiddenTabCategories.includes('pinned');
        const categorizedTabs = allTabs.reduce<CategorizedTabs>(
            (previous, [category, tabs]) => {
                const data: [CategorizedCategory, CategorizedTab[]] = [
                    { hidden: false, name: category },
                    []
                ];
                const categoryHidden = hiddenTabCategories.includes(category);
                tabs.forEach((tab) => {
                    const tabHidden = hiddenTabs.includes(tab.name);
                    const entry = tab as CategorizedTab;
                    if (pinnedTabs.includes(tab.name))
                        previous[0][1].push({
                            ...entry,
                            hidden: tabHidden || pinnedHidden
                        });
                    else
                        data[1].push({
                            ...entry,
                            hidden: tabHidden || categoryHidden
                        });
                });
                data[0].hidden = data[1].every((tab) => tab.hidden);
                previous.push(data);
                return previous;
            },
            [[{ hidden: false, name: 'pinned' }, []]]
        );
        categorizedTabs[0][0].hidden = categorizedTabs[0][1].every(
            (tab) => tab.hidden
        );
        categorizedTabs[0][1].sort(
            (a, b) => pinnedTabs.indexOf(a.name) - pinnedTabs.indexOf(b.name)
        );
        const enabledTabs = categorizedTabs.reduce<CategorizedTabs>(
            (previous, [meta, tabs]) => {
                if (meta.hidden) return previous;
                const visible = tabs.filter((tab) => !tab.hidden);
                if (visible.length) previous.push([meta, visible]);
                return previous;
            },
            []
        );
        const enabledFlattenTabs = enabledTabs.flatMap(([, tabs]) => tabs);
        return {
            categorizedTabs,
            enabledFlattenTabs,
            enabledTabs,
            flattenedTabs
        };
    }, [customInspectorTabs, customTabs, tabSettings, vitePluginDetected]);
}

/** Port of `getCategorizedTabs(flattenTabs, enabledTabs)`; takes plain values and the pinned list. */
export function getCategorizedTabs(
    flattenTabs: AnyTab[],
    enabledTabs: CategorizedTabs,
    pinnedTabs: string[]
): CategorizedTabs {
    const categories: CategorizedTabs = [];
    enabledTabs.forEach(([{ hidden, name: categoryName }, tabs]) => {
        tabs.forEach((tab) => {
            if (!flattenTabs.some((item) => item.name === tab.name)) return;
            const name = pinnedTabs.includes(tab.name)
                ? 'pinned'
                : categoryName || 'app';
            const existing = categories.find(([meta]) => meta.name === name);
            if (existing) existing[1].push(tab);
            else categories.push([{ hidden, name }, [tab]]);
        });
    });
    const pinned = categories.find(([meta]) => meta.name === 'pinned');
    pinned?.[1].sort(
        (a, b) => pinnedTabs.indexOf(a.name) - pinnedTabs.indexOf(b.name)
    );
    return categories;
}
