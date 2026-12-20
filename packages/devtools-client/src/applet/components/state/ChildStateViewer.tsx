import type { InspectorStateField } from '../../utils/state';
import { StateFieldViewer } from './StateFieldViewer';

/** Port of ChildStateViewer.vue. */
export function ChildStateViewer({
    data,
    depth = 0,
    expandedStateId = '',
    index
}: {
    data: InspectorStateField[];
    depth?: number;
    expandedStateId?: string;
    index: string;
}) {
    return (
        <div>
            {data.map((item, i) => (
                <div key={`${item.key}-${i}`}>
                    <StateFieldViewer
                        data={item}
                        depth={depth + 1}
                        expandedStateId={expandedStateId}
                        index={`${index}-${i}`}
                    />
                </div>
            ))}
        </div>
    );
}
