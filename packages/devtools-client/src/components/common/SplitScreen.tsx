import { useLocation } from 'react-router';
import type { CustomTab } from '@devtools/kit';
import { Button, Card, Dropdown, IconSvg, Tooltip } from '@devtools/ui/kit';
import {
    updateDevtoolsClientState,
    useAllTabs,
    useDevtoolsClientState
} from '../../composables';
import type { ModuleBuiltinTab } from '../../types';
import {
    CUSTOM_INSPECTOR_TAB_VIEW,
    CUSTOM_TAB_VIEW
} from '../../constants/tab';
import { getPageComponent } from '../../pages/registry';
import { CustomTabComponent } from '../CustomTabComponent';
import { TabIcon } from './TabIcon';
import { TabsGrid } from './TabsGrid';

function getRouteTabName(path: string) {
    if (path.startsWith(`/${CUSTOM_TAB_VIEW}/`))
        return path.slice(CUSTOM_TAB_VIEW.length + 2);
    if (path.startsWith(`/${CUSTOM_INSPECTOR_TAB_VIEW}/`))
        return path.slice(CUSTOM_INSPECTOR_TAB_VIEW.length + 2);
    return path.startsWith('/') ? path.slice(1) : path;
}

function close() {
    updateDevtoolsClientState((state) => ({
        splitScreen: { ...state.splitScreen, enabled: false }
    }));
}

/** Port of common/SplitScreen.vue. */
export function SplitScreen() {
    const [{ splitScreen }] = useDevtoolsClientState();
    const { enabledTabs, flattenedTabs } = useAllTabs();
    const { pathname } = useLocation();
    const mainViewName = getRouteTabName(pathname);
    const current = flattenedTabs.find((tab) => tab.name === splitScreen.view);
    const currentTab =
        current && current.name === mainViewName ? undefined : current;
    const grid = (
        <TabsGrid
            categories={enabledTabs}
            disabledItems={[mainViewName]}
            target="side"
        />
    );
    const isCustomTab = (tab: CustomTab | ModuleBuiltinTab): tab is CustomTab =>
        Boolean((tab as CustomTab).view);
    const PageComponent =
        currentTab && 'path' in currentTab && currentTab.path
            ? getPageComponent(currentTab.path)
            : undefined;

    return (
        <div className="h-full h-screen overflow-hidden">
            {currentTab ? (
                <div className="navbar-glass border-base z-99 flex gap-1 border-b px-4 py-3">
                    <Dropdown
                        distance={12}
                        placement="bottom-start"
                        popper={() => grid}
                        skidding={5}
                        trigger="click"
                    >
                        <div className="flex cursor-pointer items-center gap-2">
                            <IconSvg
                                className="text-sm opacity-50"
                                name="i-carbon-chevron-down"
                            />
                            <TabIcon
                                className="text-xl"
                                fallback={
                                    (currentTab as ModuleBuiltinTab)
                                        .fallbackIcon
                                }
                                icon={currentTab.icon}
                                showTitle={false}
                                title={currentTab.name}
                            />
                            <span className="capitalize">
                                {currentTab.name}
                            </span>
                        </div>
                    </Dropdown>
                    <div className="flex-auto" />
                    <Tooltip popper="Close split screen">
                        <button
                            className="hover:bg-active cursor-pointer px-1"
                            onClick={close}
                            title="Close split screen"
                            type="button"
                        >
                            <IconSvg name="i-carbon-side-panel-open" />
                        </button>
                    </Tooltip>
                </div>
            ) : null}
            {currentTab && isCustomTab(currentTab) ? (
                <CustomTabComponent
                    className="h-[calc(100%-50px)] overflow-auto"
                    iframeInline
                    tab={currentTab}
                />
            ) : currentTab && PageComponent ? (
                <div className="h-[calc(100%-50px)] overflow-auto">
                    <PageComponent key={`tab-${currentTab.name}`} />
                </div>
            ) : (
                <div className="ui-fcc h-full w-full">
                    <div>
                        <span className="text-lg opacity-50">
                            Select a tab to start
                        </span>
                        <Card className="bg-base px-4 py-2">{grid}</Card>
                        <Button
                            className="mt-2"
                            onClick={close}
                            outlined
                            variant="warning"
                        >
                            Close Split Screen
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
