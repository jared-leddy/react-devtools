import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode
} from 'react';

interface CollapseContextValue {
    collapseMap: Record<string, boolean>;
    id: string;
    linkedList: Record<string, string[]>;
    setCollapsed: (id: string, value: boolean) => void;
    setLinked: (id: string, linked: string[]) => void;
}

const CollapseContext = createContext<Record<string, CollapseContextValue>>({});

/** Port of `createCollapseContext(id)`: a provider scoping collapse state to a group id. */
export function CollapseProvider({
    children,
    id
}: {
    children: ReactNode;
    id: string;
}) {
    const [collapseMap, setMap] = useState<Record<string, boolean>>({});
    const [linkedList, setLinkedList] = useState<Record<string, string[]>>({});
    const parent = useContext(CollapseContext);
    const setCollapsed = useCallback(
        (key: string, next: boolean) =>
            setMap((current) => ({ ...current, [key]: next })),
        []
    );
    const setLinked = useCallback(
        (key: string, linked: string[]) =>
            setLinkedList((current) => ({ ...current, [key]: linked })),
        []
    );
    const value = useMemo<CollapseContextValue>(
        () => ({ collapseMap, id, linkedList, setCollapsed, setLinked }),
        [collapseMap, id, linkedList, setCollapsed, setLinked]
    );
    return (
        <CollapseContext.Provider value={{ ...parent, [id]: value }}>
            {children}
        </CollapseContext.Provider>
    );
}

/** Port of `useCollapse(groupId, id, linkedList?)`. */
export function useCollapse(
    groupId: string,
    id: string,
    linkedList?: string[]
) {
    const context = useContext(CollapseContext)[groupId];
    if (!context) throw new Error(`No CollapseProvider for group "${groupId}"`);
    const { collapseMap, setCollapsed, setLinked } = context;
    const linkedKey = linkedList?.join('\u0000') ?? '';
    useEffect(() => {
        if (linkedKey) setLinked(id, linkedKey.split('\u0000'));
    }, [id, linkedKey, setLinked]);
    const isExpanded = collapseMap[id] ?? false;
    return {
        isExpanded,
        toggleCollapse: () => setCollapsed(id, !isExpanded)
    };
}
