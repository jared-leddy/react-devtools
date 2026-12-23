import type { CustomTab } from '@devtools/kit';

/** Port of client/src/types/tab.ts. `show`/`badge` return plain values (no refs). */
export interface ModuleBuiltinTab extends Pick<
    CustomTab,
    'category' | 'icon' | 'name' | 'title'
> {
    badge?: () => number | string | undefined;
    fallbackIcon?: string;
    onClick?: () => void;
    order?: number;
    path: string;
    show?: () => unknown;
}

export interface CustomInspectorTab extends ModuleBuiltinTab {
    pluginId: string;
}
