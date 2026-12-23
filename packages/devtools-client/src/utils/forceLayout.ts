export interface LayoutNode {
    id: string;
}

export interface LayoutEdge {
    from: string;
    to: string;
}

export type Positions = Map<string, { x: number; y: number }>;

/**
 * Small force-directed layout (repulsion, springs, gravity) with a fixed
 * iteration budget. Stands in for vis-network's forceAtlas2Based solver.
 */
export function forceLayout(
    nodes: LayoutNode[],
    edges: LayoutEdge[],
    iterations = nodes.length > 800 ? 60 : 200
): Positions {
    const count = nodes.length;
    const x = new Float64Array(count);
    const y = new Float64Array(count);
    const index = new Map(nodes.map((node, i) => [node.id, i]));
    const radius = 40 * Math.sqrt(count);
    nodes.forEach((_, i) => {
        const angle = (i / Math.max(count, 1)) * Math.PI * 2;
        const ring = radius * (0.4 + ((i * 7919) % 100) / 170);
        x[i] = Math.cos(angle) * ring;
        y[i] = Math.sin(angle) * ring;
    });
    const links = edges.flatMap((edge) => {
        const a = index.get(edge.from);
        const b = index.get(edge.to);
        return a === undefined || b === undefined || a === b
            ? []
            : [[a, b] as const];
    });
    const spring = 90;
    for (let step = 0; step < iterations; step += 1) {
        const cooling = 1 - step / iterations;
        const fx = new Float64Array(count);
        const fy = new Float64Array(count);
        for (let i = 0; i < count; i += 1)
            for (let j = i + 1; j < count; j += 1) {
                let dx = x[i]! - x[j]!;
                let dy = y[i]! - y[j]!;
                let dist = Math.hypot(dx, dy);
                if (dist < 0.01) {
                    dx = ((i + j) % 3) - 1 || 1;
                    dy = ((i * j) % 3) - 1 || 1;
                    dist = Math.hypot(dx, dy);
                }
                const force = Math.min(6000 / (dist * dist), 50);
                fx[i]! += (dx / dist) * force;
                fy[i]! += (dy / dist) * force;
                fx[j]! -= (dx / dist) * force;
                fy[j]! -= (dy / dist) * force;
            }
        for (const [a, b] of links) {
            const dx = x[b]! - x[a]!;
            const dy = y[b]! - y[a]!;
            const dist = Math.hypot(dx, dy) || 1;
            const force = (dist - spring) * 0.05;
            fx[a]! += (dx / dist) * force;
            fy[a]! += (dy / dist) * force;
            fx[b]! -= (dx / dist) * force;
            fy[b]! -= (dy / dist) * force;
        }
        for (let i = 0; i < count; i += 1) {
            fx[i]! -= x[i]! * 0.01;
            fy[i]! -= y[i]! * 0.01;
            x[i]! += fx[i]! * cooling * 2;
            y[i]! += fy[i]! * cooling * 2;
        }
    }
    return new Map(nodes.map((node, i) => [node.id, { x: x[i]!, y: y[i]! }]));
}
