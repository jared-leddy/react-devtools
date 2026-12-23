import { fireEvent, render, screen } from '@testing-library/react';
import { RootStateViewer } from '../src/applet/components/state/RootStateViewer';
import { ExpandedProvider } from '../src/applet/composables/toggle-expanded';
import { toCopyText, toPathText } from '../src/applet/utils/copy';
import type { InspectorStateField } from '../src/applet/utils/state';

function field(key: string, value: unknown): InspectorStateField {
    return { editable: false, key, path: [key], stateType: 'props', value };
}

function renderState(data: Record<string, InspectorStateField[]>) {
    return render(
        <ExpandedProvider id="test" initial={['0', '1', '2']}>
            <RootStateViewer
                data={data}
                expandedStateId="test"
                inspectorId="components"
                nodeId="n1"
            />
        </ExpandedProvider>
    );
}

describe('copy text', () => {
    it('copies plain data instead of the transport shape', () => {
        const value = {
            _custom: {
                display: 'Map(1)',
                type: 'map',
                value: [{ _custom: { display: 'Entry 0', type: 'map-entry' } }]
            }
        };

        expect(toCopyText(value)).toBe(JSON.stringify(['Entry 0'], null, 2));
        expect(toCopyText('text')).toBe('text');
        expect(toCopyText(3)).toBe('3');
        expect(toCopyText(undefined)).toBe('undefined');
        expect(toCopyText(null)).toBe('null');
    });

    it('does not throw on BigInt, symbols, functions or deep values', () => {
        let deep: unknown = 'leaf';
        for (let index = 0; index < 100; index++) deep = { deep };

        expect(toCopyText({ big: 10n })).toContain('10n');
        expect(() =>
            toCopyText({ fn: () => 1, sym: Symbol('s') })
        ).not.toThrow();
        expect(toCopyText(deep)).toContain('[Max depth]');
    });

    it('writes paths the way they would be typed', () => {
        expect(toPathText(['props'])).toBe('props');
        expect(toPathText(['props', 'items', '0', 'label'])).toBe(
            'props.items[0].label'
        );
        expect(toPathText(['props', 'data-id', 'a b'])).toBe(
            'props["data-id"]["a b"]'
        );
    });
});

describe('value inspector', () => {
    it('keeps sections distinct and builds nested rows only when opened', () => {
        const big = Object.fromEntries(
            Array.from({ length: 100 }, (_, index) => [`k${index}`, index])
        );
        const { container } = renderState({
            context: [field('theme', 'dark')],
            hooks: [field('count', 1)],
            props: [field('config', big)]
        });

        for (const name of ['props', 'hooks', 'context'])
            expect(screen.getByText(name)).toBeInTheDocument();
        expect(screen.queryByText('k0')).not.toBeInTheDocument();
        const before = container.querySelectorAll('.font-data-field').length;
        fireEvent.click(screen.getByText('config'));
        expect(screen.getByText('k0')).toBeInTheDocument();
        expect(screen.getByText('k29')).toBeInTheDocument();
        expect(screen.queryByText('k30')).not.toBeInTheDocument();
        expect(
            container.querySelectorAll('.font-data-field').length - before
        ).toBe(30);
    });

    it('opens deep objects level by level and truncates long values', () => {
        let deep: unknown = { leaf: 'x'.repeat(5000) };
        for (let index = 0; index < 12; index++) deep = { [`l${index}`]: deep };
        renderState({ props: [field('tree', deep)] });

        fireEvent.click(screen.getByText('tree'));
        for (let index = 11; index >= 0; index--)
            fireEvent.click(screen.getByText(`l${index}`));
        const leaf = screen.getByText('leaf');
        const value = leaf.parentElement?.querySelector('.truncate');

        expect(value).not.toBeNull();
        expect(value?.className).toContain('max-w-[30rem]');
    });
});
