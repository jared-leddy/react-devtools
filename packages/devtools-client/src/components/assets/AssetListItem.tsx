import { useState } from 'react';
import type { AssetInfo } from '@devtools/core/browser';
import { IconSvg } from '@devtools/ui/kit';
import { assetIcon, type AssetTreeNode } from '../../utils/assets';
import { cx } from '../../utils/cx';

export interface AssetListItemProps {
    index?: number;
    item: AssetTreeNode;
    onSelect: (asset: AssetInfo) => void;
    selected?: AssetInfo;
}

/** Port of components/assets/AssetListItem.vue (v-model becomes selected/onSelect). */
export function AssetListItem({
    index = 0,
    item,
    onSelect,
    selected
}: AssetListItemProps) {
    const [open, setOpen] = useState(true);
    const isCollection = item.children.length > 0;
    const icon = isCollection
        ? 'i-carbon-folder'
        : item.asset
          ? assetIcon(item.asset)
          : 'i-carbon-document-blank';
    return (
        <div>
            <button
                className={cx(
                    'hover:bg-active border-base flex w-full items-center gap-2 border-b px-4 py-1',
                    !isCollection &&
                        selected?.id === item.asset?.id &&
                        'bg-active'
                )}
                onClick={() => {
                    if (isCollection) setOpen(!open);
                    else if (item.asset) onSelect(item.asset);
                }}
                style={{ paddingLeft: `calc(1rem + ${index * 1.5}em)` }}
                type="button"
            >
                <IconSvg name={icon} />
                <span
                    className={cx(
                        'flex-auto text-start font-mono text-[0.875rem]',
                        isCollection && 'flex items-center'
                    )}
                >
                    {item.name}
                </span>
                {isCollection ? (
                    <IconSvg
                        className={cx(
                            'transition',
                            open ? 'rotate-90' : 'rotate-0'
                        )}
                        name="i-carbon-chevron-right"
                    />
                ) : null}
            </button>
            {open
                ? item.children.map((child) => (
                      <AssetListItem
                          index={index + 1}
                          item={child}
                          key={`${child.name}:${child.asset?.id ?? ''}`}
                          onSelect={onSelect}
                          selected={selected}
                      />
                  ))
                : null}
        </div>
    );
}
