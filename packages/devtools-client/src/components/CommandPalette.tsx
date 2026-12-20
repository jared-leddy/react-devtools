import { useEffect, useMemo, useRef, useState } from 'react';
import { IconSvg, Input, Overlay } from '@devtools/ui/kit';
import { useCommands, type CommandItem } from '../composables';
import { cx } from '../utils/cx';
import { TabIcon } from './common/TabIcon';

/** True when every character of `query` appears in `text` in order (a small stand-in for Fuse.js). */
function fuzzyScore(query: string, text: string): number {
    const haystack = text.toLowerCase();
    const needle = query.toLowerCase();
    const direct = haystack.indexOf(needle);
    if (direct !== -1) return direct;
    let position = 0;
    let gaps = 0;
    for (const character of needle) {
        const found = haystack.indexOf(character, position);
        if (found === -1) return Number.POSITIVE_INFINITY;
        gaps += found - position;
        position = found + 1;
    }
    return 100 + gaps;
}

export function filterCommands(
    items: CommandItem[],
    search: string
): CommandItem[] {
    if (!search) return items;
    return items
        .map((item) => ({
            item,
            score: Math.min(
                fuzzyScore(search, item.title),
                fuzzyScore(search, item.id)
            )
        }))
        .filter(({ score }) => Number.isFinite(score))
        .sort((a, b) => a.score - b.score)
        .map(({ item }) => item);
}

/** Port of CommandPalette.vue. */
export function CommandPalette() {
    const [show, setShow] = useState(false);
    const [search, setSearch] = useState('');
    const [overrideItems, setOverrideItems] = useState<CommandItem[]>();
    const [selectedIndex, setSelectedIndex] = useState(0);
    const rootItems = useCommands();
    const items = overrideItems ?? rootItems;
    const filtered = useMemo(
        () => filterCommands(items, search),
        [items, search]
    );
    const list = useRef<HTMLDivElement>(null);

    useEffect(() => setSelectedIndex(0), [search]);
    useEffect(() => {
        const id = filtered[selectedIndex]?.id;
        if (!id) return;
        list.current
            ?.querySelector<HTMLElement>(
                `[data-command-id="${CSS.escape(id)}"]`
            )
            ?.scrollIntoView?.({ block: 'center' });
    }, [filtered, selectedIndex]);

    async function enterItem(item: CommandItem) {
        const result = await item.action();
        if (!result) {
            setOverrideItems(undefined);
            setSearch('');
            setShow(false);
        } else {
            setOverrideItems(result);
            setSearch('');
        }
    }

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.altKey || event.metaKey) && event.key === 'k') {
                event.preventDefault();
                setOverrideItems(undefined);
                setSearch('');
                setShow((value) => !value);
                return;
            }
            if (!show) return;
            switch (event.key) {
                case 'ArrowDown':
                case 'ArrowUp': {
                    event.preventDefault();
                    const delta = event.key === 'ArrowDown' ? 1 : -1;
                    setSelectedIndex(
                        (index) =>
                            (index + delta + filtered.length) %
                            Math.max(filtered.length, 1)
                    );
                    break;
                }
                case 'Enter': {
                    const item = filtered[selectedIndex];
                    if (item) {
                        event.preventDefault();
                        void enterItem(item);
                    }
                    break;
                }
                case 'Escape':
                    event.preventDefault();
                    if (overrideItems) {
                        setOverrideItems(undefined);
                        setSearch('');
                    } else setShow(false);
                    break;
                default:
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    });

    if (!show) return null;
    return (
        <Overlay className="ui-z-max-override backdrop-blur-2xl!" dim>
            <div className="border-base m-x-4 mx-4 flex h-[60%] max-h-120 min-h-60 w-xl flex-col overflow-hidden rounded-md border text-[0.9375rem]">
                <header className="border-base flex-none border-b">
                    <Input
                        autoFocus
                        className="h-12 border-none!"
                        onChange={setSearch}
                        placeholder="Type to search..."
                        value={search}
                    />
                </header>
                <div
                    className="flex flex-auto flex-col overflow-auto p-2"
                    ref={list}
                >
                    {filtered.map((item, index) => (
                        <button
                            data-command-id={item.id}
                            id={item.id}
                            key={item.id}
                            onClick={() => void enterItem(item)}
                            onMouseOver={() => setSelectedIndex(index)}
                            type="button"
                        >
                            <div
                                className={cx(
                                    'flex items-center justify-between gap-2 rounded px-3 py-2',
                                    selectedIndex === index
                                        ? 'bg-active opacity-100 saturate-100'
                                        : 'opacity-80'
                                )}
                            >
                                <TabIcon
                                    className="flex-none text-xl"
                                    icon={item.icon}
                                    title={item.title}
                                />
                                <span className="flex flex-auto items-center gap-2 overflow-hidden">
                                    <span className="whitespace-nowrap">
                                        {item.title}
                                    </span>
                                    <span className="truncate overflow-hidden text-sm whitespace-nowrap opacity-50">
                                        {item.description}
                                    </span>
                                </span>
                                {selectedIndex === index ? (
                                    <IconSvg
                                        className="-scale-x-100 flex-none"
                                        name="i-carbon-text-new-line"
                                    />
                                ) : null}
                            </div>
                        </button>
                    ))}
                    {!filtered.length ? (
                        <div className="flex h-full items-center justify-center gap-2 text-xl">
                            <IconSvg
                                className="opacity-50"
                                name="i-carbon-search"
                            />
                            <div>
                                <span className="opacity-50">
                                    No results for
                                </span>
                                <strong>&quot;{search}&quot;</strong>
                            </div>
                        </div>
                    ) : null}
                </div>
                <footer className="border-base pointer-events-none flex flex-none items-center justify-between gap-4 border-t px-4 py-2">
                    <div className="flex items-center gap-2 text-xs">
                        <button className="px-1" type="button">
                            <IconSvg name="i-carbon-arrow-down" />
                        </button>
                        <button className="px-1" type="button">
                            <IconSvg name="i-carbon-arrow-up" />
                        </button>
                        <span className="opacity-75">to navigate</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                        <button className="px-1" type="button">
                            Esc
                        </button>
                        <span className="opacity-75">
                            to {overrideItems ? 'go back' : 'close'}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                        <button className="px-1" type="button">
                            <IconSvg
                                className="-scale-x-100"
                                name="i-carbon-text-new-line"
                            />
                        </button>
                        <span className="opacity-75">to select</span>
                    </div>
                </footer>
            </div>
        </Overlay>
    );
}
