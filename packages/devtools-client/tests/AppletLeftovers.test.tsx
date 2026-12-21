import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { DevToolsSession } from '@devtools/core/browser';
import { createInitialDevToolsCoreState } from '../../devtools-core/src/state';
import { AppConnecting } from '../src/applet/components/basic/AppConnecting';
import { SelectiveList } from '../src/applet/components/basic/SelectiveList';
import { Settings } from '../src/applet/components/settings/Settings';
import { useCustomInspector } from '../src/applet/composables/custom-inspector';
import {
    CustomInspectorStateProvider,
    useCustomInspectorState
} from '../src/applet/composables/custom-inspector-state';
import { toHex } from '../src/applet/utils/color';
import {
    searchDeepInObject,
    specialTokenToString
} from '../src/applet/utils/search';
import { AppConnecting as ClientAppConnecting } from '../src/components/AppConnecting';
import { DevToolsSessionProvider } from '../src/session';

describe('toHex', () => {
    it('pads to six digits', () => {
        expect(toHex(0x61dafb)).toBe('61dafb');
        expect(toHex(255)).toBe('0000ff');
    });
});

describe('searchDeepInObject', () => {
    it('matches keys, values, nesting and special tokens case-insensitively', () => {
        expect(searchDeepInObject({ Name: 'x' }, 'name')).toBe(true);
        expect(searchDeepInObject({ a: { b: ['Hello'] } }, 'hello')).toBe(true);
        expect(searchDeepInObject({ a: null }, 'null')).toBe(true);
        expect(searchDeepInObject({ a: undefined }, 'undefined')).toBe(true);
        expect(searchDeepInObject({ a: NaN }, 'nan')).toBe(true);
        expect(searchDeepInObject({ a: -Infinity }, '-infinity')).toBe(true);
        expect(searchDeepInObject({ a: 1 }, 'zzz')).toBe(false);
    });

    it('reads _custom display/value pairs', () => {
        expect(
            searchDeepInObject(
                { a: { _custom: { display: 'Shown', value: 'v' } } },
                'shown'
            )
        ).toBe(true);
    });

    it('survives cycles and shared references and caps depth', () => {
        const loop: Record<string, unknown> = { name: 'a' };
        loop.self = loop;
        expect(searchDeepInObject({ loop }, 'nothing')).toBe(false);
        const shared = { deep: 'needle' };
        expect(searchDeepInObject({ a: shared, b: shared }, 'needle')).toBe(
            true
        );
        expect(searchDeepInObject({ a: shared, b: shared }, 'miss')).toBe(
            false
        );
        let nested: Record<string, unknown> = { leaf: 'needle' };
        for (let i = 0; i < 15; i++) nested = { child: nested };
        expect(searchDeepInObject(nested, 'needle')).toBe(false);
        let nestedArray: unknown[] = ['needle'];
        for (let i = 0; i < 15; i++) nestedArray = [nestedArray];
        expect(searchDeepInObject({ list: nestedArray }, 'needle')).toBe(false);
    });

    it('names non-JSON tokens', () => {
        expect(specialTokenToString(3)).toBe(false);
        expect(specialTokenToString(Infinity)).toBe('Infinity');
    });
});

describe('SelectiveList', () => {
    it('marks the selection and reports clicks', () => {
        const onSelect = jest.fn();
        render(
            <SelectiveList
                data={[
                    { id: 'a', label: 'Alpha', tags: [{ label: 'new' }] },
                    { id: 'b', label: 'Beta' }
                ]}
                onSelect={onSelect}
                selected="b"
            />
        );
        expect(screen.getByText('Beta').className).toContain('active');
        expect(screen.getByText('Alpha').className).not.toContain('active');
        expect(screen.getByText('new')).toBeTruthy();
        fireEvent.click(screen.getByText('Alpha'));
        expect(onSelect).toHaveBeenCalledWith('a');
    });

    it('works without a handler', () => {
        render(<SelectiveList data={[{ id: 'a', label: 'Alpha' }]} />);
        fireEvent.click(screen.getByText('Alpha'));
    });
});

describe('Settings', () => {
    it('renders each option type and reports changes', () => {
        const onUpdate = jest.fn();
        render(
            <Settings
                onUpdate={onUpdate}
                options={{
                    flag: { label: 'Flag', type: 'boolean' },
                    mode: {
                        label: 'Mode',
                        options: [{ label: 'Fast', value: 'fast' }],
                        type: 'choice'
                    },
                    name: { label: 'Name', type: 'text' },
                    other: { label: 'Other choice', type: 'choice' }
                }}
                values={{ flag: false, mode: 'fast' }}
            />
        );
        expect(screen.getByText('Flag')).toBeTruthy();
        expect(screen.getByText('Mode')).toBeTruthy();
        fireEvent.click(screen.getByRole('checkbox'));
        expect(onUpdate).toHaveBeenCalledWith('flag', true);
        fireEvent.change(screen.getByRole('textbox'), {
            target: { value: 'hi' }
        });
        expect(onUpdate).toHaveBeenCalledWith('name', 'hi');
    });
});

describe('AppConnecting', () => {
    it('shows the React logo and children; the client entry shares it', () => {
        expect(ClientAppConnecting).toBe(AppConnecting);
        render(<AppConnecting>waiting</AppConnecting>);
        expect(screen.getByLabelText('React logo')).toBeTruthy();
        expect(screen.getByText('waiting')).toBeTruthy();
    });
});

describe('custom inspector composables', () => {
    it('keeps and updates inspector state', () => {
        const wrapper = ({ children }: { children: ReactNode }) => (
            <CustomInspectorStateProvider>
                {children}
            </CustomInspectorStateProvider>
        );
        const { result } = renderHook(() => useCustomInspectorState(), {
            wrapper
        });
        expect(result.current[0].timelineLayerIds).toEqual([]);
        expect(() => renderHook(() => useCustomInspectorState())).toThrow(
            'CustomInspectorStateProvider'
        );
    });

    it('lists registered inspectors once each', () => {
        const snapshot = {
            sessionId: 's',
            state: {
                ...createInitialDevToolsCoreState(),
                customInspectors: [
                    { id: 'a', label: 'A', pluginId: 'p' },
                    { id: 'a', label: 'A again' },
                    { id: 'b', label: 'B' }
                ]
            },
            status: 'connected' as const
        };
        const session = {
            connect: async () => {},
            dispose: () => {},
            getSnapshot: () => snapshot,
            subscribe: () => () => {}
        } as unknown as DevToolsSession;
        const { result } = renderHook(() => useCustomInspector(), {
            wrapper: ({ children }) => (
                <DevToolsSessionProvider session={session}>
                    {children}
                </DevToolsSessionProvider>
            )
        });
        expect(result.current.registeredInspector.map((i) => i.id)).toEqual([
            'a',
            'b'
        ]);
        expect(result.current.registeredInspector[0]?.label).toBe('A');
    });
});
