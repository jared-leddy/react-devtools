import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Dropdown } from '@devtools/ui/kit';
import {
    getCategorizedTabs,
    useAllTabs,
    useDevtoolsClientState
} from '../../composables';
import { cx } from '../../utils/cx';
import { DockingPanel } from './DockingPanel';
import { ReactLogo } from './DevToolsLogo';
import { SideNavItem } from './SideNavItem';
import { TabIcon } from './TabIcon';
import { TabsGrid } from './TabsGrid';
import { IconSvg } from '@devtools/ui/kit';

const ITEM_HEIGHT = 45;

function useWindowHeight() {
    const [height, setHeight] = useState(window.innerHeight);
    useEffect(() => {
        const onResize = () => setHeight(window.innerHeight);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    return height;
}

/** Port of common/SideNav.vue. */
export function SideNav() {
    const [{ expandSidebar, scrollableSidebar, tabSettings }] =
        useDevtoolsClientState();
    const { enabledTabs, flattenedTabs } = useAllTabs();
    const containerRef = useRef<HTMLDivElement>(null);
    const windowHeight = useWindowHeight();
    const capacity = Math.max(
        0,
        Math.floor((windowHeight - 130) / ITEM_HEIGHT)
    );
    const inlineTabs = flattenedTabs.slice(0, capacity);
    const overflowTabs = flattenedTabs.slice(capacity);
    const categorizedInline = useMemo(
        () =>
            getCategorizedTabs(inlineTabs, enabledTabs, tabSettings.pinnedTabs),
        [enabledTabs, inlineTabs, tabSettings.pinnedTabs]
    );
    const categorizedOverflow = useMemo(
        () =>
            getCategorizedTabs(
                overflowTabs,
                enabledTabs,
                tabSettings.pinnedTabs
            ),
        [enabledTabs, overflowTabs, tabSettings.pinnedTabs]
    );
    const displayedTabs =
        scrollableSidebar || expandSidebar ? enabledTabs : categorizedInline;

    return (
        <nav
            aria-label="DevTools"
            className="ui-z-max-override bg-base border-base flex h-full flex-col items-start overflow-hidden border-r"
            ref={containerRef}
        >
            <div className="bg-base border-base sticky top-0 z-1 w-full border-b p-1">
                <Dropdown
                    distance={6}
                    placement="left-start"
                    popper={() => <DockingPanel />}
                    skidding={5}
                    trigger="click"
                >
                    <button
                        aria-label="DevTools panel options"
                        className={cx(
                            'hover:bg-active relative flex h-10 w-full items-center justify-center gap-2 p-2 select-none',
                            expandSidebar ? 'rounded pl-2.5' : 'rounded-xl'
                        )}
                        type="button"
                    >
                        <ReactLogo className="h-6 w-6" />
                        {expandSidebar ? (
                            <>
                                <span className="text-base-color text-lg font-semibold">
                                    DevTools
                                </span>
                                <div className="flex-auto" />
                                <IconSvg name="i-carbon-overflow-menu-vertical" />
                            </>
                        ) : null}
                    </button>
                </Dropdown>
            </div>

            <div className="no-scrollbar flex w-full flex-auto flex-col items-center gap-0.5 overflow-x-hidden overflow-y-auto p-1">
                {displayedTabs.map(([category, tabs], index) => (
                    <Fragment key={category.name}>
                        {index ? (
                            <div className="border-base my-1 h-px w-full border-b" />
                        ) : null}
                        {tabs
                            .filter((tab) => !tab.hidden)
                            .map((tab) => (
                                <SideNavItem
                                    key={tab.name}
                                    minimized={!expandSidebar}
                                    tab={tab}
                                />
                            ))}
                    </Fragment>
                ))}
                <div className="flex-auto" />
            </div>

            <div
                className={cx(
                    'ui-z-max-override bg-base border-base sticky bottom-0 flex w-full items-center gap-1 border-t p-1',
                    !expandSidebar && 'flex-none flex-col'
                )}
            >
                {overflowTabs.length && !scrollableSidebar && !expandSidebar ? (
                    <Dropdown
                        distance={6}
                        placement="left-end"
                        popper={() => (
                            <TabsGrid
                                categories={categorizedOverflow}
                                target="main"
                            />
                        )}
                    >
                        <button
                            aria-label={`More tabs (${overflowTabs.length})`}
                            className="hover:bg-active relative flex h-10 w-10 items-center justify-center rounded-xl p-1 select-none"
                            type="button"
                        >
                            <TabIcon
                                className="text-xl"
                                icon="i-carbon-overflow-menu-vertical"
                                showTitle={false}
                                title="More tabs"
                            />
                            <div className="border-base absolute right-0 bottom-0 flex h-4 w-4 items-center justify-center rounded-full border text-[9px]">
                                <span className="translate-y-[0.5px]">
                                    {overflowTabs.length}
                                </span>
                            </div>
                        </button>
                    </Dropdown>
                ) : null}
                <SideNavItem
                    minimized={!expandSidebar}
                    tab={{
                        icon: 'i-carbon-settings-adjust',
                        name: 'settings',
                        path: '/settings',
                        title: 'Settings'
                    }}
                />
            </div>
        </nav>
    );
}
