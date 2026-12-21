import type { ComponentType } from 'react';
import { CUSTOM_INSPECTOR_TAB_VIEW, CUSTOM_TAB_VIEW } from '../constants/tab';
import { EmptyPane } from '../components/common/EmptyPane';
import { AssetsPage } from './assets';
import { ComponentsPage } from './components';
import { CustomInspectorTabViewPage } from './custom-inspector-tab-view';
import { CustomTabViewPage } from './custom-tab-view';
import { GraphPage } from './graph';
import { OverviewPage } from './overview';
import { PagesPage } from './pages';
import { SettingsPage } from './settings';
import { StoresPage } from './stores';
import { TimelinePage } from './timeline';

/**
 * Pages by tab path. Each page is added here as it is ported from
 * `client/src/pages/*.vue` (see docs/port/MANIFEST.md). Until then the route
 * renders `NotPortedPage`.
 */
export const pageRegistry: Record<string, ComponentType> = {
    assets: AssetsPage,
    components: ComponentsPage,
    [CUSTOM_INSPECTOR_TAB_VIEW]: CustomInspectorTabViewPage,
    [CUSTOM_TAB_VIEW]: CustomTabViewPage,
    graph: GraphPage,
    overview: OverviewPage,
    pages: PagesPage,
    settings: SettingsPage,
    stores: StoresPage,
    timeline: TimelinePage
};

export function NotPortedPage() {
    return (
        <EmptyPane icon="i-carbon-queued">
            This page is not ported yet.
        </EmptyPane>
    );
}

export function getPageComponent(path: string): ComponentType {
    return pageRegistry[path.replace(/^\//, '')] ?? NotPortedPage;
}
