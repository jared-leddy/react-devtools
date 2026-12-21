import { act, render, screen } from '@testing-library/react';
import { parsePerfCount, PerfFixture, perfStats } from '../src/PerfFixture';

describe('performance fixture', () => {
    it('accepts only whole counts in range', () => {
        expect(parsePerfCount('?perf=1000')).toBe(1000);
        expect(parsePerfCount('?perf=0')).toBeNull();
        expect(parsePerfCount('?perf=-5')).toBeNull();
        expect(parsePerfCount('?perf=1e3')).toBeNull();
        expect(parsePerfCount('?perf=50001')).toBeNull();
        expect(parsePerfCount('')).toBeNull();
    });

    it('renders exactly the requested number of nodes', () => {
        render(<PerfFixture count={37} />);
        expect(perfStats.mounted).toBe(37);
        expect(screen.getByTestId('perf-count')).toHaveTextContent(
            '37 components'
        );
    });

    it('bursts the requested number of commits', async () => {
        jest.useFakeTimers();
        try {
            render(<PerfFixture count={3} />);
            const burst = (
                globalThis as unknown as {
                    __perfBurst: (n: number, ms: number) => Promise<void>;
                }
            ).__perfBurst;
            let finished = false;
            void burst(5, 10).then(() => {
                finished = true;
            });
            await act(async () => {
                await jest.advanceTimersByTimeAsync(60);
            });
            expect(screen.getByTestId('perf-ticks')).toHaveTextContent('5');
            expect(finished).toBe(true);
        } finally {
            jest.useRealTimers();
        }
    });
});
