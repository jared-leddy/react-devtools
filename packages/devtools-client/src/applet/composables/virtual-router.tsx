import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useState,
    type ReactNode
} from 'react';

export interface VirtualRoute {
    icon?: string;
    name?: string;
    path: string;
    render: () => ReactNode;
}

interface VirtualRouterValue {
    path: string;
    push: (path: string) => void;
    routes: VirtualRoute[];
}

const VirtualRouterContext = createContext<VirtualRouterValue | undefined>(
    undefined
);

/** Port of `registerVirtualRouter(routes, { defaultRoutePath })`: a provider that renders the current route. */
export function VirtualRouter({
    defaultRoutePath,
    routes
}: {
    defaultRoutePath?: string;
    routes: VirtualRoute[];
}) {
    const [path, setPath] = useState(defaultRoutePath ?? routes[0]?.path ?? '');
    const push = useCallback((next: string) => setPath(next), []);
    const value = useMemo(() => ({ path, push, routes }), [path, push, routes]);
    return (
        <VirtualRouterContext.Provider value={value}>
            {routes.find((route) => route.path === path)?.render() ?? null}
        </VirtualRouterContext.Provider>
    );
}

function useRouterValue(): VirtualRouterValue {
    const value = useContext(VirtualRouterContext);
    if (!value) throw new Error('No VirtualRouter');
    return value;
}

/** Port of `useVirtualRouter()`. */
export function useVirtualRouter() {
    const { push } = useRouterValue();
    return { push };
}

/** Port of `useVirtualRoute()`. */
export function useVirtualRoute() {
    const { path, routes } = useRouterValue();
    return { currentRoute: { path }, routes };
}
