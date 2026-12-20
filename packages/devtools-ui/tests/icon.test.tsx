import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import { IconSvg } from '../src';

describe('IconSvg', () => {
    it('renders build-time SVG data for a known Iconify token', () => {
        const { container } = render(<IconSvg name="i-carbon-add" />);
        const svg = container.querySelector('svg');

        expect(svg).toHaveAttribute('aria-hidden', 'true');
        expect(svg).toHaveAttribute('viewBox', '0 0 32 32');
        expect(svg?.innerHTML).toContain('path');
    });

    it('renders nothing for an unknown token', () => {
        const { container } = render(
            <IconSvg name="i-carbon-does-not-exist" />
        );

        expect(container).toBeEmptyDOMElement();
    });
});
