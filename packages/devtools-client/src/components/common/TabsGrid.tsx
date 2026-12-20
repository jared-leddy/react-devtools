import { Fragment } from 'react';
import type { CategorizedTabs } from '../../composables/state-tab';
import { SideNavItem } from './SideNavItem';

export interface TabsGridProps {
    categories: CategorizedTabs;
    disabledItems?: string[];
    target: 'main' | 'side';
}

/** Port of common/TabsGrid.vue. */
export function TabsGrid({ categories, disabledItems, target }: TabsGridProps) {
    return (
        <div className="flex max-w-80 flex-col gap-1 py-1">
            {categories.map(([category, tabs], index) =>
                tabs.length ? (
                    <Fragment key={category.name}>
                        {index ? (
                            <div className="border-base h-px border-b" />
                        ) : null}
                        <div className="flex flex-wrap px-1">
                            {tabs.map((tab) => (
                                <SideNavItem
                                    disabled={disabledItems?.includes(tab.name)}
                                    key={tab.name}
                                    tab={tab}
                                    target={target}
                                />
                            ))}
                        </div>
                    </Fragment>
                ) : null
            )}
        </div>
    );
}
