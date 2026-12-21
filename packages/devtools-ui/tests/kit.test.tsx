import '@testing-library/jest-dom';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor
} from '@testing-library/react';
import { useState } from 'react';
import * as kit from '../src/kit';
import { cx } from '../src/kit/cx';

const {
    Badge,
    Button,
    Card,
    Checkbox,
    CodeBlock,
    Confirm,
    DarkToggle,
    Dialog,
    Drawer,
    Dropdown,
    DropdownButton,
    FormField,
    IcIcon,
    Icon,
    Input,
    LoadingIndicator,
    Notification,
    Overlay,
    Select,
    Switch,
    Tooltip,
    showNotification,
    useDevToolsColorMode
} = kit;

describe('kit primitives', () => {
    it('Badge, Card and LoadingIndicator render their content', () => {
        const { container } = render(
            <Card>
                <Badge>new</Badge>
                <LoadingIndicator />
            </Card>
        );

        expect(screen.getByText('new')).toHaveClass('rounded');
        expect(container.querySelector('svg.animate-spin')).toBeInTheDocument();
    });

    it('cx joins truthy values only', () => {
        expect(cx('a', false, null, undefined, 'b')).toBe('a b');
        expect(cx(false)).toBeUndefined();
    });

    it('Icon renders a known token, as span when inline, and tolerates none', () => {
        const { container, rerender } = render(
            <Icon action icon="i-carbon-add" />
        );
        expect(container.querySelector('div svg')).toBeInTheDocument();
        expect(container.firstChild).toHaveClass('cursor-pointer');

        rerender(<Icon icon="i-carbon-add" inline />);
        expect(container.querySelector('span')).toBeInTheDocument();

        rerender(<Icon />);
        expect(container.querySelector('svg')).not.toBeInTheDocument();
    });

    it('IcIcon resolves Material names from build-time data', () => {
        const { container } = render(<IcIcon name="baseline-delete" />);
        expect(container.querySelector('svg path')).toBeInTheDocument();
        const { container: empty } = render(<IcIcon name="missing" />);
        expect(empty.querySelector('svg path')).not.toBeInTheDocument();
    });

    it('Overlay applies dim, blur and position', () => {
        const { container } = render(
            <Overlay blur dim position="absolute">
                x
            </Overlay>
        );
        expect(container.firstChild).toHaveClass(
            'bg-white/50',
            'backdrop-blur-xs',
            'absolute'
        );
    });
});

describe('Button', () => {
    it('fires onClick, supports variants, sizes and links', () => {
        const onClick = jest.fn();
        const { rerender } = render(
            <Button onClick={onClick} variant="primary">
                Go
            </Button>
        );
        fireEvent.click(screen.getByRole('button', { name: 'Go' }));
        expect(onClick).toHaveBeenCalledTimes(1);

        rerender(
            <Button flat size="mini" variant="danger">
                Go
            </Button>
        );
        expect(screen.getByRole('button')).toHaveClass('h-5.5');

        rerender(
            <Button outlined round="full" variant="info">
                Go
            </Button>
        );
        expect(screen.getByRole('button')).toHaveClass('rounded-full');

        rerender(<Button href="/x">Link</Button>);
        expect(screen.getByRole('button')).toHaveAttribute('href', '/x');
        expect(screen.getByRole('button').tagName).toBe('A');
    });

    it('blocks clicks while disabled or loading and shows icons', () => {
        const onClick = jest.fn();
        const { container, rerender } = render(
            <Button disabled icon={<i data-testid="icon" />} onClick={onClick}>
                Off
            </Button>
        );
        fireEvent.click(screen.getByRole('button'));
        expect(onClick).not.toHaveBeenCalled();
        expect(screen.getByRole('button')).toHaveAttribute(
            'aria-disabled',
            'true'
        );
        expect(screen.getByTestId('icon')).toBeInTheDocument();

        rerender(
            <Button iconRight={<i data-testid="right" />} loading>
                Busy
            </Button>
        );
        expect(container.querySelector('svg.animate-spin')).toBeInTheDocument();
        expect(screen.getByTestId('right')).toBeInTheDocument();
    });
});

