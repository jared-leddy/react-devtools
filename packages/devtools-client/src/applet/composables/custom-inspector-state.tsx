import {
    createContext,
    useContext,
    useMemo,
    useState,
    type Dispatch,
    type ReactNode,
    type SetStateAction
} from 'react';

export type CustomInspectorState = Partial<{
    homepage: string;
    id: string;
    label: string;
    logo: string;
    pluginId: string;
    stateFilterPlaceholder: string;
    timelineLayerIds: string[];
    treeFilterPlaceholder: string;
}>;

type CustomInspectorStateContextValue = [
    CustomInspectorState,
    Dispatch<SetStateAction<CustomInspectorState>>
];

const CustomInspectorStateContext =
    createContext<CustomInspectorStateContextValue | null>(null);

/** Port of `createCustomInspectorStateContext`: a provider that owns the state. */
export function CustomInspectorStateProvider({
    children
}: {
    children: ReactNode;
}) {
    const [state, setState] = useState<CustomInspectorState>({
        homepage: '',
        id: '',
        label: '',
        logo: '',
        timelineLayerIds: []
    });
    const value = useMemo<CustomInspectorStateContextValue>(
        () => [state, setState],
        [state]
    );
    return (
        <CustomInspectorStateContext.Provider value={value}>
            {children}
        </CustomInspectorStateContext.Provider>
    );
}

/** Port of `useCustomInspectorState`: `[state, setState]` from the nearest provider. */
export function useCustomInspectorState(): CustomInspectorStateContextValue {
    const value = useContext(CustomInspectorStateContext);
    if (!value) {
        throw new Error(
            'useCustomInspectorState needs a CustomInspectorStateProvider'
        );
    }
    return value;
}
