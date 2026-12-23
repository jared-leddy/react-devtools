import { useState } from 'react';
import {
    Button,
    Card,
    Checkbox,
    Confirm,
    DarkToggle,
    IconSvg,
    Select,
    Switch
} from '@devtools/ui/kit';
import { IconTitle } from '../components/common/IconTitle';
import { TabIcon } from '../components/common/TabIcon';
import {
    resetDevtoolsClientState,
    useAllTabs,
    useDevtoolsClientState,
    useHostEnv
} from '../composables';
import { cx } from '../utils/cx';

const scaleOptions: [string, number][] = [
    ['Tiny', 12 / 15],
    ['Small', 14 / 15],
    ['Normal', 1],
    ['Large', 16 / 15],
    ['Huge', 18 / 15]
];
const minimizeInactiveOptions: [string, number][] = [
    ['Always', 0],
    ['1s', 1000],
    ['2s', 2000],
    ['5s', 5000],
    ['10s', 10000],
    ['Never', -1]
];

const pinButton =
    'flex items-center px-1 py-1 text-[0.875rem] opacity-65 disabled:cursor-not-allowed disabled:opacity-30 not-disabled:hover:bg-active not-disabled:hover:opacity-100';

function Divider({ className }: { className: string }) {
    return (
        <div
            className={cx('border-base h-px border-b opacity-75', className)}
        />
    );
}

function CheckboxRow({
    label,
    onChange,
    value
}: {
    label: string;
    onChange: (value: boolean) => void;
    value: boolean;
}) {
    return (
        <div className="flex items-center gap-2 text-[0.875rem]">
            <Checkbox onChange={onChange} value={value} />
            <span className="opacity-75">{label}</span>
        </div>
    );
}

