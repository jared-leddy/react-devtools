import {
    useMemo,
    useRef,
    useState,
    type PointerEvent,
    type WheelEvent
} from 'react';
import { forceLayout } from '../../utils/forceLayout';
import type { VisibleGraph } from '../../utils/graph';

const hexagon = (r: number) =>
    Array.from({ length: 6 }, (_, i) => {
        const angle = (Math.PI / 3) * i;
        return `${Math.cos(angle) * r},${Math.sin(angle) * r}`;
    }).join(' ');
const diamond = (r: number) => `0,${-r} ${r},0 0,${r} ${-r},0`;

export interface GraphCanvasProps {
    graph: VisibleGraph;
    onSelect: (id: string | undefined) => void;
    selected?: string;
}

/**
 * Stands in for vis-network: a force layout drawn as SVG with wheel zoom and
 * drag to pan. Nodes keep vis-network's size, shape and colour rules.
 */
export function GraphCanvas({ graph, onSelect, selected }: GraphCanvasProps) {
    const positions = useMemo(
        () => forceLayout(graph.nodes, graph.edges),
        [graph]
    );
    const [view, setView] = useState({ k: 1, x: 0, y: 0 });
    const drag = useRef<{ moved: boolean; x: number; y: number } | undefined>(
        undefined
    );

    function onWheel(event: WheelEvent) {
        const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
        setView((v) => ({ ...v, k: Math.min(4, Math.max(0.1, v.k * factor)) }));
    }
    function onPointerDown(event: PointerEvent) {
        drag.current = { moved: false, x: event.clientX, y: event.clientY };
    }
    function onPointerMove(event: PointerEvent) {
        const start = drag.current;
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) start.moved = true;
        start.x = event.clientX;
        start.y = event.clientY;
        if (start.moved) setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    }
    function onPointerUp() {
        const moved = drag.current?.moved;
        drag.current = undefined;
        if (!moved) onSelect(undefined);
    }

    return (
        <svg
            className="absolute inset-0 h-full w-full cursor-grab text-current"
            onPointerDown={onPointerDown}
            onPointerLeave={() => {
                drag.current = undefined;
            }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onWheel={onWheel}
        >
            <defs>
                <marker
                    id="graph-arrow"
                    markerHeight="6"
                    markerWidth="6"
                    orient="auto"
                    refX="9"
                    refY="5"
                    viewBox="0 0 10 10"
                >
                    <path d="M0,0 L10,5 L0,10 z" fill="#848484" />
                </marker>
            </defs>
            <g
                transform={`translate(${view.x + 400},${view.y + 250}) scale(${view.k})`}
            >
                {graph.edges.map((edge) => {
                    const a = positions.get(edge.from);
                    const b = positions.get(edge.to);
                    if (!a || !b) return null;
                    return (
                        <line
                            key={`${edge.from}->${edge.to}`}
                            markerEnd="url(#graph-arrow)"
                            stroke="#848484"
                            x1={a.x}
                            x2={b.x}
                            y1={a.y}
                            y2={b.y}
                        />
                    );
                })}
                {graph.nodes.map((node) => {
                    const p = positions.get(node.id);
                    if (!p) return null;
                    const highlighted = graph.highlighted.has(node.id);
                    const props = {
                        fill: node.color,
                        stroke: selected === node.id ? '#ffa500' : '#2B7CE9',
                        strokeWidth: selected === node.id ? 3 : 1
                    };
                    return (
                        <g
                            className="cursor-pointer"
                            data-node-id={node.id}
                            key={node.id}
                            onPointerUp={(event) => {
                                event.stopPropagation();
                                if (!drag.current?.moved) onSelect(node.id);
                                drag.current = undefined;
                            }}
                            transform={`translate(${p.x},${p.y})`}
                        >
                            {node.shape === 'dot' ? (
                                <circle r={node.size} {...props} />
                            ) : (
                                <polygon
                                    points={
                                        node.shape === 'hexagon'
                                            ? hexagon(node.size)
                                            : diamond(node.size)
                                    }
                                    {...props}
                                />
                            )}
                            <text
                                className="select-none"
                                fill={highlighted ? '#F19B4A' : 'currentColor'}
                                fontSize={14}
                                fontWeight={highlighted ? 700 : 400}
                                textAnchor="middle"
                                y={node.size + 16}
                            >
                                {node.label}
                            </text>
                        </g>
                    );
                })}
            </g>
        </svg>
    );
}
