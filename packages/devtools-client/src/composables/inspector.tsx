import {
    createContext,
    useCallback,
    useContext,
    useState,
    type ReactNode
} from 'react';
import type { CustomInspectorEditResponse } from '@devtools/core/browser';

export interface StateEditorContext {
    disableEdit: boolean;
    inspectorId: string;
    nodeId: string;
    /** Sends an edit to the page; absent when the viewer cannot edit. */
    onEdit?: (request: {
        path: Array<number | string>;
        value: unknown;
    }) => Promise<CustomInspectorEditResponse>;
}

export type EditorInputValidType = 'null' | 'number' | 'object' | 'string';
export type EditorAddNewPropType = 'array' | 'object';

const StateEditorReactContext = createContext<StateEditorContext | undefined>(
    undefined
);

/** Port of `createStateEditorContext(initial)`. */
export function StateEditorProvider({
    children,
    value
}: {
    children: ReactNode;
    value: StateEditorContext;
}) {
    return (
        <StateEditorReactContext.Provider value={value}>
            {children}
        </StateEditorReactContext.Provider>
    );
}

export function useStateEditorContext(): StateEditorContext {
    const context = useContext(StateEditorReactContext);
    if (!context) throw new Error('No StateEditorProvider');
    return context;
}

/** Port of `useStateEditor()`. */
export function useStateEditor() {
    const [editingText, setEditingText] = useState('');
    const [editingType, setEditingType] =
        useState<EditorInputValidType>('string');
    const [editing, setEditing] = useState(false);
    const { nodeId } = useStateEditorContext();
    const toggleEditing = useCallback((type?: EditorInputValidType) => {
        if (type) setEditingType(type);
        setEditing((current) => !current);
    }, []);
    return {
        editing,
        editingText,
        editingType,
        nodeId,
        setEditingText,
        setEditingType,
        toggleEditing
    };
}

function getNextAvailableKey(
    type: EditorAddNewPropType,
    data: unknown[] | Record<string, unknown>
): number | string {
    if (type === 'array') return (data as unknown[]).length;
    const record = data as Record<string, unknown>;
    let index = 1;
    while (record[`newProp${index}`]) index += 1;
    return `newProp${index}`;
}

interface DraftingNewProp {
    enable: boolean;
    key: string;
    value: string;
}

const emptyDraft: DraftingNewProp = {
    enable: false,
    key: '',
    value: 'undefined'
};

/** Port of `useStateEditorDrafting()`. */
export function useStateEditorDrafting() {
    const [draftingNewProp, setDraft] = useState<DraftingNewProp>(emptyDraft);
    const addNewProp = useCallback(
        (
            type: EditorAddNewPropType,
            data: unknown[] | Record<string, unknown>
        ) =>
            setDraft({
                enable: true,
                key: String(getNextAvailableKey(type, data)),
                value: 'undefined'
            }),
        []
    );
    const resetDrafting = useCallback(() => setDraft(emptyDraft), []);
    return { addNewProp, draftingNewProp, resetDrafting, setDraft };
}
