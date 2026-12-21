import type { CustomInspectorNode } from '@devtools/kit';
import { NodeTag } from '../NodeTag';

export interface SelectiveListProps {
    data: CustomInspectorNode[];
    onSelect?: (id: string) => void;
    selected?: string;
}

/** Port of applet components/basic/SelectiveList.vue (v-model becomes selected/onSelect). */
export function SelectiveList({
    data,
    onSelect,
    selected
}: SelectiveListProps) {
    return (
        <ul className="p-2">
            {data.map((item) => (
                <li
                    className={
                        item.id === selected
                            ? 'selectable-item active'
                            : 'selectable-item'
                    }
                    key={item.id}
                    onClick={() => onSelect?.(item.id)}
                >
                    {item.label}
                    {item.tags?.map((tag, index) => (
                        <NodeTag key={index} tag={tag.label} />
                    ))}
                </li>
            ))}
        </ul>
    );
}
