import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { toListItems } from '../src/applet/components/timeline/EventList';
import { formatTime } from '../src/applet/utils/date';
import { TimelinePage } from '../src/pages/timeline';
import { DevToolsSessionProvider } from '../src/session';

const layers = [
    { id: 'clicks', label: 'Clicks' },
    { id: 'renders', label: 'Renders' }
];
const events = [
    {
        data: { x: 1, tags: ['a', 'b'] },
        groupId: 'g1',
        layerId: 'clicks',
        subtitle: 'button',
        time: 1000,
        title: 'click'
    },
    { groupId: 'g1', layerId: 'clicks', time: 1500, title: 'click again' },
    { layerId: 'renders', time: 2000, title: 'render App' }
];

function renderPage(
    patch: Record<string, unknown> = {
        timelineEvents: events,
        timelineLayers: layers
    },
    controls: Partial<DevToolsSession> = {}
) {
    const snapshot = {
        sessionId: 's',
        state: { ...createInitialDevToolsCoreState(), ...patch },
        status: 'connected' as const
    };
    const session: DevToolsSession = {
        connect: async () => {},
        dispose: () => {},
        getSnapshot: () => snapshot,
        subscribe: () => () => {},
        ...controls
    };
    return render(
        <MemoryRouter>
            <DevToolsSessionProvider session={session}>
                <TimelinePage />
            </DevToolsSessionProvider>
        </MemoryRouter>
    );
}

describe('timeline utils', () => {
    it('formats a clock time with optional milliseconds', () => {
        expect(formatTime(0)).toMatch(/^\d\d:\d\d:\d\d$/);
        expect(formatTime(5, 'ms')).toMatch(/\.005$/);
    });

    it('starts a new colour whenever the group changes', () => {
        const items = toListItems([
            { groupId: 'a', layerId: 'l', title: '1' },
            { groupId: 'a', layerId: 'l', title: '2' },
            { groupId: 'b', layerId: 'l', title: '3' }
        ]);
        expect(items[0]?.color).toBe(items[1]?.color);
        expect(items[2]?.color).not.toBe(items[1]?.color);
    });
});

describe('TimelinePage', () => {
    it('lists the layers and the first layer events', () => {
        renderPage();
        expect(screen.getByText('Clicks')).toBeInTheDocument();
        expect(screen.getByText('Renders')).toBeInTheDocument();
        expect(screen.getByText('click')).toBeInTheDocument();
        expect(screen.getByText('click again')).toBeInTheDocument();
        expect(screen.queryByText('render App')).not.toBeInTheDocument();
    });

    it('shows event and group info for the selected event', () => {
        renderPage();
        expect(screen.getByText('Event Info')).toBeInTheDocument();
        expect(screen.getByText('Group Info')).toBeInTheDocument();
        expect(screen.getByText('duration')).toBeInTheDocument();
        expect(screen.getByText('"500ms"')).toBeInTheDocument();
        fireEvent.click(screen.getByText('click again'));
        expect(screen.queryByText('tags')).not.toBeInTheDocument();
    });

    it('switches layers and clears events', () => {
        renderPage();
        fireEvent.click(screen.getByText('Renders'));
        expect(screen.getByText('render App')).toBeInTheDocument();
        expect(screen.queryByText('click')).not.toBeInTheDocument();
        fireEvent.click(screen.getByText('Clicks'));
        const clear = document.querySelector(
            '.cursor-pointer.text-xl'
        ) as HTMLElement;
        fireEvent.click(clear);
        expect(screen.getByText('No events')).toBeInTheDocument();
    });

    it('shows an empty state without layers or events', () => {
        renderPage({ timelineEvents: [], timelineLayers: [] });
        expect(screen.getByText('No events')).toBeInTheDocument();
    });
});

describe('TimelinePage recording controls', () => {
    const base = { timelineEvents: events, timelineLayers: layers };

    it('pauses and resumes the page through the session', () => {
        const setTimelineRecording = jest.fn(async (enabled: boolean) => ({
            ok: true as const,
            enabled
        }));
        const { unmount } = renderPage(base, { setTimelineRecording });
        expect(screen.queryByText('Not recording')).not.toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Stop recording'));
        expect(setTimelineRecording).toHaveBeenCalledWith(false);
        unmount();

        renderPage(
            { ...base, timelineRecording: false },
            { setTimelineRecording }
        );
        expect(screen.getByText('Not recording')).toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Start recording'));
        expect(setTimelineRecording).toHaveBeenLastCalledWith(true);
    });

    it('hides the recording control when the session cannot pause the page', () => {
        renderPage(base);
        expect(
            screen.queryByLabelText('Stop recording')
        ).not.toBeInTheDocument();
    });

    it('clears through the page instead of hiding events locally', () => {
        const clearTimeline = jest.fn(async () => ({ ok: true as const }));
        renderPage(base, { clearTimeline });
        fireEvent.click(
            document.querySelector('.cursor-pointer.text-xl') as HTMLElement
        );
        expect(clearTimeline).toHaveBeenCalledTimes(1);
        expect(screen.getByText('click')).toBeInTheDocument();
    });

    it('says why the list is empty while paused', () => {
        renderPage({
            timelineEvents: [],
            timelineLayers: layers,
            timelineRecording: false
        });
        expect(screen.getByText('No events')).toBeInTheDocument();
        expect(screen.getByText(/Recording is paused/)).toBeInTheDocument();
    });

    it('reports dropped events', () => {
        renderPage({ ...base, timelineDropped: 7 });
        expect(screen.getByText(/7 older events dropped/)).toBeInTheDocument();
    });

    it('filters events by title and subtitle', () => {
        renderPage(base);
        const input = screen.getByPlaceholderText('Filter events...');
        fireEvent.change(input, { target: { value: 'button' } });
        expect(screen.getByText('click')).toBeInTheDocument();
        expect(screen.queryByText('click again')).not.toBeInTheDocument();
        fireEvent.change(input, { target: { value: 'zzz' } });
        expect(
            screen.getByText('Nothing matches this filter.')
        ).toBeInTheDocument();
    });
});
