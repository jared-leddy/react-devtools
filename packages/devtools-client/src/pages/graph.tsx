import { useEffect, useMemo, useState } from 'react';
import { GraphCanvas } from '../components/graph/GraphCanvas';
import { GraphDrawer } from '../components/graph/GraphDrawer';
import { GraphFileType } from '../components/graph/GraphFileType';
import { GraphNavbar } from '../components/graph/GraphNavbar';
import { useDevtoolsClientState, useDevToolsState } from '../composables';
import { buildVisibleGraph, getDrawerData, parseGraph } from '../utils/graph';

/**
 * Port of client/src/pages/graph.vue. The module list comes from the session
 * (`state.graph`) instead of the Vite RPC, and vis-network is replaced by an
 * SVG force layout.
 */
export function GraphPage() {
    const { state } = useDevToolsState();
    const [{ graphSettings }, update] = useDevtoolsClientState();
    const model = useMemo(
        () => parseGraph(state?.graph ?? [], state?.projectRoot),
        [state?.graph, state?.projectRoot]
    );
    const [search, setSearch] = useState('');
    const [debounced, setDebounced] = useState('');
    const [filterId, setFilterId] = useState('');
    const [selected, setSelected] = useState<string>();
    const [body, setBody] = useState<HTMLDivElement | null>(null);
    const [navbar, setNavbar] = useState<HTMLDivElement | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => setDebounced(search), 350);
        return () => clearTimeout(timer);
    }, [search]);

    const graph = useMemo(
        () =>
            buildVisibleGraph(model, {
                filterId,
                search: debounced,
                settings: graphSettings
            }),
        [debounced, filterId, graphSettings, model]
    );
    const drawerData = useMemo(
        () =>
            selected
                ? getDrawerData(model, selected, graphSettings)
                : undefined,
        [graphSettings, model, selected]
    );

    return (
        <div
            className="graph-body panel-grids relative flex h-full flex-col overflow-hidden"
            ref={setBody}
        >
            <div ref={setNavbar}>
                <GraphNavbar
                    filterId={filterId}
                    onClearFilter={() => {
                        setFilterId('');
                        setSelected(undefined);
                    }}
                    onSearchChange={setSearch}
                    onSettingsChange={(settings) => {
                        update({ graphSettings: settings });
                        setSelected(undefined);
                    }}
                    search={search}
                    settings={graphSettings}
                />
            </div>
            <div className="relative flex-1">
                <GraphCanvas
                    graph={graph}
                    onSelect={setSelected}
                    selected={selected}
                />
                <GraphFileType />
                <GraphDrawer
                    data={drawerData}
                    mountTo={body ?? undefined}
                    onClose={() => setSelected(undefined)}
                    onFilter={(id) => {
                        setFilterId(id);
                        setSelected(undefined);
                    }}
                    onSelect={setSelected}
                    open={!!drawerData}
                    top={navbar}
                />
            </div>
        </div>
    );
}
