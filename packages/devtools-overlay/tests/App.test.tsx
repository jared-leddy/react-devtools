import { act, fireEvent, render, screen } from '@testing-library/react';
import { DevtoolsOverlay, resolveDefaultInspectTarget } from '../src/App';
import {
    getFrameState,
    resetFrameState,
    updateFrameState
} from '../src/composables/state';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import type { DevToolsSession } from '@devtools/core/browser';

function rect(init: Partial<DOMRect> = {}): DOMRect {
    return {
        bottom: 70,
        height: 40,
        left: 10,
        right: 110,
        top: 30,
        width: 100,
        x: 10,
        y: 30,
        toJSON() {
            return {};
        },
        ...init
    };
}

const entry = () =>
    screen.getByRole('button', { name: 'Toggle devtools panel' });
const inspector = () =>
    screen.getByRole('button', { name: 'Toggle component inspector' });

beforeEach(() => {
    window.localStorage.clear();
    resetFrameState();
});

afterEach(() => {
    jest.useRealTimers();
});

describe('DevtoolsOverlay', () => {
    it('bridges a supplied host session to its iframe and releases only the relay', async () => {
        const snapshot = {
            sessionId: 'host',
            serverId: 'actual-backend',
            status: 'connected' as const,
            state: createInitialDevToolsCoreState(),
            capabilities: {
                roots: true,
                components: true,
                componentState: true,
                highlight: false,
                inspect: false,
                edit: false,
                execute: false,
                stores: false
            }
        };
        const listeners = new Set<() => void>();
        const session: DevToolsSession = {
            getSnapshot: () => snapshot,
            connect: jest.fn(async () => {}),
            subscribe(fn) {
                listeners.add(fn);
                return () => {
                    listeners.delete(fn);
                };
            },
            dispose: jest.fn()
        };
        const { unmount } = render(
            <DevtoolsOverlay
                defaultOpen
                session={session}
                clientUrl="/client/"
            />
        );
        const iframe = document.querySelector('iframe')!;
        expect(iframe.src).toContain('__devtools_session=iframe');
        await act(async () => {
            fireEvent.load(iframe);
        });
        expect(listeners.size).toBe(3);
        await act(async () => {
            fireEvent.load(iframe);
        });
        expect(listeners.size).toBe(3);
        unmount();
        expect(listeners.size).toBe(0);
        expect(session.dispose).not.toHaveBeenCalled();
    });

    it('renders the floating panel with the logo and inspector buttons', () => {
        render(<DevtoolsOverlay />);
        const anchor = screen.getByTestId('react-devtools-overlay');
        expect(anchor).toHaveClass('react-devtools__anchor');
        expect(anchor).toHaveAttribute('data-react-devtools-overlay', 'true');
        expect(entry()).toHaveAttribute('title', 'Toggle React DevTools');
        expect(inspector()).toHaveAttribute('aria-pressed', 'false');
        expect(
            screen.queryByRole('link', {
                name: 'Open React DevTools in separate window'
            })
        ).toBeNull();
    });

    it('toggles the panel, reports it, and creates the iframe once', () => {
        const onToggle = jest.fn();
        render(<DevtoolsOverlay clientUrl="/client/" onToggle={onToggle} />);
        expect(document.querySelector('iframe')).toBeNull();
        fireEvent.click(entry());
        const iframe = document.querySelector('iframe')!;
        expect(iframe.src).toContain('/client/');
        expect(onToggle).toHaveBeenLastCalledWith(true);
        expect(getFrameState().open).toBe(true);
        fireEvent.click(entry());
        expect(onToggle).toHaveBeenLastCalledWith(false);
        fireEvent.click(entry());
        expect(document.querySelectorAll('iframe')).toHaveLength(1);
        expect(document.querySelector('iframe')).toBe(iframe);
    });

    it('keeps the iframe mounted when configured', () => {
        render(<DevtoolsOverlay keepMounted />);
        expect(document.querySelector('iframe')).not.toBeNull();
        expect(getFrameState().open).toBe(false);
    });

    it('persists the frame state and offers the separate window', () => {
        render(<DevtoolsOverlay clientUrl="/client/" defaultOpen />);
        expect(
            JSON.parse(
                window.localStorage.getItem('__react-devtools-frame-state__')!
            ).open
        ).toBe(true);
        const link = screen.getByRole('link', {
            name: 'Open React DevTools in separate window'
        });
        expect(link.getAttribute('href')).toContain(
            '__devtools_session=broadcast-channel'
        );
        expect(link.getAttribute('href')).toContain('__devtools_channel=');
    });

    it('toggles with the keyboard shortcut', () => {
        render(<DevtoolsOverlay />);
        fireEvent.keyDown(window, { altKey: true, key: 'D', shiftKey: true });
        expect(getFrameState().open).toBe(true);
        fireEvent.keyDown(window, { altKey: true, key: 'D', shiftKey: true });
        expect(getFrameState().open).toBe(false);
        fireEvent.keyDown(window, { key: 'D' });
        expect(getFrameState().open).toBe(false);
    });

    it('applies settings sent by the client iframe', () => {
        render(<DevtoolsOverlay defaultOpen />);
        const iframe = document.querySelector('iframe')!;
        const message = {
            state: {
                interactionCloseOnOutsideClick: true,
                minimizePanelInteractive: 0,
                reduceMotion: true,
                showPanel: false
            },
            type: 'react-devtools:client-state'
        };
        act(() => {
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: message,
                    source: window
                })
            );
        });
        expect(getFrameState().reduceMotion).toBe(false);
        act(() => {
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: message,
                    source: iframe.contentWindow
                })
            );
        });
        expect(getFrameState()).toMatchObject({
            closeOnOutsideClick: true,
            minimizePanelInactive: 0,
            preferShowFloatingPanel: false,
            reduceMotion: true
        });
        expect(screen.getByTestId('react-devtools-overlay')).toHaveClass(
            'reduce-motion',
            'react-devtools__anchor--hide'
        );
        expect(screen.getByTestId('react-devtools-overlay').style.display).toBe(
            ''
        );
        fireEvent.click(entry());
        expect(screen.getByTestId('react-devtools-overlay').style.display).toBe(
            'none'
        );
    });

    it('shows, hides and flips the panel when the client asks', () => {
        render(<DevtoolsOverlay defaultOpen />);
        const iframe = document.querySelector('iframe')!;
        const send = (data: unknown, source: MessageEventSource | null) =>
            act(() => {
                window.dispatchEvent(
                    new MessageEvent('message', { data, source })
                );
            });
        const toggle = 'react-devtools:toggle-panel';

        send({ type: toggle, visible: false }, iframe.contentWindow);
        expect(getFrameState().open).toBe(false);
        send({ type: toggle, visible: true }, iframe.contentWindow);
        expect(getFrameState().open).toBe(true);
        send({ type: toggle }, iframe.contentWindow);
        expect(getFrameState().open).toBe(false);
        send({ type: toggle }, iframe.contentWindow);
        expect(getFrameState().open).toBe(true);
    });

    it('ignores toggle requests from other windows or with a bad value', () => {
        render(<DevtoolsOverlay defaultOpen />);
        const iframe = document.querySelector('iframe')!;
        const send = (data: unknown, source: MessageEventSource | null) =>
            act(() => {
                window.dispatchEvent(
                    new MessageEvent('message', { data, source })
                );
            });
        const toggle = 'react-devtools:toggle-panel';

        send({ type: toggle, visible: false }, window);
        send({ type: toggle, visible: 'no' }, iframe.contentWindow);
        send({ type: toggle, visible: 0 }, iframe.contentWindow);
        expect(getFrameState().open).toBe(true);
    });

    it('closes on an outside click only when the client asks for it', () => {
        render(<DevtoolsOverlay defaultOpen />);
        fireEvent.mouseDown(document.body);
        expect(getFrameState().open).toBe(true);
        act(() => {
            window.dispatchEvent(
                new MessageEvent('message', {
                    data: {
                        state: { interactionCloseOnOutsideClick: true },
                        type: 'react-devtools:client-state'
                    },
                    source: document.querySelector('iframe')!.contentWindow
                })
            );
        });
        fireEvent.mouseDown(entry());
        expect(getFrameState().open).toBe(true);
        fireEvent.mouseDown(document.body);
        expect(getFrameState().open).toBe(false);
    });

    it('docks to the side the panel is dragged to', () => {
        Object.defineProperty(window, 'PointerEvent', {
            configurable: true,
            value: MouseEvent
        });
        render(<DevtoolsOverlay defaultOpen />);
        const panel = document.querySelector('.react-devtools__panel')!;
        panel.getBoundingClientRect = () =>
            rect({ height: 30, left: 0, top: 0, width: 60 });
        fireEvent.pointerDown(panel, { clientX: 30, clientY: 15 });
        fireEvent(
            window,
            new MouseEvent('pointermove', { clientX: 1020, clientY: 380 })
        );
        expect(getFrameState().position).toBe('right');
        fireEvent(
            window,
            new MouseEvent('pointermove', { clientX: 4, clientY: 380 })
        );
        expect(getFrameState().position).toBe('left');
        fireEvent(
            window,
            new MouseEvent('pointermove', { clientX: 500, clientY: 4 })
        );
        expect(getFrameState().position).toBe('top');
        expect(getFrameState().left).toBe(50);
        fireEvent(
            window,
            new MouseEvent('pointermove', { clientX: 500, clientY: 760 })
        );
        expect(getFrameState().position).toBe('bottom');
        fireEvent(window, new MouseEvent('pointerup'));
        fireEvent(
            window,
            new MouseEvent('pointermove', { clientX: 10, clientY: 10 })
        );
        expect(getFrameState().position).toBe('bottom');
        expect(screen.getByTestId('react-devtools-overlay')).toHaveClass(
            'react-devtools__anchor'
        );
    });

    it('lays out vertically on the side edges and hides when minimized', () => {
        updateFrameState({ minimizePanelInactive: 0, position: 'right' });
        render(<DevtoolsOverlay />);
        const anchor = screen.getByTestId('react-devtools-overlay');
        expect(anchor).toHaveClass(
            'react-devtools__anchor--vertical',
            'react-devtools__anchor--hide'
        );
        const panel = document.querySelector<HTMLElement>(
            '.react-devtools__panel'
        )!;
        expect(panel.style.transform).toContain('rotate(90deg)');
        expect(panel.style.borderTopLeftRadius).toBe('0');
        act(() => updateFrameState({ position: 'bottom' }));
        expect(panel.style.borderBottomLeftRadius).toBe('0');
        act(() => updateFrameState({ position: 'top', top: 10 }));
        expect(panel.style.transform).toContain('translate(-50%');
    });

    it('resizes the frame from its handles', () => {
        render(<DevtoolsOverlay defaultOpen />);
        const iframe = document.querySelector('iframe')!;
        iframe.getBoundingClientRect = () =>
            rect({ bottom: 700, left: 100, right: 900, top: 300 });
        const handle = (name: string) =>
            document.querySelector<HTMLElement>(`[data-resize="${name}"]`)!;
        expect(handle('bottom').style.display).toBe('none');
        fireEvent.mouseDown(handle('top'));
        fireEvent.mouseMove(window, { clientY: 400 });
        expect(getFrameState().height).toBeCloseTo(
            (300 / window.innerHeight) * 100
        );
        fireEvent.mouseUp(window);
        fireEvent.mouseDown(handle('left-top'));
        fireEvent.mouseMove(window, { clientX: 300, clientY: 100 });
        expect(getFrameState().width).toBeCloseTo(
            (600 / window.innerWidth) * 100
        );
        fireEvent.mouseLeave(window);
        fireEvent.mouseDown(handle('right-top'));
        fireEvent.mouseMove(window, { clientX: 700, clientY: 100 });
        expect(getFrameState().width).toBeCloseTo(
            (600 / window.innerWidth) * 100
        );
        fireEvent.mouseUp(window);
        fireEvent.mouseDown(handle('bottom-left'));
        fireEvent.mouseUp(window);
        fireEvent.mouseMove(window, { clientX: 1, clientY: 1 });
        fireEvent.mouseDown(handle('bottom-right'));
        fireEvent.mouseMove(window, { clientX: 500, clientY: 500 });
        expect(getFrameState().height).toBeCloseTo(
            (200 / window.innerHeight) * 100
        );
        fireEvent.mouseUp(window);
    });

    it('hides the panel while the picker is active and restores it after', () => {
        render(<DevtoolsOverlay defaultOpen onInspectTarget={jest.fn()} />);
        expect(getFrameState().open).toBe(true);
        fireEvent.click(inspector());
        expect(getFrameState().open).toBe(false);
        expect(inspector()).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(entry());
        expect(inspector()).toHaveAttribute('aria-pressed', 'false');
        expect(getFrameState().open).toBe(true);
    });

    it('draws a hover overlay and selects an inspected target on click', () => {
        const onInspectTarget = jest.fn();
        const target = document.createElement('button');
        target.setAttribute('data-react-devtools-component-id', 'component:1');
        target.setAttribute('data-react-devtools-root-id', 'root:1');
        target.setAttribute('data-react-devtools-source', '/src/App.tsx:4:12');
        target.getBoundingClientRect = jest.fn(() => rect());
        document.body.appendChild(target);
        render(<DevtoolsOverlay onInspectTarget={onInspectTarget} />);
        fireEvent.click(inspector());
        fireEvent.pointerMove(target);
        expect(screen.getByTestId('react-devtools-inspect-box')).toHaveStyle({
            height: '40px',
            left: '10px',
            top: '30px',
            width: '100px'
        });
        fireEvent.click(target);
        expect(onInspectTarget).toHaveBeenCalledWith(
            expect.objectContaining({
                componentId: 'component:1',
                rootId: 'root:1',
                source: {
                    columnNumber: 12,
                    fileName: '/src/App.tsx',
                    lineNumber: 4
                }
            })
        );
        expect(
            screen.queryByTestId('react-devtools-inspect-box')
        ).not.toBeInTheDocument();
        expect(inspector()).toHaveAttribute('aria-pressed', 'false');
    });

    it('exits inspect mode on Escape and does not swallow later app clicks', () => {
        const appClick = jest.fn();
        const target = document.createElement('button');
        target.setAttribute('data-react-devtools-component-id', 'component:1');
        target.addEventListener('click', appClick);
        document.body.appendChild(target);
        render(<DevtoolsOverlay onInspectTarget={jest.fn()} />);
        fireEvent.click(inspector());
        expect(inspector()).toHaveAttribute('aria-pressed', 'true');
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(inspector()).toHaveAttribute('aria-pressed', 'false');
        fireEvent.click(target);
        expect(appClick).toHaveBeenCalledTimes(1);
    });

    it('ignores overlay clicks and unresolved targets while inspecting', () => {
        const onInspectTarget = jest.fn();
        const appClick = jest.fn();
        const target = document.createElement('button');
        target.addEventListener('click', appClick);
        document.body.appendChild(target);
        render(<DevtoolsOverlay onInspectTarget={onInspectTarget} />);
        fireEvent.click(inspector());
        fireEvent.pointerMove(inspector());
        fireEvent.click(inspector());
        fireEvent.click(target);
        expect(onInspectTarget).not.toHaveBeenCalled();
        expect(appClick).toHaveBeenCalledTimes(1);
    });

    it('clears inspect mode when the window loses focus', () => {
        render(
            <DevtoolsOverlay defaultInspecting onInspectTarget={jest.fn()} />
        );
        expect(inspector()).toHaveAttribute('aria-pressed', 'true');
        fireEvent.blur(window);
        expect(inspector()).toHaveAttribute('aria-pressed', 'false');
    });

    it('keeps inspecting when an element loses focus before selecting a page target', () => {
        const onInspectTarget = jest.fn();
        const target = document.createElement('button');
        target.setAttribute(
            'data-react-devtools-component-id',
            'component:blur-regression'
        );
        document.body.appendChild(target);
        render(
            <DevtoolsOverlay
                defaultInspecting
                onInspectTarget={onInspectTarget}
            />
        );
        fireEvent.blur(inspector());
        expect(inspector()).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(target);
        expect(onInspectTarget).toHaveBeenCalledWith(
            expect.objectContaining({
                componentId: 'component:blur-regression'
            })
        );
        expect(inspector()).toHaveAttribute('aria-pressed', 'false');
    });

    it('resolves default inspect targets from component and source metadata', () => {
        const target = document.createElement('div');
        target.setAttribute('data-react-devtools-component-id', 'component:1');
        target.setAttribute('data-react-devtools-root-id', 'root:1');
        target.setAttribute(
            'data-react-devtools-source',
            'C:\\src\\App.tsx:2:7'
        );
        target.getBoundingClientRect = jest.fn(() => ({
            bottom: 20,
            height: 10,
            left: 5,
            right: 15,
            top: 10,
            width: 10,
            x: 5,
            y: 10,
            toJSON() {
                return {};
            }
        }));

        expect(resolveDefaultInspectTarget(target)).toMatchObject({
            componentId: 'component:1',
            domRect: { height: 10, width: 10, x: 5, y: 10 },
            rootId: 'root:1',
            source: {
                columnNumber: 7,
                fileName: 'C:\\src\\App.tsx',
                lineNumber: 2
            }
        });

        expect(
            resolveDefaultInspectTarget(document.createElement('span'))
        ).toBe(null);

        target.setAttribute('data-react-devtools-source', 'invalid');
        expect(resolveDefaultInspectTarget(target)).toMatchObject({
            componentId: 'component:1',
            source: undefined
        });
    });
});

it('connects the default toolbar to the page backend and removes its picker on disposal', async () => {
    const { unmount } = render(
        <DevtoolsOverlay defaultOpen clientUrl="/client/" />
    );
    await act(async () => fireEvent.load(document.querySelector('iframe')!));
    const button = inspector();
    await act(async () => fireEvent.click(button));
    expect(
        document.querySelector('[data-react-devtools-picker]')
    ).not.toBeNull();
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await act(async () => fireEvent.click(button));
    expect(document.querySelector('[data-react-devtools-picker]')).toBeNull();
    await act(async () => fireEvent.click(button));
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.keyUp(window, { key: 'Escape' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await act(async () => fireEvent.click(button));
    unmount();
    expect(document.querySelector('[data-react-devtools-picker]')).toBeNull();
});
