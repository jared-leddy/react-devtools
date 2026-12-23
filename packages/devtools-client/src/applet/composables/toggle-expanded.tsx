import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useState,
    type Dispatch,
    type ReactNode,
    type SetStateAction
} from 'react';

interface ExpandedContextValue {
    expanded: string[];
    setExpanded: Dispatch<SetStateAction<string[]>>;
}

const ExpandedContext = createContext<Record<string, ExpandedContextValue>>({});

/** Port of `createExpandedContext(id)`: a provider holding the expanded ids for one group. */
export function ExpandedProvider({
    children,
    id = '',
    initial
}: {
    children: ReactNode;
    id?: string;
    initial?: string[];
}) {
    const [expanded, setExpanded] = useState<string[]>(initial ?? []);
    const parent = useContext(ExpandedContext);
    const value = useMemo(
        () => ({ ...parent, [id]: { expanded, setExpanded } }),
        [expanded, id, parent]
    );
    return (
        <ExpandedContext.Provider value={value}>
            {children}
        </ExpandedContext.Provider>
    );
}

const none: ExpandedContextValue = { expanded: [], setExpanded: () => {} };

/** Port of `useToggleExpanded(id)`. */
export function useToggleExpanded(id = '') {
    const { expanded, setExpanded } = useContext(ExpandedContext)[id] ?? none;
    const toggleExpanded = useCallback(
        (key: string) =>
            setExpanded((current) =>
                current.includes(key)
                    ? current.filter((item) => item !== key)
                    : [...current, key]
            ),
        [setExpanded]
    );
    return { expanded, setExpanded, toggleExpanded };
}
