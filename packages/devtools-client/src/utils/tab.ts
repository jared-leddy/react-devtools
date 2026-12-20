import type { CustomTab } from '@devtools/kit';
import { CUSTOM_TAB_VIEW } from '../constants/tab';
import type { ModuleBuiltinTab } from '../types';

/** Route of a tab, as computed in SideNavItem.vue. */
export function getTabPath(tab: CustomTab | ModuleBuiltinTab): string {
    if ('path' in tab && tab.path)
        return `${tab.path.startsWith('/') ? '' : '/'}${tab.path}`;
    return `/${CUSTOM_TAB_VIEW}/${tab.name}`;
}
