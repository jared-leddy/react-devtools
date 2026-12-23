import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentSourceLocation } from '@devtools/core/browser';
import { Button, Dialog, IconSvg, Input, Tooltip } from '@devtools/ui/kit';
import { Pane, Splitpanes } from '../../../components/common/Splitpanes';
import {
    updateDevtoolsClientState,
    useDevtoolsClientState,
    useDevToolsState,
    useHostEnv,
    useCanOpenInEditor,
    useOpenInEditor
} from '../../../composables';
import { useDevToolsSession } from '../../../session';
import { cx } from '../../../utils/cx';
import { TreeViewer } from '../../components/TreeViewer';
import { RootStateViewer } from '../../components/state/RootStateViewer';
import { useComponentState } from '../../composables/component-state';
import { useComponentHighlight } from '../../composables/component-highlight';
import {
    ExpandedProvider,
    useToggleExpanded
} from '../../composables/toggle-expanded';
import {
    filterInspectorState,
    normalizeComponentState
} from '../../utils/state';
import {
    filterComponentNodes,
    flattenTreeNodes,
    getAncestorIds,
    getVisibleIds,
    toTreeNodes
} from '../../utils/tree';

const inspectorId = 'components';

export interface ComponentsPanelProps {
    onInspectComponentEnd?: () => void;
    onInspectComponentStart?: () => void;
    onOpenInEditor?: (source: ComponentSourceLocation) => void;
}

/** Port of applet modules/components/index.vue. */
export function ComponentsPanel(props: ComponentsPanelProps) {
    return (
        <ExpandedProvider>
            <ExpandedProvider id="component-state">
                <ComponentsPanelContent {...props} />
            </ExpandedProvider>
        </ExpandedProvider>
    );
}

function useDebounced<T>(value: T, delay: number): T {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(timer);
    }, [delay, value]);
    return debounced;
}

function isTextTarget(target: EventTarget | null): boolean {
    return (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable)
    );
}

