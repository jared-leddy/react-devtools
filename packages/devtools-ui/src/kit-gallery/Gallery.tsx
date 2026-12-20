import { useState } from 'react';
import * as kit from '../kit';

const {
    Badge,
    Button,
    Card,
    Checkbox,
    CodeBlock,
    Dialog,
    Drawer,
    Dropdown,
    DropdownButton,
    FormField,
    IcIcon,
    Icon,
    Input,
    LoadingIndicator,
    Select,
    Switch,
    Tooltip
} = kit;

const variants = [
    'default',
    'primary',
    'accent',
    'danger',
    'warning',
    'info',
    'success'
] as const;
const options = [
    { label: 'Alpha', value: 'a' },
    { label: 'Beta', value: 'b' }
];
const row = {
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    margin: '6px 0'
} as const;
const title = {
    font: '12px monospace',
    margin: '14px 0 2px',
    opacity: 0.6
} as const;

/**
 * Visual twin of scripts/parity/kit-gallery/vue/Gallery.vue. Keep both in
 * step: the parity harness screenshots them at the same size.
 */
export function Gallery({ state }: { state: string }) {
    const [on, setOn] = useState(true);
    const [off, setOff] = useState(false);
    const [text, setText] = useState('hello');
    const [empty, setEmpty] = useState('');
    const [selected, setSelected] = useState('a');

    return (
        <div className="ui-bg-base ui-text" style={{ padding: 16, width: 960 }}>
            {state === 'static' ? (
                <>
                    <div style={title}>Badge / Card / LoadingIndicator</div>
                    <div style={row}>
                        <Badge>badge</Badge>
                        <Card style={{ padding: '8px 12px' }}>card</Card>
                        <LoadingIndicator />
                    </div>
                    <div style={title}>Button normal</div>
                    <div style={row}>
                        {variants.map((v) => (
                            <Button key={v} variant={v}>
                                {v}
                            </Button>
                        ))}
                    </div>
                    <div style={title}>Button flat</div>
                    <div style={row}>
                        {variants.map((v) => (
                            <Button flat key={v} variant={v}>
                                {v}
                            </Button>
                        ))}
                    </div>
                    <div style={title}>Button outlined</div>
                    <div style={row}>
                        {variants.map((v) => (
                            <Button key={v} outlined variant={v}>
                                {v}
                            </Button>
                        ))}
                    </div>
                    <div style={title}>
                        Button mini / full / loading / disabled
                    </div>
                    <div style={row}>
                        <Button size="mini">mini</Button>
                        <Button round="full" variant="primary">
                            full
                        </Button>
                        <Button loading>loading</Button>
                        <Button disabled>disabled</Button>
                    </div>
                    <div style={title}>Checkbox / Switch</div>
                    <div style={row}>
                        <Checkbox onChange={setOn} value={on} />
                        <Checkbox onChange={setOff} value={off} />
                        <Checkbox
                            onChange={setOn}
                            value={on}
                            variant="accent"
                        />
                        <Switch onChange={setOn} value={on}>
                            on
                        </Switch>
                        <Switch onChange={setOff} value={off}>
                            off
                        </Switch>
                        <Switch disabled onChange={setOn} value={on}>
                            disabled
                        </Switch>
                    </div>
                    <div style={title}>Input</div>
                    <div style={row}>
                        <Input
                            onChange={setText}
                            placeholder="normal"
                            value={text}
                        />
                        <Input
                            onChange={setEmpty}
                            placeholder="accent"
                            value={empty}
                            variant="accent"
                        />
                        <Input
                            onChange={setEmpty}
                            placeholder="flat"
                            value={empty}
                            variant="flat"
                        />
                        <Input
                            onChange={setEmpty}
                            placeholder="warning"
                            value={empty}
                            variant="warning"
                        />
                        <Input
                            disabled
                            onChange={setEmpty}
                            placeholder="disabled"
                            value={empty}
                        />
                        <Input
                            leftIcon="i-carbon-search"
                            onChange={setEmpty}
                            placeholder="icons"
                            rightIcon="i-carbon-close"
                            value={empty}
                        />
                    </div>
                    <div style={title}>FormField</div>
                    <div style={row}>
                        <FormField
                            message="normal"
                            onChange={setText}
                            value={text}
                        />
                        <FormField
                            message="danger"
                            onChange={setText}
                            status="danger"
                            value={text}
                        />
                        <FormField
                            message="warning"
                            onChange={setText}
                            status="warning"
                            value={text}
                        />
                        <FormField
                            message="success"
                            onChange={setText}
                            status="success"
                            value={text}
                        />
                    </div>
                    <div style={title}>Icon / IcIcon / CodeBlock</div>
                    <div style={row}>
                        <Icon icon="i-carbon-add" />
                        <Icon icon="i-mdi-chevron-down" />
                        <IcIcon
                            name="baseline-delete"
                            style={{ fontSize: 24 }}
                        />
                        <CodeBlock code={'line one\nline two'} lang="text" />
                    </div>
                    <div style={title}>Select</div>
                    <div style={row}>
                        <Select
                            onChange={setSelected}
                            options={options}
                            value={selected}
                        />
                    </div>
                </>
            ) : null}
            {state === 'dialog' ? (
                <Dialog onChange={() => undefined} open title="Dialog">
                    Dialog body
                </Dialog>
            ) : null}
            {state === 'drawer' ? (
                <Drawer onChange={() => undefined} open>
                    Drawer body
                </Drawer>
            ) : null}
            {state === 'dropdown' ? (
                <div style={{ padding: '20px 0 0 200px' }}>
                    <Dropdown
                        label="Menu"
                        popper={() => (
                            <div
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    minWidth: 140,
                                    padding: 4
                                }}
                            >
                                <DropdownButton>First</DropdownButton>
                                <DropdownButton>Second</DropdownButton>
                            </div>
                        )}
                    />
                </div>
            ) : null}
            {state === 'tooltip' ? (
                <div style={{ padding: '60px 0 0 200px' }}>
                    <Tooltip popper="Tooltip text">
                        <Button>Hover target</Button>
                    </Tooltip>
                </div>
            ) : null}
        </div>
    );
}
