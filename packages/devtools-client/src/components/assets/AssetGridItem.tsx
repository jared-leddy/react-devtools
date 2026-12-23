import type { AssetInfo } from '@devtools/core/browser';
import { relativeAssetPath } from '../../utils/assets';
import { AssetPreview } from './AssetPreview';

export interface AssetGridItemProps {
    asset: AssetInfo;
    folder?: string;
    onClick?: () => void;
}

/** Port of components/assets/AssetGridItem.vue. */
export function AssetGridItem({ asset, folder, onClick }: AssetGridItemProps) {
    const full = relativeAssetPath(asset);
    const path =
        folder && full.startsWith(folder) ? full.slice(folder.length) : full;
    return (
        <button
            className="hover:bg-active flex flex-col items-center gap-1 overflow-hidden rounded-[0.25rem] p-2"
            onClick={onClick}
            type="button"
        >
            <AssetPreview
                asset={asset}
                className="border-base h-30 w-30 rounded-[0.25rem] border"
            />
            <div className="w-full truncate overflow-hidden text-center text-xs whitespace-nowrap">
                {path}
            </div>
        </button>
    );
}