describe('form controls', () => {
    it('Checkbox and Switch toggle through onChange', () => {
        const onCheck = jest.fn();
        const onSwitch = jest.fn();
        const { container } = render(
            <>
                <Checkbox onChange={onCheck} value={false} variant="accent" />
                <Switch onChange={onSwitch} value={false}>
                    Label
                </Switch>
            </>
        );
        fireEvent.click(container.firstElementChild as Element);
        expect(onCheck).toHaveBeenCalledWith(true);
        fireEvent.click(screen.getByRole('checkbox'));
        expect(onSwitch).toHaveBeenCalledWith(true);
    });

    it('Checkbox and Switch reflect checked and disabled states', () => {
        const onSwitch = jest.fn();
        const { container } = render(
            <>
                <Checkbox onChange={jest.fn()} value />
                <Switch disabled onChange={onSwitch} value>
                    Off
                </Switch>
            </>
        );
        expect(container.firstElementChild).toHaveClass('bg-primary-500');
        fireEvent.click(screen.getByRole('checkbox'));
        expect(onSwitch).not.toHaveBeenCalled();
    });

    it('Input reports changes and focus, shows icons and loading', () => {
        const onChange = jest.fn();
        const onFocus = jest.fn();
        const { container, rerender } = render(
            <Input
                leftIcon="i-carbon-search"
                onChange={onChange}
                onFocusedChange={onFocus}
                placeholder="find"
                rightIcon="i-carbon-close"
                value=""
            />
        );
        const input = screen.getByPlaceholderText('find');
        fireEvent.change(input, { target: { value: 'abc' } });
        expect(onChange).toHaveBeenCalledWith('abc');
        fireEvent.click(input.parentElement as Element);
        expect(onFocus).toHaveBeenCalledWith(true);
        fireEvent.blur(input);
        expect(onFocus).toHaveBeenLastCalledWith(false);
        expect(container.querySelectorAll('svg')).toHaveLength(2);

        rerender(
            <Input
                autoFocus
                loading
                onChange={onChange}
                value=""
                variant="flat"
            />
        );
        expect(container.querySelector('svg.animate-spin')).toBeInTheDocument();
        expect(container.firstChild).toHaveClass('cursor-not-allowed');
    });

    it('Input shows its focus state for keyboard focus and takes an accessible name', () => {
        const { container } = render(
            <Input aria-label="Route" onChange={jest.fn()} value="" />
        );
        const input = screen.getByLabelText('Route');
        expect(container.firstChild).not.toHaveClass('focused');
        fireEvent.focus(input);
        expect(container.firstChild).toHaveClass('focused');
        expect(container.firstChild).toHaveClass('border-primary-700');
        fireEvent.blur(input);
        expect(container.firstChild).not.toHaveClass('focused');
    });

    it('Button passes an accessible name to icon-only buttons', () => {
        render(<kit.Button aria-label="More actions" icon={<i />} />);
        expect(
            screen.getByRole('button', { name: 'More actions' })
        ).toBeInTheDocument();
    });

    it('Input forwards Tab key presses', () => {
        const onKeyTab = jest.fn();
        render(
            <Input
                onChange={jest.fn()}
                onKeyTab={onKeyTab}
                placeholder="x"
                value=""
                variant="warning"
            />
        );
        fireEvent.keyDown(screen.getByPlaceholderText('x'), { key: 'Tab' });
        fireEvent.keyDown(screen.getByPlaceholderText('x'), { key: 'a' });
        expect(onKeyTab).toHaveBeenCalledTimes(1);
    });

    it('FormField shows the message with a status icon', () => {
        const { container, rerender } = render(
            <FormField
                message="Bad"
                onChange={jest.fn()}
                status="danger"
                value=""
            />
        );
        expect(screen.getByText('Bad')).toHaveClass('text-danger-500');
        expect(container.querySelectorAll('span svg')).toHaveLength(1);

        rerender(
            <FormField
                message="Fine"
                onChange={jest.fn()}
                showMessage={false}
                status="normal"
                value=""
            />
        );
        expect(screen.queryByText('Fine')).not.toBeInTheDocument();
    });
});

