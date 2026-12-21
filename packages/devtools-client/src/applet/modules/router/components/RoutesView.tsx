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
import {
    useCustomInspectorNodeState,
    useCustomInspectorTree
} from '../../../composables/custom-inspector-data';
import { RootStateViewer } from '../../../components/state/RootStateViewer';
import {
    ExpandedProvider,
    useToggleExpanded
} from '../../../composables/toggle-expanded';
import {
    toInspectorStateGroups,
    toInspectorTreeNodes
} from '../../../utils/inspector';
import { filterTreeNodes, flattenTreeNodes } from '../../../utils/tree';

const repoLink = 'https://github.com/jared-leddy/react-devtools';

/** Port of applet modules/router/components/routes/Index.vue. */
export function RoutesView({
    inspector
}: {
    inspector: CustomInspectorRecord;
}) {
    return (
        <ExpandedProvider>
            <ExpandedProvider id="routes-state">
                <RoutesViewContent inspector={inspector} />
            </ExpandedProvider>
        </ExpandedProvider>
    );
}

function firstLevels(nodes: ComponentTreeNode[]): string[] {
    return nodes.flatMap((node) => [
        node.id,
        ...(node.children ?? []).map((child) => child.id)
    ]);
}

function RoutesViewContent({
    inspector
}: {
    inspector: CustomInspectorRecord;
}) {
    const [selected, setSelected] = useState('');
    const [filterKey, setFilterKey] = useState('');
    const [debounced, setDebounced] = useState('');
    const { setExpanded: setExpandedTree } = useToggleExpanded();
    const { setExpanded: setExpandedState } = useToggleExpanded('routes-state');
    const { tree: remoteTree } = useCustomInspectorTree(inspector);
    const remoteState = useCustomInspectorNodeState(inspector, selected);
    const fullTree = useMemo(
        () => toInspectorTreeNodes(remoteTree),
        [remoteTree]
    );
    const tree = useMemo(
        () => filterTreeNodes(fullTree, debounced.trim().toLowerCase()),
        [debounced, fullTree]
    );
    const ids = useMemo(
        () => flattenTreeNodes(fullTree).map((node) => node.id),
        [fullTree]
    );
    useEffect(() => {
        const timer = setTimeout(() => setDebounced(filterKey), 300);
        return () => clearTimeout(timer);
    }, [filterKey]);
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
    return (
        <div className="flex h-full flex-col">
            <DevToolsHeader docLink={repoLink} githubRepoLink={repoLink}>
                <Navbar />
            </DevToolsHeader>
            <Splitpanes className="flex-1 overflow-auto">
                <Pane className="h-full" size={40}>
                    <div className="no-scrollbar h-full overflow-scroll p-2 select-none">
                        <div className="pb-2">
                            <Input
                                className="text-[0.875rem]"
                                onChange={setFilterKey}
                                placeholder="Search routes"
                                value={filterKey}
                            />
                        </div>
                        <TreeViewer
                            data={tree}
                            onSelect={setSelected}
                            selectedNodeId={selected}
                        />
                    </div>
                </Pane>
                <Pane size={60}>
                    <div className="no-scrollbar h-full overflow-scroll">
                        {selected ? (
                            <RootStateViewer
                                className="p-3"
                                data={groups}
                                expandedStateId="routes-state"
                                inspectorId="router"
                                nodeId=""
                            />
                        ) : (
                            <Empty>No Data</Empty>
                        )}
                    </div>
                </Pane>
            </Splitpanes>
        </div>
    );
}
