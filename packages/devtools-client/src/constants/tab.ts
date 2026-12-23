import { isStoresInspector } from '../applet/utils/inspector';
import type { ModuleBuiltinTab } from '../types';

export const CUSTOM_TAB_VIEW = 'custom-tab-view';
export const CUSTOM_INSPECTOR_TAB_VIEW = 'custom-inspector-tab-view';

/** Tabs that only exist when the Vite plugin supplies the data. */
export const viteOnlyTabs = ['assets', 'graph', 'vite-inspect'];

/** Port of client/src/constants/tab.ts with the Vue-only tabs replaced (Pinia becomes Stores). */
export const builtinTab: [string, ModuleBuiltinTab[]][] = [
    [
        'app',
        [
            {
                icon: 'i-carbon-information',
                name: 'overview',
                order: -100,
                path: 'overview',
                title: 'Overview'
            },
            {
                icon: 'i-carbon-assembly-cluster',
                name: 'components',
                order: -100,
                path: 'components',
                title: 'Components'
            },
            {
                icon: 'i-carbon-tree-view-alt',
                name: 'pages',
                order: -100,
                path: 'pages',
                title: 'Pages'
            },
            {
                icon: 'i-carbon-roadmap',
                name: 'Timeline',
                order: -100,
                path: 'timeline',
                title: 'Timeline'
            },
            {
                icon: 'i-carbon-image-copy',
                name: 'assets',
                order: -100,
                path: 'assets',
                title: 'Assets'
            }
        ]
    ],
    [
        'modules',
        [
            {
                icon: 'i-ri-route-line',
                name: 'router',
                order: -100,
                path: 'router',
                title: 'Router'
            },
            {
                icon: 'i-carbon-data-base',
                name: 'stores',
                order: -100,
                path: 'stores',
                title: 'Stores'
            }
        ]
    ],
    [
        'advanced',
        [
            {
                icon: 'i-carbon-network-4',
                name: 'graph',
                order: -100,
                path: 'graph',
                title: 'Graph'
            }
        ]
    ]
];

export function getBuiltinTab(
    viteDetected: boolean,
    inChromePanelOrElectron: boolean,
    customInspectorTabs: ModuleBuiltinTab[]
): [string, ModuleBuiltinTab[]][] {
    const tabs = builtinTab.map(
        ([category, items]): [string, ModuleBuiltinTab[]] => [
            category,
            items.map((item) => ({ ...item }))
        ]
    );
    tabs.forEach((entry) => {
        if (entry[0] !== 'modules') return;
        entry[1] = entry[1].filter((tab) => {
            if (tab.name === 'router')
                return customInspectorTabs.some((item) =>
                    item.name.startsWith('router-inspector')
                );
            if (tab.name === 'stores')
                return customInspectorTabs.some((item) =>
                    isStoresInspector({ id: item.name })
                );
            return true;
        });
        entry[1] = [
            ...entry[1],
            ...customInspectorTabs.filter(
                (item) =>
                    !(
                        item.name.startsWith('router-inspector') ||
                        isStoresInspector({ id: item.name })
                    )
            )
        ];
    });
    return viteDetected && !inChromePanelOrElectron
        ? tabs
        : tabs.map(([category, items]) => [
              category,
              items.filter((tab) => !viteOnlyTabs.includes(tab.name))
          ]);
}
