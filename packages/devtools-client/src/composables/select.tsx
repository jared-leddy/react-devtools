import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useState,
    type ReactNode
} from 'react';

interface SelectContextValue {
    id: string;
    select: (id: string) => void;
    selected: string;
}

const SelectContext = createContext<Record<string, SelectContextValue>>({});

/** Port of `createSelectContext(id)`: a provider scoping the selected id to a group. */
export function SelectProvider({
    children,
    id,
    initial = ''
}: {
    children: ReactNode;
    id: string;
    initial?: string;
}) {
    const [selected, select] = useState(initial);
    const parent = useContext(SelectContext);
    const value = useMemo(
        () => ({ id, select, selected }),
        [id, select, selected]
    );
    return (
        <SelectContext.Provider value={{ ...parent, [id]: value }}>
            {children}
        </SelectContext.Provider>
    );
}

/** Port of `useSelect` / `useSelectWithContext` (identical in Vue). */
export function useSelect(
    groupId: string,
    id: string,
    onSelect?: (id: string) => void
) {
    const context = useContext(SelectContext)[groupId];
    if (!context) throw new Error(`No SelectProvider for group "${groupId}"`);
    const { select, selected } = context;
    const toggleSelected = useCallback(
        (next: string) => {
            select(next);
            onSelect?.(next);
        },
        [onSelect, select]
    );
    return { isSelected: selected === id, toggleSelected };
}

export const useSelectWithContext = useSelect;
