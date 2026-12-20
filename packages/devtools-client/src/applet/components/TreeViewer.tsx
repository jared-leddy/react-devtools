import { Tooltip } from '@devtools/ui/kit';
import { useToggleExpanded } from '../composables/toggle-expanded';
import { cx } from '../../utils/cx';
import { NodeTag } from './NodeTag';
import { ToggleExpanded } from './ToggleExpanded';

export interface ComponentTreeNode {
    children?: ComponentTreeNode[];
    file?: string;
    id: string;
    inactive?: boolean;
    isFragment?: boolean;
    name: string;
    renderKey?: null | string;
    tags?: string[];
}

export interface TreeViewerProps {
    data: ComponentTreeNode[];
    depth?: number;
    onHover?: (id: string) => void;
    onLeave?: () => void;
    onSelect: (id: string) => void;
    selectedNodeId: string;
    withTag?: boolean;
}

/** Port of applet components/tree/TreeViewer.vue. */
export function TreeViewer({
    data,
    depth = 0,
    onHover,
    onLeave,
    onSelect,
    selectedNodeId,
    withTag = false
}: TreeViewerProps) {
    const { expanded, toggleExpanded } = useToggleExpanded();
    return (
        <>
            {data.map((item, index) => {
                const active = selectedNodeId === item.id;
                const hasChildren = Boolean(item.children?.length);
                const hasKey =
                    item.renderKey !== undefined && item.renderKey !== null;
                const tagClass =
                    'text-gray-400 dark:text-gray-600 group-hover:text-white group-hover:opacity-50' +
                    (active ? ' opacity-50 text-white!' : '');
                return (
                    <div
                        className={cx(depth === 0 && 'min-w-max')}
                        key={`${item.id}-${index}`}
                    >
                        <div
                            className={cx(
                                'group flex cursor-pointer items-center rounded-[0.25rem] hover:bg-primary-300 dark:hover:bg-gray-600',
                                active && 'bg-primary-600! active'
                            )}
                            onClick={() => onSelect(item.id)}
                            onDoubleClick={() => toggleExpanded(item.id)}
                            onMouseLeave={() => onLeave?.()}
                            onMouseOver={() => onHover?.(item.id)}
                            style={{ paddingLeft: `${15 * depth + 4}px` }}
                        >
                            {hasChildren ? (
                                <ToggleExpanded
                                    className={cx(
                                        'group-hover:opacity-20',
                                        active && 'opacity-20'
                                    )}
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        toggleExpanded(item.id);
                                    }}
                                    value={expanded.includes(item.id)}
                                />
                            ) : (
                                <span className="pl-5" />
                            )}
                            <span className="font-data-field text-[0.875rem]">
                                {withTag ? (
                                    <span className={tagClass}>&lt;</span>
                                ) : null}
                                <span
                                    className={cx(
                                        'whitespace-nowrap group-hover:text-white',
                                        active && 'text-white'
                                    )}
                                >
                                    {item.name}
                                </span>
                                {hasKey ? (
                                    <span
                                        className={cx(
                                            'text-xs opacity-50',
                                            active && 'opacity-100'
                                        )}
                                    >
                                        <span
                                            className={
                                                active
                                                    ? 'text-purple-200'
                                                    : 'text-purple-500'
                                            }
                                        >
                                            {' '}
                                            key
                                        </span>
                                        =<span>{item.renderKey}</span>
                                    </span>
                                ) : null}
                                {withTag ? (
                                    <span className={tagClass}>&gt;</span>
                                ) : null}
                            </span>
                            {item.isFragment ? (
                                <Tooltip popper="Has multiple root DOM nodes">
                                    <span className="ml-2 rounded-sm bg-blue-400 px-1 text-[0.75rem] leading-snug dark:bg-blue-800">
                                        fragment
                                    </span>
                                </Tooltip>
                            ) : null}
                            {item.inactive ? (
                                <Tooltip popper="Currently inactive but not destroyed">
                                    <span className="ml-2 rounded-sm bg-gray-500 px-1 text-[0.75rem] leading-snug">
                                        inactive
                                    </span>
                                </Tooltip>
                            ) : null}
                            {item.tags?.map((tag) => (
                                <NodeTag key={tag} tag={tag} />
                            ))}
                        </div>
                        {hasChildren && expanded.includes(item.id) ? (
                            <div>
                                <TreeViewer
                                    data={item.children ?? []}
                                    depth={depth + 1}
                                    onHover={onHover}
                                    onLeave={onLeave}
                                    onSelect={onSelect}
                                    selectedNodeId={selectedNodeId}
                                    withTag={withTag}
                                />
                            </div>
                        ) : null}
                    </div>
                );
            })}
        </>
    );
}