describe('popovers', () => {
    it('Dropdown opens on click, hides from its content and renders buttons', async () => {
        const onClick = jest.fn();
        render(
            <Dropdown
                label="Menu"
                popper={() => (
                    <DropdownButton onClick={onClick}>Item</DropdownButton>
                )}
            />
        );
        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
        const item = await screen.findByRole('button', { name: 'Item' });
        fireEvent.click(item);
        expect(onClick).toHaveBeenCalled();
        await waitFor(() =>
            expect(
                screen.queryByRole('button', { name: 'Item' })
            ).not.toBeInTheDocument()
        );
    });

    it('Dropdown shows the empty state and respects disabled', async () => {
        const { rerender } = render(<Dropdown label="Menu" />);
        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
        expect(await screen.findByText('Empty...')).toBeInTheDocument();

        rerender(<Dropdown disabled label="Menu" />);
        await waitFor(() =>
            expect(screen.queryByText('Empty...')).not.toBeInTheDocument()
        );
    });

    it('Dropdown keepOpen leaves the popper mounted', async () => {
        render(
            <Dropdown
                label="Menu"
                popper={() => <DropdownButton keepOpen>Stay</DropdownButton>}
            />
        );
        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Stay' }));
        expect(
            screen.getByRole('button', { name: 'Stay' })
        ).toBeInTheDocument();
    });

    it('Tooltip shows its popper content on hover', async () => {
        render(
            <Tooltip popper={<span>Tip text</span>}>
                <button type="button">target</button>
            </Tooltip>
        );
        const target = screen.getByText('target');
        fireEvent.mouseEnter(target);
        fireEvent.mouseMove(target);
        expect(await screen.findByText('Tip text')).toBeInTheDocument();
    });

    function SelectHarness({ multiple }: { multiple?: boolean }) {
        const [single, setSingle] = useState('a');
        const [many, setMany] = useState<string[]>([]);
        const options = [
            { label: 'Alpha', value: 'a' },
            { label: 'Beta', value: 'b' }
        ];
        return multiple ? (
            <Select
                multiple
                onChange={setMany}
                options={options}
                placeholder="Pick"
                value={many}
            />
        ) : (
            <Select onChange={setSingle} options={options} value={single} />
        );
    }

    it('Select picks single and multiple values', async () => {
        const { unmount } = render(<SelectHarness />);
        expect(
            screen.getByRole('button', { name: /Alpha/ })
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Alpha/ }));
        fireEvent.click(await screen.findByRole('button', { name: 'Beta' }));
        await waitFor(() =>
            expect(
                screen.getByRole('button', { name: /Beta/ })
            ).toBeInTheDocument()
        );
        unmount();

        render(<SelectHarness multiple />);
        fireEvent.click(screen.getByRole('button', { name: /Pick/ }));
        fireEvent.click(await screen.findByRole('button', { name: 'Alpha' }));
        fireEvent.click(screen.getByRole('button', { name: 'Beta' }));
        fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));
        expect(screen.getByRole('button', { name: 'Beta' })).toHaveClass(
            'active'
        );
    });

    it('Select supports custom item rendering', async () => {
        const onChange = jest.fn();
        render(
            <Select
                item={({ active, item }) => (
                    <span>
                        {item.label}
                        {active ? ' *' : ''}
                    </span>
                )}
                onChange={onChange}
                options={[{ label: 'One', value: 1 }]}
                value={1}
            />
        );
        fireEvent.click(screen.getByRole('button'));
        fireEvent.click(await screen.findByText('One *'));
        expect(onChange).toHaveBeenCalledWith(1);
    });
});

