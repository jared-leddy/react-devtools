import { useMemo, useState } from 'react';
import type { AssetInfo } from '@devtools/core/browser';
import { Checkbox, Drawer, Icon, Select, Tooltip } from '@devtools/ui/kit';
import { AssetDetails } from '../components/assets/AssetDetails';
import { AssetGridItem } from '../components/assets/AssetGridItem';
import { AssetListItem } from '../components/assets/AssetListItem';
import { IconTitle } from '../components/common/IconTitle';
import { Navbar } from '../components/common/Navbar';
import { SectionBlock } from '../components/common/SectionBlock';
import { useDevToolsState } from '../composables';
import {
    assetExtension,
    buildAssetTree,
    groupByFolder,
    matchesSearch
} from '../utils/assets';

const DETAILS_MAX_ITEMS = 50;
const none: AssetInfo[] = [];

/**
 * Port of client/src/pages/assets.vue. Assets come from the session instead
 * of the Vite RPC, and search is a subsequence match instead of Fuse.js.
 */
export function AssetsPage() {
    const { state } = useDevToolsState();
    const assets = state?.assets ?? none;
    const [search, setSearch] = useState('');
    const [view, setView] = useState<'grid' | 'list'>('grid');
    const [selected, setSelected] = useState<AssetInfo>();
    const [excluded, setExcluded] = useState<string[]>([]);
    const [container, setContainer] = useState<HTMLDivElement | null>(null);
    const [navbar, setNavbar] = useState<HTMLElement | null>(null);

    const extensions = useMemo(() => {
        const result: { label: string; value: string }[] = [];
        for (const asset of assets) {
            const ext = assetExtension(asset);
            if (ext && !result.some((item) => item.value === ext))
                result.push({ label: ext, value: ext });
        }
        return result;
    }, [assets]);
    const enabled = extensions
        .map((item) => item.value)
        .filter((value) => !excluded.includes(value));

    const filtered = useMemo(
        () =>
            assets.filter((asset) => {
                if (search && !matchesSearch(asset.path, search)) return false;
                const ext = assetExtension(asset);
                return !ext || !excluded.includes(ext);
            }),
        [assets, excluded, search]
    );
    const byFolders = useMemo(() => groupByFolder(filtered), [filtered]);
    const byTree = useMemo(() => buildAssetTree(filtered), [filtered]);

    return (
        <div
            className="drawer-container relative block h-full overflow-hidden"
            ref={setContainer}
        >
            <div className="h-full w-full overflow-auto">
                <div ref={setNavbar}>
                    <Navbar
                        actions={
                            <div className="flex flex-none items-center gap-2 text-lg">
                                <Select
                                    button={
                                        <Tooltip
                                            placement="bottom-end"
                                            popper="Filter"
                                        >
                                            <IconTitle
                                                className="relative cursor-pointer p-2 text-lg"
                                                icon="i-carbon-filter"
                                            >
                                                <span className="absolute right-[2px] bottom-0 flex h-4 w-4 items-center justify-center rounded-full bg-primary-800 text-[8px] text-white">
                                                    {enabled.length}
                                                </span>
                                            </IconTitle>
                                        </Tooltip>
                                    }
                                    item={({ active, item }) => (
                                        <div className="flex w-full items-center gap-2 rounded-[0.25rem] px-2 py-2">
                                            <Checkbox
                                                onChange={() => {}}
                                                value={active}
                                            />
                                            <span className="text-xs opacity-75">
                                                {item.label}
                                            </span>
                                        </div>
                                    )}
                                    multiple
                                    onChange={(values) =>
                                        setExcluded(
                                            extensions
                                                .map((item) => item.value)
                                                .filter(
                                                    (value) =>
                                                        !values.includes(value)
                                                )
                                        )
                                    }
                                    options={extensions}
                                    value={enabled}
                                />
                                <Tooltip
                                    placement="bottom-end"
                                    popper="Toggle View"
                                >
                                    <Icon
                                        action
                                        className="cursor-pointer text-lg"
                                        icon={
                                            view === 'grid'
                                                ? 'i-carbon-list'
                                                : 'i-carbon-grid'
                                        }
                                        onClick={() =>
                                            setView(
                                                view === 'list'
                                                    ? 'grid'
                                                    : 'list'
                                            )
                                        }
                                        title="Toggle view"
                                    />
                                </Tooltip>
                            </div>
                        }
                        noPadding
                        onSearchChange={setSearch}
                        search={search}
                    >
                        <div className="opacity-50">
                            {search ? (
                                <span>{filtered.length} matched · </span>
                            ) : null}
                            <span>{assets.length} assets in total</span>
                        </div>
                    </Navbar>
                </div>

                {view === 'grid' ? (
                    byFolders.length > 1 ? (
                        byFolders.map(([folder, items]) => (
                            <SectionBlock
                                description={`${items.length} items`}
                                key={folder}
                                open={items.length <= DETAILS_MAX_ITEMS}
                                padding={false}
                                text={folder}
                            >
                                <div className="-mt-4 grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] px-2">
                                    {items.map((asset) => (
                                        <AssetGridItem
                                            asset={asset}
                                            folder={folder}
                                            key={asset.id}
                                            onClick={() => setSelected(asset)}
                                        />
                                    ))}
                                </div>
                            </SectionBlock>
                        ))
                    ) : (
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] p-2">
                            {filtered.map((asset) => (
                                <AssetGridItem
                                    asset={asset}
                                    key={asset.id}
                                    onClick={() => setSelected(asset)}
                                />
                            ))}
                        </div>
                    )
                ) : (
                    <div>
                        {byTree.map((item) => (
                            <AssetListItem
                                item={item}
                                key={`${item.name}:${item.asset?.id ?? ''}`}
                                onSelect={setSelected}
                                selected={selected}
                            />
                        ))}
                    </div>
                )}
            </div>
            <Drawer
                contentClass="w-120 text-[0.875rem]"
                mountTo={container ?? undefined}
                onChange={(open) => {
                    if (!open) setSelected(undefined);
                }}
                open={!!selected && !!container}
                permanent
                position="absolute"
                top={navbar}
            >
                {selected ? <AssetDetails asset={selected} /> : null}
            </Drawer>
        </div>
    );
}
