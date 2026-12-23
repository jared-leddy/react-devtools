import { useEffect, useId, useState } from 'react';
import type { AssetInfo } from '@devtools/core/browser';
import { IconSvg } from '@devtools/ui/kit';

/** Port of AssetFontPreview.vue (the @font-face style tag becomes a FontFace). */
function AssetFontPreview({ asset }: { asset: AssetInfo }) {
    const family = `devtools-assets-${useId().replace(/:/g, '')}`;
    const [ready, setReady] = useState(false);
    useEffect(() => {
        if (!asset.publicPath || typeof FontFace === 'undefined') return;
        const face = new FontFace(family, `url('${asset.publicPath}')`);
        let active = true;
        face.load().then(
            (loaded) => {
                if (!active) return;
                document.fonts.add(loaded);
                setReady(true);
            },
            () => {}
        );
        return () => {
            active = false;
        };
    }, [asset.publicPath, family]);
    return (
        <div
            className="self-stretch overflow-hidden p-2 text-2xl"
            style={ready ? { fontFamily: `'${family}'` } : undefined}
        >
            Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww
            Xx Yy Zz
        </div>
    );
}

export interface AssetPreviewProps {
    asset: AssetInfo;
    className?: string;
    detail?: boolean;
}

/** Port of components/assets/AssetPreview.vue. */
export function AssetPreview({ asset, className, detail }: AssetPreviewProps) {
    return (
        <div
            className={`bg-active flex items-center justify-center overflow-hidden object-cover p-1 ${className ?? ''}`.trim()}
        >
            {asset.type === 'image' ? (
                <img alt={asset.path} src={asset.publicPath} />
            ) : asset.type === 'font' ? (
                <AssetFontPreview asset={asset} key={asset.publicPath} />
            ) : asset.type === 'media' ? (
                <video
                    autoPlay={detail}
                    controls={detail}
                    src={asset.publicPath}
                />
            ) : asset.type === 'style' ? (
                <IconSvg
                    className="text-3xl opacity-20"
                    name="i-carbon-document"
                />
            ) : (
                <IconSvg className="text-3xl opacity-20" name="i-carbon-help" />
            )}
        </div>
    );
}
