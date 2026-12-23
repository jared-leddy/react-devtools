import { useMemo, useState } from 'react';
import { Input } from '@devtools/ui/kit';
import { Pane, Splitpanes } from '../components/common/Splitpanes';
import { SectionBlock } from '../components/common/SectionBlock';
import { RoutesTable } from '../components/pages/RoutesTable';
import { useDevToolsState } from '../composables';
import { cx } from '../utils/cx';
import { matchRoutes } from '../utils/routes';

const none: never[] = [];

/**
 * Port of client/src/pages/pages.vue. The session reports the registered
 * routes but not the current route, so the input tests which routes a path
 * would match instead of navigating the page.
 */
export function PagesPage() {
    const { state } = useDevToolsState();
    const routes = state?.routes ?? none;
    const [routeInput, setRouteInput] = useState('');
    const matched = useMemo(
        () => (routeInput ? matchRoutes(routes, routeInput) : none),
        [routeInput, routes]
    );
    return (
        <div className="block h-screen overflow-auto">
            <div className="grid h-full grid-rows-[auto_1fr]">
                <div className="flex flex-col gap-1 border-b border-base px-4 py-3">
                    <div>
                        <span className="opacity-50">Route to test</span>
                    </div>
                    <Input
                        aria-label="Route to test"
                        className={cx(
                            routeInput &&
                                (matched.length
                                    ? 'text-green-400!'
                                    : 'text-orange-400!')
                        )}
                        leftIcon="i-carbon-direction-right-01"
                        leftIconClassName="-scale-y-100"
                        onChange={setRouteInput}
                        value={routeInput}
                    />
                    <div>
                        {routeInput ? (
                            <>
                                <span>
                                    {matched.length} matching{' '}
                                    {matched.length === 1 ? 'route' : 'routes'}
                                </span>
                                {!matched.length ? (
                                    <span className="text-orange-400 opacity-75">
                                        {' '}
                                        (no match)
                                    </span>
                                ) : null}
                            </>
                        ) : (
                            <span className="opacity-50">
                                Edit path above to see matching routes
                            </span>
                        )}
                    </div>
                </div>
                <Splitpanes className="overflow-hidden">
                    <Pane className="overflow-auto!" size={100}>
                        <SectionBlock
                            description={`${routes.length} routes registered in your application`}
                            icon="i-carbon-tree-view-alt"
                            padding={false}
                            text="All Routes"
                        >
                            {routes.length ? (
                                <RoutesTable
                                    matchedPending={matched}
                                    onNavigate={setRouteInput}
                                    pages={routes}
                                />
                            ) : null}
                        </SectionBlock>
                    </Pane>
                </Splitpanes>
            </div>
        </div>
    );
}