describe('overlays', () => {
    it('Dialog opens, closes by button and Escape, and renders a footer', async () => {
        const onChange = jest.fn();
        const { rerender } = render(
            <Dialog dim onChange={onChange} open title="Hello">
                <p>Body</p>
            </Dialog>
        );
        expect(await screen.findByText('Body')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'close' }));
        expect(onChange).toHaveBeenCalledWith(false);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onChange).toHaveBeenCalledTimes(2);

        rerender(
            <Dialog
                closable={false}
                footer={<span>Custom</span>}
                onChange={onChange}
                open
            >
                <p>Body</p>
            </Dialog>
        );
        expect(screen.getByText('Custom')).toBeInTheDocument();
        rerender(<Dialog onChange={onChange} open={false} />);
        await waitFor(() =>
            expect(screen.queryByText('Custom')).not.toBeInTheDocument()
        );
    });

    it('Dialog ignores close when autoClose is off', () => {
        const onChange = jest.fn();
        render(
            <Dialog autoClose={false} onChange={onChange} open>
                x
            </Dialog>
        );
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onChange).not.toHaveBeenCalled();
    });

    it('Confirm calls confirm, cancel and close handlers', async () => {
        const onConfirm = jest.fn();
        const onCancel = jest.fn();
        const onClose = jest.fn();
        const onChange = jest.fn();
        const { rerender } = render(
            <Confirm
                content="Sure?"
                onCancel={onCancel}
                onChange={onChange}
                onClose={onClose}
                onConfirm={onConfirm}
                open
            />
        );
        expect(await screen.findByText('Sure?')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
        expect(onConfirm).toHaveBeenCalled();
        expect(onChange).toHaveBeenCalledWith(false);
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onCancel).toHaveBeenCalled();

        rerender(
            <Confirm
                autoClose={false}
                content="Sure?"
                onChange={onChange}
                onClose={onClose}
                open={false}
            />
        );
        expect(onClose).toHaveBeenCalled();
    });

    it('Drawer renders content, closes on outside click and Escape', async () => {
        const onChange = jest.fn();
        render(
            <Drawer closable onChange={onChange} open placement="left">
                <p>Panel</p>
            </Drawer>
        );
        expect(await screen.findByText('Panel')).toBeInTheDocument();
        fireEvent.click(screen.getByText('Panel'));
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onChange).toHaveBeenCalledWith(false);
    });

    it('Drawer supports other placements, permanent mode and a top offset', async () => {
        const top = document.createElement('div');
        document.body.appendChild(top);
        const { rerender } = render(
            <Drawer
                closable={false}
                contentBlur
                onChange={jest.fn()}
                open
                permanent
                placement="bottom"
                top={top}
            >
                <p>Bottom</p>
            </Drawer>
        );
        expect(await screen.findByText('Bottom')).toBeInTheDocument();
        rerender(
            <Drawer onChange={jest.fn()} open placement="top">
                <p>Top</p>
            </Drawer>
        );
        rerender(
            <Drawer onChange={jest.fn()} open placement="right">
                <p>Right</p>
            </Drawer>
        );
        expect(screen.getByText('Right')).toBeInTheDocument();
    });
});

function advance(ms: number) {
    for (let elapsed = 0; elapsed < ms; elapsed += 25) {
        act(() => {
            jest.advanceTimersByTime(25);
        });
    }
}

