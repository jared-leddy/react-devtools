import {
    StateEditorProvider,
    type StateEditorContext
} from '../../../composables';
import { cx } from '../../../utils/cx';
import { useToggleExpanded } from '../../composables/toggle-expanded';
import type { InspectorStateField } from '../../utils/state';
import { ToggleExpanded } from '../ToggleExpanded';
import { ChildStateViewer } from './ChildStateViewer';

/** Port of RootStateViewer.vue. */
export function RootStateViewer({
    className,
    data,
    disableEdit = true,
    expandedStateId = '',
    inspectorId,
    nodeId,
    notices = {},
    onEdit
}: {
    className?: string;
    data: Record<string, InspectorStateField[]>;
    disableEdit?: boolean;
    expandedStateId?: string;
    inspectorId: string;
    nodeId: string;
    notices?: Record<string, string>;
    onEdit?: StateEditorContext['onEdit'];
}) {
    const { expanded, toggleExpanded } = useToggleExpanded(expandedStateId);
    return (
        <StateEditorProvider
            value={{ disableEdit, inspectorId, nodeId, onEdit }}
        >
            <div className={className}>
                {Object.entries(data).map(([key, item], index) => {
                    const id = `${index}`;
                    const filled = item.length > 0;
                    return (
                        <div key={key}>
                            <div
                                className={cx(
                                    'flex items-center',
                                    filled && 'cursor-pointer hover:bg-active'
                                )}
                                onClick={() => toggleExpanded(id)}
                            >
                                {filled ? (
                                    <ToggleExpanded
                                        value={expanded.includes(id)}
                                    />
                                ) : (
                                    <span className="pl-5" />
                                )}
                                <span className="font-data-field text-[0.875rem] text-[#a3a3a3]">
                                    {key}
                                </span>
                            </div>
                            {notices[key] && expanded.includes(id) ? (
                                <div
                                    className="px-6 py-1 text-[0.75rem] opacity-60"
                                    role="status"
                                >
                                    {notices[key]}
                                </div>
                            ) : null}
                            {filled && expanded.includes(id) ? (
                                <div>
                                    <ChildStateViewer
                                        data={item}
                                        expandedStateId={expandedStateId}
                                        index={id}
                                    />
                                </div>
                            ) : null}
                        </div>
                    );
                })}
            </div>
        </StateEditorProvider>
    );
}