/** Port of client/src/pages/settings.vue. */
export function SettingsPage() {
    const { categorizedTabs: categories } = useAllTabs();
    const hostEnv = useHostEnv();
    const enableFeatureSettings =
        hostEnv === 'iframe' || hostEnv === 'separate-window';
    const [
        {
            expandSidebar,
            interactionCloseOnOutsideClick,
            minimizePanelInteractive,
            reduceMotion,
            scale,
            scrollableSidebar,
            showPanel,
            tabSettings
        },
        update
    ] = useDevtoolsClientState();
    const { hiddenTabCategories, hiddenTabs, pinnedTabs } = tabSettings;
    const [confirmOpen, setConfirmOpen] = useState(false);

    function setTabSettings(patch: Partial<typeof tabSettings>) {
        update({ tabSettings: { ...tabSettings, ...patch } });
    }
    const toggleIn = (list: string[], name: string, on: boolean) =>
        on ? list.filter((item) => item !== name) : [...list, name];
    function togglePinTab(name: string) {
        setTabSettings({
            pinnedTabs: pinnedTabs.includes(name)
                ? pinnedTabs.filter((item) => item !== name)
                : [...pinnedTabs, name]
        });
    }
    function pinMove(name: string, delta: number) {
        const index = pinnedTabs.indexOf(name);
        const next = index + delta;
        if (index === -1 || next < 0 || next >= pinnedTabs.length) return;
        const moved = [...pinnedTabs];
        moved.splice(index, 1);
        moved.splice(next, 0, name);
        setTabSettings({ pinnedTabs: moved });
    }

    return (
        <div className="h-full w-full overflow-auto px-8 py-6">
            <IconTitle
                className="mb-5 text-xl opacity-75"
                icon="i-carbon-settings-adjust"
                text="DevTools Settings"
            />
            <div className="grid max-w-300 gap-x-10 gap-y-3 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
                <div className="flex flex-col gap-2">
                    <h3 className="text-lg">Tabs</h3>
                    {categories.map(([{ hidden, name }, tabs]) =>
                        tabs.length ? (
                            <Card
                                className={cx(
                                    'flex flex-col gap-1 p-3',
                                    hidden && 'opacity-50 grayscale'
                                )}
                                key={name}
                            >
                                <Switch
                                    onChange={(on) =>
                                        setTabSettings({
                                            hiddenTabCategories: toggleIn(
                                                hiddenTabCategories,
                                                name,
                                                on
                                            )
                                        })
                                    }
                                    value={!hiddenTabCategories.includes(name)}
                                >
                                    <div className="flex flex-auto items-center justify-start gap-2">
                                        <span className="capitalize opacity-75">
                                            {name}
                                        </span>
                                    </div>
                                </Switch>
                                <div className="border-base -mx-1 my-1 h-px border-b opacity-75" />
                                {tabs.map((tab) => (
                                    <Switch
                                        key={tab.name}
                                        onChange={(on) =>
                                            setTabSettings({
                                                hiddenTabs: toggleIn(
                                                    hiddenTabs,
                                                    tab.name,
                                                    on
                                                )
                                            })
                                        }
                                        value={!hiddenTabs.includes(tab.name)}
                                    >
                                        <div
                                            className={cx(
                                                'flex flex-auto items-center justify-start gap-2 pr-4 text-[0.875rem]',
                                                tab.hidden && 'opacity-35'
                                            )}
                                        >
                                            <TabIcon
                                                className="text-xl"
                                                fallback={tab.fallbackIcon}
                                                icon={tab.icon}
                                                title={tab.title}
                                            />
                                            <span>{tab.title}</span>
                                            <div className="flex-auto" />
                                            {pinnedTabs.includes(tab.name) ? (
                                                <>
                                                    <button
                                                        className={pinButton}
                                                        disabled={
                                                            pinnedTabs[0] ===
                                                            tab.name
                                                        }
                                                        onClick={(event) => {
                                                            event.stopPropagation();
                                                            pinMove(
                                                                tab.name,
                                                                -1
                                                            );
                                                        }}
                                                        title="Move up"
                                                        type="button"
                                                    >
                                                        <IconSvg name="i-carbon-caret-up" />
                                                    </button>
                                                    <button
                                                        className={pinButton}
                                                        disabled={
                                                            pinnedTabs[
                                                                pinnedTabs.length -
                                                                    1
                                                            ] === tab.name
                                                        }
                                                        onClick={(event) => {
                                                            event.stopPropagation();
                                                            pinMove(
                                                                tab.name,
                                                                1
                                                            );
                                                        }}
                                                        title="Move down"
                                                        type="button"
                                                    >
                                                        <IconSvg name="i-carbon-caret-down" />
                                                    </button>
                                                </>
                                            ) : null}
                                            <button
                                                className="hover:bg-active flex items-center px-1 py-1 text-[0.875rem] opacity-65 hover:opacity-100"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    togglePinTab(tab.name);
                                                }}
                                                title="Pin tab"
                                                type="button"
                                            >
                                                <IconSvg
                                                    className={
                                                        pinnedTabs.includes(
                                                            tab.name
                                                        )
                                                            ? '-rotate-45'
                                                            : 'opacity-45'
                                                    }
                                                    name={
                                                        pinnedTabs.includes(
                                                            tab.name
                                                        )
                                                            ? 'i-carbon-pin-filled'
                                                            : 'i-carbon-pin'
                                                    }
                                                />
                                            </button>
                                        </div>
                                    </Switch>
                                ))}
                            </Card>
                        ) : null
                    )}
                </div>
                <div className="flex flex-col gap-2">
                    <h3 className="text-lg">Appearance</h3>
                    <Card className="flex flex-col gap-2 p-4">
                        <div className="flex gap-2">
                            <DarkToggle animation={!reduceMotion}>
                                {({ isDark, toggle }) => (
                                    <Button
                                        icon={
                                            <IconSvg
                                                className="translate-y-[-1px]"
                                                name={
                                                    isDark
                                                        ? 'i-carbon-moon'
                                                        : 'i-carbon-sun'
                                                }
                                            />
                                        }
                                        onClick={toggle}
                                        outlined
                                        variant="primary"
                                    >
                                        {isDark ? 'Dark' : 'Light'}
                                    </Button>
                                )}
                            </DarkToggle>
                        </div>
                        <Divider className="-mx-2 my-1" />
                        <p>UI Scale</p>
                        <div>
                            <Select
                                buttonProps={{ outlined: true }}
                                onChange={(value) => update({ scale: value })}
                                options={scaleOptions.map(([label, value]) => ({
                                    label,
                                    value
                                }))}
                                value={scale}
                            />
                        </div>
                        <Divider className="-mx-2 my-1" />
                        <CheckboxRow
                            label="Expand Sidebar"
                            onChange={(value) =>
                                update({ expandSidebar: value })
                            }
                            value={expandSidebar}
                        />
                        <CheckboxRow
                            label="Scrollable Sidebar"
                            onChange={(value) =>
                                update({ scrollableSidebar: value })
                            }
                            value={scrollableSidebar}
                        />
                    </Card>

                    {enableFeatureSettings ? (
                        <>
                            <h3 className="mt-2 text-lg">Features</h3>
                            <Card className="flex flex-col gap-2 p-4">
                                <CheckboxRow
                                    label="Close DevTools when clicking outside"
                                    onChange={(value) =>
                                        update({
                                            interactionCloseOnOutsideClick:
                                                value
                                        })
                                    }
                                    value={interactionCloseOnOutsideClick}
                                />
                                <CheckboxRow
                                    label="Always show the floating panel"
                                    onChange={(value) =>
                                        update({ showPanel: value })
                                    }
                                    value={showPanel}
                                />
                                <Divider className="-mx-2 my-1" />
                                <p>Minimize floating panel on inactive</p>
                                <div>
                                    <Select
                                        buttonProps={{ outlined: true }}
                                        onChange={(value) =>
                                            update({
                                                minimizePanelInteractive: value
                                            })
                                        }
                                        options={minimizeInactiveOptions.map(
                                            ([label, value]) => ({
                                                label,
                                                value
                                            })
                                        )}
                                        placeholder={
                                            minimizeInactiveOptions.find(
                                                ([, value]) =>
                                                    value ===
                                                    minimizePanelInteractive
                                            )?.[0] ?? 'Select...'
                                        }
                                        value={minimizePanelInteractive}
                                    />
                                </div>
                            </Card>
                        </>
                    ) : null}

                    <h3 className="mt-2 text-lg">Debug</h3>
                    <div className="flex gap-2">
                        <Button
                            icon={<IconSvg name="i-carbon-breaking-change" />}
                            onClick={() => setConfirmOpen(true)}
                            outlined
                            variant="warning"
                        >
                            Reset Local Settings & State
                        </Button>
                        <Confirm
                            content="Are you sure you to reset all local settings & state? Devtools will reload."
                            height="200px"
                            onChange={setConfirmOpen}
                            onConfirm={() => {
                                resetDevtoolsClientState();
                                window.location.reload();
                            }}
                            open={confirmOpen}
                            title="Clear Local Settings & State"
                            width="40%"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
