import { useEffect, useMemo, useState } from 'react';
import type { CustomInspectorRecord } from '@devtools/core/browser';
import { Input } from '@devtools/ui/kit';
import { Pane, Splitpanes } from '../../../../components/common/Splitpanes';
import { DevToolsHeader } from '../../../components/DevToolsHeader';
import { Empty } from '../../../components/Empty';
import { Navbar } from '../../../components/Navbar';
import {
    TreeViewer,
    type ComponentTreeNode
} from '../../../components/TreeViewer';
import { RootStateViewer } from '../../../components/state/RootStateViewer';
import {
    useCanEditCustomInspector,
    useCustomInspectorNodeStateResult,
    useCustomInspectorTree,
    useEditCustomInspectorState
} from '../../../composables/custom-inspector-data';
import {
    ExpandedProvider,
    useToggleExpanded
} from '../../../composables/toggle-expanded';
import {
    toInspectorStateGroups,
    toInspectorTreeNodes
} from '../../../utils/inspector';
import { filterInspectorState } from '../../../utils/state';
import { filterTreeNodes, flattenTreeNodes } from '../../../utils/tree';

/** Sections the page computes or runs itself: shown, but not editable from the panel. */
const STORE_SECTION_NOTICES: Record<string, string> = {
    actions: 'Actions run inside the app. They cannot be called from here.',
    getters: 'Computed from state, so read-only.'
};

export interface StoreViewProps {
    docLink: string;
    githubRepoLink?: string;
    inspector: CustomInspectorRecord;
}

/** Port of applet modules/pinia/components/store/Index.vue. */
export function StoreView(props: StoreViewProps) {
    return (
        <ExpandedProvider>
            <ExpandedProvider id="pinia-store-state">
                <StoreViewContent {...props} />
            </ExpandedProvider>
        </ExpandedProvider>
    );
}

/** The first two levels of the tree start expanded, like `getNodesByDepth(list, 1)`. */
function firstLevels(nodes: ComponentTreeNode[]): string[] {
    return nodes.flatMap((node) => [
        node.id,
        ...(node.children ?? []).map((child) => child.id)
    ]);
}

function StoreViewContent({
    docLink,
    githubRepoLink,
    inspector
}: StoreViewProps) {
    const [selected, setSelected] = useState('');
    const [filterStoreKey, setFilterStoreKey] = useState('');
    const [filterStateKey, setFilterStateKey] = useState('');
    const { setExpanded: setExpandedTree } = useToggleExpanded();
    const { setExpanded: setExpandedState } =
        useToggleExpanded('pinia-store-state');
    const {
        error: treeError,
        status,
        tree: remoteTree
    } = useCustomInspectorTree(inspector);
    const canEdit = useCanEditCustomInspector();
    const editState = useEditCustomInspectorState(inspector);
    const {
        error: stateError,
        state: remoteState,
        status: stateStatus
    } = useCustomInspectorNodeStateResult(inspector, selected);
    const fullTree = useMemo(
        () => toInspectorTreeNodes(remoteTree),
        [remoteTree]
    );
    const tree = useMemo(
        () => filterTreeNodes(fullTree, filterStoreKey),
        [filterStoreKey, fullTree]
    );
    const ids = useMemo(
        () => flattenTreeNodes(fullTree).map((node) => node.id),
        [fullTree]
    );
    useEffect(() => {
        if (selected && ids.includes(selected)) return;
        const first = fullTree[0];
        if (!first) return;
        setSelected(first.id);
        setExpandedTree(firstLevels(fullTree));
    }, [fullTree, ids, selected, setExpandedTree]);
    const groups = useMemo(
        () => toInspectorStateGroups(remoteState),
        [remoteState]
    );
    const groupCount = Object.keys(groups).length;
    useEffect(() => {
        setExpandedState(Array.from({ length: groupCount }, (_, i) => `${i}`));
    }, [groupCount, selected, setExpandedState]);
    const displayState = useMemo(
        () =>
            filterInspectorState({ filterKey: filterStateKey, state: groups }),
        [filterStateKey, groups]
    );
    return (
        <div className="flex h-full flex-col">
            <DevToolsHeader docLink={docLink} githubRepoLink={githubRepoLink}>
                <Navbar />
            </DevToolsHeader>
            <Splitpanes className="flex-1 overflow-auto">
                <Pane className="h-full" size={40}>
                    <div className="flex h-full flex-col p-2">
                        <div className="mb-1 grid grid-cols-[1fr_auto] items-center gap-2 border-b border-dashed border-base pb-1">
                            <Input
                                onChange={setFilterStoreKey}
                                placeholder={inspector.treeFilterPlaceholder}
                                value={filterStoreKey}
                            />
                        </div>
                        {status === 'error' ? (
                            <div
                                className="px-2 py-1 text-[0.75rem] text-rose-500"
                                role="alert"
                            >
                                Could not read the page: {treeError}
                            </div>
                        ) : null}
                        {status === 'loading' ? (
                            <Empty>Reading from the page...</Empty>
                        ) : status === 'ready' && !fullTree.length ? (
                            <Empty>
                                Nothing is registered yet. It appears here as
                                soon as the app creates one.
                            </Empty>
                        ) : (
                            <div className="no-scrollbar flex-1 overflow-scroll select-none">
                                <TreeViewer
                                    data={tree}
                                    onSelect={setSelected}
                                    selectedNodeId={selected}
                                />
                            </div>
                        )}
                    </div>
                </Pane>
                <Pane size={60}>
                    <div className="flex h-full flex-col p-2">
                        <div className="mb-1 grid grid-cols-[1fr_auto] items-center gap-2 border-b border-dashed border-base pb-1">
                            <Input
                                onChange={setFilterStateKey}
                                placeholder={inspector.stateFilterPlaceholder}
                                value={filterStateKey}
                            />
                        </div>
                        {stateStatus === 'error' ? (
                            <div
                                className="px-2 py-1 text-[0.75rem] text-rose-500"
                                role="alert"
                            >
                                Could not read this state: {stateError}
                            </div>
                        ) : null}
                        {selected && stateStatus === 'loading' ? (
                            <Empty>Reading from the page...</Empty>
                        ) : selected && groupCount ? (
                            <RootStateViewer
                                className="no-scrollbar flex-1 overflow-scroll"
                                data={displayState}
                                disableEdit={!canEdit}
                                expandedStateId="pinia-store-state"
                                inspectorId={inspector.id}
                                nodeId={selected}
                                notices={STORE_SECTION_NOTICES}
                                onEdit={({ path, value }) =>
                                    editState({
                                        nodeId: selected,
                                        path,
                                        state: { value }
                                    })
                                }
                            />
                        ) : (
                            <Empty>
                                {inspector.noSelectionText ?? 'No Data'}
                            </Empty>
                        )}
                    </div>
                </Pane>
            </Splitpanes>
        </div>
    );
}
