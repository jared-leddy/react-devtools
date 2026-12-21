import { render, screen } from '@testing-library/react';
import { componentTreeTags, NodeTag } from '../src/applet/components/NodeTag';
import { toTreeNodes } from '../src/applet/utils/tree';

describe('component tags', () => {
    it('keeps only the tags that set a component apart', () => {
        expect(
            componentTreeTags(['FunctionComponent', 'component', 'function'])
        ).toEqual([]);
        expect(
            componentTreeTags([
                'MemoComponent',
                'memo',
                'component',
                'boundary',
                'suspense',
                'constructor'
            ])
        ).toEqual(['memo', 'suspense']);
        expect(componentTreeTags()).toEqual([]);
    });

    it('filters the tags of the session tree', () => {
        const [node] = toTreeNodes([
            {
                displayName: 'App',
                id: 'a',
                rootId: 'r',
                tags: ['ClassComponent', 'component', 'class'],
                type: 'class'
            }
        ]);
        expect(node?.tags).toEqual(['class']);
    });

    it('colours React tags and leaves other strings neutral', () => {
        render(
            <>
                <NodeTag tag="suspense" />
                <NodeTag tag="custom" />
            </>
        );
        expect(screen.getByText('suspense').style.backgroundColor).toBe(
            'rgb(228, 146, 228)'
        );
        expect(screen.getByText('custom').style.backgroundColor).toBe('');
        expect(screen.getByText('custom').className).toContain(
            'bg-gray-500/30'
        );
    });

    it('uses the colours an inspector tag brings, as numbers or CSS', () => {
        render(
            <>
                <NodeTag
                    tag={{
                        backgroundColor: 0x0000ff,
                        label: 'numbers',
                        textColor: 0xffffff,
                        tooltip: 'why'
                    }}
                />
                <NodeTag tag={{ backgroundColor: 'red', label: 'css' }} />
                <NodeTag tag={{ label: 'bare' }} />
            </>
        );
        expect(screen.getByText('numbers').style.backgroundColor).toBe(
            'rgb(0, 0, 255)'
        );
        expect(screen.getByText('numbers').style.color).toBe(
            'rgb(255, 255, 255)'
        );
        expect(screen.getByText('css').style.backgroundColor).toBe('red');
        expect(screen.getByText('bare').className).toContain('bg-gray-500/30');
    });
});
