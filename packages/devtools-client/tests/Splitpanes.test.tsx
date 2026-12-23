import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Pane, Splitpanes } from '../src/components/common/Splitpanes';

function Harness({ horizontal = false }: { horizontal?: boolean }) {
    const [size, setSize] = useState(50);
    return (
        <Splitpanes
            horizontal={horizontal}
            onResize={(sizes) => setSize(sizes[0] ?? 50)}
        >
            <Pane minSize={15} size={size}>
                first
            </Pane>
            <Pane size={100 - size}>second</Pane>
        </Splitpanes>
    );
}

describe('Splitpanes keyboard resize', () => {
    it('is a labelled, focusable separator that reports its size', () => {
        render(<Harness />);
        const separator = screen.getByRole('separator', {
            name: 'Resize panes'
        });
        expect(separator).toHaveAttribute('tabindex', '0');
        expect(separator).toHaveAttribute('aria-orientation', 'vertical');
        expect(separator).toHaveAttribute('aria-valuenow', '50');
        expect(separator).toHaveAttribute('aria-valuemin', '15');
        expect(separator).toHaveAttribute('aria-valuemax', '85');
    });

    it('moves with the arrow keys, faster with Shift, and stops at the limits', () => {
        render(<Harness />);
        const separator = screen.getByRole('separator');
        fireEvent.keyDown(separator, { key: 'ArrowLeft' });
        expect(separator).toHaveAttribute('aria-valuenow', '48');
        fireEvent.keyDown(separator, { key: 'ArrowRight', shiftKey: true });
        expect(separator).toHaveAttribute('aria-valuenow', '58');
        fireEvent.keyDown(separator, { key: 'Home' });
        expect(separator).toHaveAttribute('aria-valuenow', '15');
        fireEvent.keyDown(separator, { key: 'ArrowLeft', shiftKey: true });
        expect(separator).toHaveAttribute('aria-valuenow', '15');
        fireEvent.keyDown(separator, { key: 'End' });
        expect(separator).toHaveAttribute('aria-valuenow', '85');
    });

    it('uses the vertical arrows when the panes are stacked', () => {
        render(<Harness horizontal />);
        const separator = screen.getByRole('separator');
        expect(separator).toHaveAttribute('aria-orientation', 'horizontal');
        fireEvent.keyDown(separator, { key: 'ArrowLeft' });
        expect(separator).toHaveAttribute('aria-valuenow', '50');
        fireEvent.keyDown(separator, { key: 'ArrowDown' });
        expect(separator).toHaveAttribute('aria-valuenow', '52');
    });
});
