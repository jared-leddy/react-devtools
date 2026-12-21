import { Fragment, useEffect, useState } from 'react';

/** Parses `?perf=N`; returns null unless N is a whole number from 1 to 50,000. */
export function parsePerfCount(search: string): number | null {
    const raw = new URLSearchParams(search).get('perf');
    if (!raw || !/^\d+$/.test(raw)) return null;
    const count = Number(raw);
    return count >= 1 && count <= 50_000 ? count : null;
}

const FAN_OUT = 8;

/** How many `PerfNode` components have mounted (read by the tests). */
export const perfStats = { mounted: 0 };

function PerfNode({ count, index }: { count: number; index: number }) {
    useEffect(() => {
        perfStats.mounted += 1;
        return () => {
            perfStats.mounted -= 1;
        };
    }, []);
    const first = index * FAN_OUT + 1;
    const children: number[] = [];
    for (let child = first; child < first + FAN_OUT && child < count; child++)
        children.push(child);
    return (
        <Fragment>
            {children.map((child) => (
                <PerfNode count={count} index={child} key={child} />
            ))}
        </Fragment>
    );
}

/**
 * Exposes `window.__perfBurst(commits, intervalMs)` for measurements: it
 * updates one leaf's state that many times and resolves when it is done.
 */
function PerfBurst() {
    const [ticks, setTicks] = useState(0);
    useEffect(() => {
        const target = globalThis as {
            __perfBurst?: (
                commits: number,
                intervalMs: number
            ) => Promise<void>;
        };
        target.__perfBurst = (commits, intervalMs) =>
            new Promise((resolve) => {
                let done = 0;
                const timer = window.setInterval(() => {
                    setTicks((value) => value + 1);
                    done += 1;
                    if (done >= commits) {
                        window.clearInterval(timer);
                        resolve();
                    }
                }, intervalMs);
            });
        return () => {
            delete target.__perfBurst;
        };
    }, []);
    return <output data-testid="perf-ticks">{ticks}</output>;
}

/**
 * A tree of exactly `count` function components (no wrapper elements),
 * eight children per node, for measuring the backend and the panel at a
 * known size.
 */
export function PerfFixture({ count }: { count: number }) {
    return (
        <main>
            <h1>Performance fixture</h1>
            <p data-testid="perf-count">{count} components</p>
            <PerfBurst />
            <PerfNode count={count} index={0} />
        </main>
    );
}