describe('notifications', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('Notification shows its message and calls onClose after the duration', () => {
        const onClose = jest.fn();
        render(
            <Notification
                duration={100}
                message="Saved"
                onClose={onClose}
                placement="bottom-right"
                type="success"
            />
        );
        advance(50);
        expect(screen.getByText('Saved')).toBeInTheDocument();
        advance(1000);
        expect(onClose).toHaveBeenCalled();
    });

    it('covers every notification type and placement', () => {
        for (const type of ['error', 'info', 'success', 'warning'] as const) {
            const { unmount } = render(
                <Notification message={type} placement="top-left" type={type} />
            );
            unmount();
        }
        render(<Notification message="center" />);
    });

    it('showNotification mounts into the document and cleans up', () => {
        const onClose = jest.fn();
        act(() => {
            showNotification({ duration: 50, message: 'Hi', onClose });
        });
        advance(25);
        expect(screen.getByText('Hi')).toBeInTheDocument();
        advance(1000);
        expect(onClose).toHaveBeenCalled();
        expect(screen.queryByText('Hi')).not.toBeInTheDocument();
    });
});

describe('theme and code', () => {
    function ColorModeProbe() {
        const { colorMode, isDark, setColorMode } = useDevToolsColorMode();
        return (
            <button onClick={() => setColorMode('dark')} type="button">
                {colorMode}:{String(isDark)}
            </button>
        );
    }

    beforeEach(() => {
        localStorage.clear();
        document.documentElement.classList.remove('dark');
        window.matchMedia = jest.fn().mockImplementation(() => ({
            addEventListener: jest.fn(),
            matches: false,
            removeEventListener: jest.fn()
        }));
    });

    it('useDevToolsColorMode persists and toggles the dark class', () => {
        render(<ColorModeProbe />);
        fireEvent.click(screen.getByRole('button'));
        expect(document.documentElement).toHaveClass('dark');
        expect(localStorage.getItem('__react-devtools-theme__')).toBe('dark');
    });

    it('useDevToolsColorMode restores a stored mode', () => {
        localStorage.setItem('__react-devtools-theme__', 'light');
        render(<ColorModeProbe />);
        expect(screen.getByRole('button')).toHaveTextContent('light:false');
    });

    it('DarkToggle exposes mode and toggles without view transitions', () => {
        const onIsDarkChange = jest.fn();
        render(
            <DarkToggle animation={false} onIsDarkChange={onIsDarkChange}>
                {({ isDark, toggle }) => (
                    <button onClick={toggle} type="button">
                        {isDark ? 'dark' : 'light'}
                    </button>
                )}
            </DarkToggle>
        );
        fireEvent.click(screen.getByRole('button'));
        expect(screen.getByRole('button')).toHaveTextContent('dark');
        expect(onIsDarkChange).toHaveBeenLastCalledWith(true);
    });

    it('DarkToggle animates through the View Transitions API when available', async () => {
        const animate = jest.fn();
        document.documentElement.animate = animate;
        const startViewTransition = jest.fn((update: () => void) => {
            update();
            return { ready: Promise.resolve() };
        });
        Object.assign(document, { startViewTransition });
        render(
            <DarkToggle>
                {({ toggle }) => (
                    <button onClick={toggle} type="button">
                        switch
                    </button>
                )}
            </DarkToggle>
        );
        fireEvent.click(screen.getByRole('button'), {
            clientX: 10,
            clientY: 20
        });
        await waitFor(() => expect(animate).toHaveBeenCalled());
        expect(startViewTransition).toHaveBeenCalled();
        expect(document.documentElement).toHaveClass('dark');
        Reflect.deleteProperty(document, 'startViewTransition');
    });

    it('CodeBlock renders plain lines and highlighted output', async () => {
        const onLoaded = jest.fn();
        const { container, rerender } = render(
            <CodeBlock code={'a\nb'} lang="text" />
        );
        expect(container.querySelectorAll('.line')).toHaveLength(2);

        rerender(
            <CodeBlock
                code="{}"
                lang="json"
                lines={false}
                onLoaded={onLoaded}
                transformRendered={(html) => `${html}<!--t-->`}
            />
        );
        await waitFor(() =>
            expect(container.querySelector('[data-lang="json"]')).toBeTruthy()
        );
        expect(onLoaded).toHaveBeenCalled();
    });
});