function ComponentsPanelContent({
    onInspectComponentEnd,
    onInspectComponentStart,
    onOpenInEditor
}: ComponentsPanelProps) {
    const session = useDevToolsSession();
    const { state } = useDevToolsState();
    const host = useHostEnv();
    const openInEditor = useOpenInEditor();
    const canOpenInEditor = useCanOpenInEditor();
    const splitRef = useRef<HTMLDivElement>(null);
    const treeContainer = useRef<HTMLDivElement>(null);
    const scrollOnSelect = useRef(false);
    const [width, setWidth] = useState(0);
    const [filterComponentName, setFilterComponentName] = useState('');
    const [filterStateName, setFilterStateName] = useState('');
    const [activeComponentId, setActiveComponentId] = useState('');
    const {
        expanded: expandedTreeNodes,
        setExpanded: setExpandedTree,
        toggleExpanded: toggleTreeNode
    } = useToggleExpanded();
    const { setExpanded: setExpandedState } =
        useToggleExpanded('component-state');

    const components = state?.components;
    const truncation = state?.diagnostics.find(
        (diagnostic) => diagnostic.code === 'tree-node-limit-truncated'
    );
    const fullTree = useMemo(() => toTreeNodes(components ?? []), [components]);
    const debouncedFilter = useDebounced(filterComponentName, 300);
    const tree = useMemo(
        () => filterComponentNodes(fullTree, debouncedFilter),
        [debouncedFilter, fullTree]
    );
    const filtered = filterComponentName === debouncedFilter;
    const flattened = useMemo(() => flattenTreeNodes(tree), [tree]);
    const allNodes = useMemo(() => flattenTreeNodes(fullTree), [fullTree]);
    const componentById = useMemo(
        () => new Map((components ?? []).map((node) => [node.id, node])),
        [components]
    );
    const activeComponent = componentById.get(activeComponentId);
    const activeSource = activeComponent?.source;
    const activeName = activeComponent?.displayName;

    const [{ componentsSplit }] = useDevtoolsClientState();
    const onResizeSplit = useCallback(([first]: number[]) => {
        if (first !== undefined)
            updateDevtoolsClientState({ componentsSplit: first });
    }, []);
    const horizontal = width > 0 && width < 700;
    useEffect(() => {
        const node = splitRef.current;
        if (!node) return undefined;
        const update = () => setWidth(node.getBoundingClientRect().width);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    const selectedFromSession = state?.selectedComponentId ?? '';
    useEffect(() => {
        if (selectedFromSession) {
            scrollOnSelect.current = true;
            setActiveComponentId(selectedFromSession);
        }
    }, [selectedFromSession]);

    // `ensureActiveComponent`: fall back to the first root and open two levels
    useEffect(() => {
        if (
            activeComponentId &&
            allNodes.some((n) => n.id === activeComponentId)
        )
            return;
        const first = fullTree[0];
        if (!first) return;
        setActiveComponentId(first.id);
        setExpandedTree([
            first.id,
            ...(first.children ?? []).map((child) => child.id)
        ]);
    }, [activeComponentId, allNodes, fullTree, setExpandedTree]);

    // `expandActiveComponentAncestors` and the picker's scroll into view
    useEffect(() => {
        const ancestors = getAncestorIds(fullTree, activeComponentId);
        if (ancestors?.length)
            setExpandedTree((current) =>
                ancestors.every((id) => current.includes(id))
                    ? current
                    : [...new Set([...current, ...ancestors])]
            );
        if (!scrollOnSelect.current) return undefined;
        scrollOnSelect.current = false;
        const timer = setTimeout(() => {
            treeContainer.current
                ?.querySelector('.active')
                ?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        }, 300);
        return () => clearTimeout(timer);
    }, [activeComponentId, fullTree, setExpandedTree]);

    const fetched = useComponentState(
        activeComponentId,
        componentById.get(activeComponentId)?.rootId
    );
    // A component that left the page has no values, whatever is still cached.
    const sections = activeComponent
        ? (fetched ?? state?.componentState[activeComponentId]?.sections)
        : undefined;
    const { groups, notices } = useMemo(
        () => normalizeComponentState(sections),
        [sections]
    );
    const groupCount = Object.keys(groups).length;
    useEffect(() => {
        const groups = Array.from({ length: groupCount }, (_, i) => `${i}`);
        // Keep the same array when nothing changed: a new one re-renders every
        // consumer of the expanded context, including all tree rows.
        setExpandedState((current) =>
            current.length === groups.length &&
            current.every((id, index) => id === groups[index])
                ? current
                : groups
        );
    }, [activeComponentId, groupCount, setExpandedState]);
    const displayState = useMemo(
        () =>
            filterInspectorState({ filterKey: filterStateName, state: groups }),
        [filterStateName, groups]
    );

    const resolveHighlight = useCallback(
        (id: string) => {
            const rootId = componentById.get(id)?.rootId;
            return rootId ? { componentId: id, rootId } : undefined;
        },
        [componentById]
    );
    const highlighter = useComponentHighlight(resolveHighlight);

    const inspectEnabled = state?.inspectMode.enabled ?? false;
    const wasInspecting = useRef(false);
    useEffect(() => {
        if (wasInspecting.current && !inspectEnabled) onInspectComponentEnd?.();
        wasInspecting.current = inspectEnabled;
    }, [inspectEnabled, onInspectComponentEnd]);
    const inspectComponentInspector = useCallback(() => {
        onInspectComponentStart?.();
        void session?.setInspectMode?.(true);
    }, [onInspectComponentStart, session]);
    const cancelInspectComponentInspector = useCallback(() => {
        void session?.setInspectMode?.(false);
    }, [session]);

    const visibleIds = useMemo(
        () => getVisibleIds(tree, expandedTreeNodes),
        [expandedTreeNodes, tree]
    );
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (
                event.key === 's' &&
                (event.ctrlKey || event.metaKey) &&
                !inspectEnabled
            ) {
                event.preventDefault();
                inspectComponentInspector();
                return;
            }
            if (event.key === 'Escape' && inspectEnabled) {
                cancelInspectComponentInspector();
                return;
            }
            if (isTextTarget(event.target)) return;
            const node = flattened.find(
                (item) => item.id === activeComponentId
            );
            const position = visibleIds.indexOf(activeComponentId);
            if (event.key === 'ArrowRight') {
                if (
                    node?.children?.length &&
                    !expandedTreeNodes.includes(node.id)
                )
                    toggleTreeNode(node.id);
            } else if (event.key === 'ArrowLeft') {
                if (expandedTreeNodes.includes(activeComponentId))
                    toggleTreeNode(activeComponentId);
            } else if (event.key === 'ArrowDown') {
                const next = visibleIds[position + 1];
                if (next) setActiveComponentId(next);
            } else if (event.key === 'ArrowUp') {
                const previous = visibleIds[position - 1];
                if (previous) setActiveComponentId(previous);
            } else if (event.key === ' ' || event.key === 'Enter') {
                if (node?.children?.length) toggleTreeNode(node.id);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [
        activeComponentId,
        cancelInspectComponentInspector,
        expandedTreeNodes,
        flattened,
        inspectComponentInspector,
        inspectEnabled,
        toggleTreeNode,
        visibleIds
    ]);

    return (
        <div className="h-full w-full">
            <div className="h-full w-full" ref={splitRef}>
                <Splitpanes
                    className="flex-1 overflow-auto"
                    horizontal={horizontal}
                    onResize={onResizeSplit}
                >
                    <Pane
                        className="h-full"
                        minSize={15}
                        size={componentsSplit}
                    >
                        {state ? (
                            <div className="flex h-full flex-col p-2">
                                <div className="flex py-2">
                                    <Input
                                        className="flex-1 text-[0.875rem]"
                                        loading={!filtered}
                                        onChange={setFilterComponentName}
                                        placeholder="Find components..."
                                        value={filterComponentName}
                                    />
                                    {host !== 'separate-window' ? (
                                        <Tooltip
                                            placement="bottom"
                                            popper="Select component in the page"
                                        >
                                            <button
                                                className="px-1 hover:text-primary-400"
                                                onClick={
                                                    inspectComponentInspector
                                                }
                                                type="button"
                                            >
                                                <svg
                                                    className="opacity-80 hover:opacity-100"
                                                    style={{
                                                        height: '1.1em',
                                                        width: '1.1em'
                                                    }}
                                                    viewBox="0 0 24 24"
                                                    xmlns="http://www.w3.org/2000/svg"
                                                >
                                                    <path
                                                        d="M10.611 10.611a1 1 0 0 1 1.11-.208l8.839 3.889a1 1 0 0 1-.14 1.88l-3.338.91l-.91 3.338a1 1 0 0 1-1.88.14l-3.89-8.84a1 1 0 0 1 .209-1.109M17 3a3 3 0 0 1 3 3v3a1 1 0 1 1-2 0V6a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h3a1 1 0 1 1 0 2H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm-3.73 10.269l1.715 3.9l.318-1.164a1 1 0 0 1 .701-.702l1.165-.318l-3.9-1.716Z"
                                                        fill="currentColor"
                                                    />
                                                </svg>
                                            </button>
                                        </Tooltip>
                                    ) : null}
                                </div>
                                {truncation ? (
                                    <p
                                        className="pb-1 text-xs opacity-60"
                                        role="status"
                                    >
                                        {truncation.message}
                                    </p>
                                ) : null}
                                <div
                                    className="no-scrollbar flex-1 overflow-scroll select-none"
                                    ref={treeContainer}
                                >
                                    <TreeViewer
                                        data={tree}
                                        onHover={highlighter.highlight}
                                        onLeave={highlighter.unhighlight}
                                        onSelect={setActiveComponentId}
                                        selectedNodeId={activeComponentId}
                                        withTag
                                    />
                                </div>
                            </div>
                        ) : null}
                    </Pane>
                    <Pane
                        className="relative h-full"
                        size={100 - componentsSplit}
                    >
                        <div className="flex h-full flex-col p-2">
                            <div className="flex py-2">
                                {activeName ? (
                                    <span className="font-data-field flex items-center px-1 text-[0.875rem]">
                                        <span className="text-gray-400 dark:text-gray-600">
                                            &lt;
                                        </span>
                                        <span className="max-w-40 overflow-hidden text-ellipsis whitespace-nowrap">
                                            {activeName}
                                        </span>
                                        <span className="text-gray-400 dark:text-gray-600">
                                            &gt;
                                        </span>
                                    </span>
                                ) : null}
                                <Input
                                    className="flex-1 text-[0.875rem]"
                                    onChange={setFilterStateName}
                                    placeholder="Filter State..."
                                    value={filterStateName}
                                />
                                <div className="flex items-center gap-2 px-1">
                                    <Tooltip
                                        placement="bottom"
                                        popper="Scroll to component"
                                    >
                                        <i
                                            className={cx(
                                                'h-4 w-4 cursor-pointer hover:opacity-70'
                                            )}
                                            onClick={() => {
                                                const rootId =
                                                    activeComponent?.rootId;
                                                if (rootId)
                                                    void session?.scrollToComponent?.(
                                                        {
                                                            componentId:
                                                                activeComponentId,
                                                            rootId
                                                        }
                                                    );
                                            }}
                                        >
                                            <IconSvg name="i-material-symbols-light:eye-tracking-outline" />
                                        </i>
                                    </Tooltip>
                                    {activeSource &&
                                    (onOpenInEditor || canOpenInEditor) ? (
                                        <Tooltip
                                            placement="bottom"
                                            popper="Open in Editor"
                                        >
                                            <i
                                                className="h-4 w-4 cursor-pointer hover:opacity-70"
                                                onClick={() =>
                                                    onOpenInEditor
                                                        ? onOpenInEditor(
                                                              activeSource
                                                          )
                                                        : void openInEditor(
                                                              activeSource
                                                          )
                                                }
                                            >
                                                <IconSvg name="i-carbon-launch" />
                                            </i>
                                        </Tooltip>
                                    ) : null}
                                </div>
                            </div>
                            <RootStateViewer
                                className="no-scrollbar flex-1 overflow-scroll"
                                data={displayState}
                                expandedStateId="component-state"
                                inspectorId={inspectorId}
                                nodeId={activeComponentId}
                                notices={notices}
                            />
                        </div>
                    </Pane>
                </Splitpanes>
            </div>

            {host === 'chrome' ? (
                <Dialog
                    closable={false}
                    footer={
                        <div className="flex items-center justify-center">
                            <Button onClick={cancelInspectComponentInspector}>
                                Cancel
                            </Button>
                        </div>
                    }
                    height="12rem"
                    open={inspectEnabled}
                    title=""
                >
                    <div className="flex h-full flex-col items-center justify-center gap-2">
                        <span className="block">
                            <svg
                                className="animate-fade"
                                style={{
                                    color: '#58c4dc',
                                    height: '2em',
                                    opacity: 0.5,
                                    width: '2em'
                                }}
                                viewBox="0 0 24 24"
                                xmlns="http://www.w3.org/2000/svg"
                            >
                                <g
                                    fill="none"
                                    stroke="currentColor"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                >
                                    <circle
                                        cx="12"
                                        cy="12"
                                        fill="currentColor"
                                        r=".5"
                                    />
                                    <path d="M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0m7-9v2m-9 7h2m7 7v2m7-9h2" />
                                </g>
                            </svg>
                        </span>
                        <p>Click on a component on the page to select it</p>
                    </div>
                </Dialog>
            ) : null}
        </div>
    );
}
