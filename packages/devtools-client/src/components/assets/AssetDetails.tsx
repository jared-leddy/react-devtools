import type { AssetInfo } from '@devtools/core/browser';
import { Button, Icon, Tooltip } from '@devtools/ui/kit';
import { useCopy } from '../../composables';
import {
    aspectRatio,
    assetExtension,
    formatFileSize,
    timeAgo
} from '../../utils/assets';
import { AssetPreview } from './AssetPreview';
import { FilepathItem } from './FilepathItem';

function Divider({ text }: { text: string }) {
    return (
        <div className="-mb-2 flex items-center gap-2 opacity-50">
            <div className="x-divider" />
            <div className="flex-none">{text}</div>
            <div className="x-divider" />
        </div>
    );
}

function Row({
    children,
    label,
    top
}: {
    children: React.ReactNode;
    label: string;
    top?: boolean;
}) {
    return (
        <tr>
            <td
                className={`w-30 pr-5 text-right whitespace-nowrap opacity-50 ${top ? 'align-top' : ''}`.trim()}
            >
                {label}
            </td>
            <td>{children}</td>
        </tr>
    );
}

/**
 * Port of components/assets/AssetDetails.vue. File size, mtime and image
 * size come from the dev server feed and are shown when it reported them. The
 * session carries no text content, and the importer is the first one the
 * module graph reports (`asset.importer`).
 */
export function AssetDetails({ asset }: { asset: AssetInfo }) {
    const { copy } = useCopy();
    const supportsPreview = ['font', 'image', 'media'].includes(asset.type);
    const publicPath = asset.publicPath ?? '';
    const snippet = publicPath
        ? asset.type === 'image'
            ? `<img\n  src="${publicPath}"\n/>`
            : `<a download href="${publicPath}">\n  Download ${asset.path.split('/').pop()}\n</a>`
        : '';
    return (
        <div className="flex min-h-full w-full flex-col gap-4 overflow-hidden p-4">
            {supportsPreview ? (
                <>
                    <Divider text="Preview" />
                    <div className="flex items-center justify-center">
                        <AssetPreview
                            asset={asset}
                            className="border-base max-h-80 min-h-20 w-auto min-w-20 rounded-[0.25rem] border"
                            detail
                        />
                    </div>
                </>
            ) : null}
            <Divider text="Details" />
            <table className="w-full max-w-full table-fixed">
                <tbody>
                    <Row label="Filepath">
                        <div className="flex w-full items-center gap-1">
                            <FilepathItem filepath={asset.path} />
                        </div>
                    </Row>
                    {publicPath ? (
                        <Row label="Public Path">
                            <div className="flex w-full items-center gap-1 overflow-hidden">
                                <div className="flex-auto truncate overflow-hidden font-mono whitespace-pre">
                                    {publicPath}
                                </div>
                                <Tooltip popper="Copy public path">
                                    <Icon
                                        action
                                        className="mt-[-2px] mr-1 flex-none"
                                        icon="i-carbon-copy"
                                        onClick={() =>
                                            copy(publicPath, {
                                                type: 'assets-public-path'
                                            })
                                        }
                                        title="Copy public path"
                                    />
                                </Tooltip>
                                <a
                                    href={publicPath}
                                    rel="noreferrer"
                                    target="_blank"
                                >
                                    <Tooltip popper="Open in Browser">
                                        <Icon
                                            action
                                            className="flex-none"
                                            icon="i-carbon-launch"
                                            title="Open in Browser"
                                        />
                                    </Tooltip>
                                </a>
                            </div>
                        </Row>
                    ) : null}
                    <Row label="Type">
                        <span className="capitalize">{asset.type}</span>
                    </Row>
                    {assetExtension(asset) ? (
                        <Row label="Extension">{assetExtension(asset)}</Row>
                    ) : null}
                    {asset.image?.width && asset.image.height ? (
                        <>
                            <Row label="Image Size">
                                {asset.image.width} x {asset.image.height}
                            </Row>
                            {aspectRatio(
                                asset.image.width,
                                asset.image.height
                            ) ? (
                                <Row label="Aspect Ratio">
                                    {aspectRatio(
                                        asset.image.width,
                                        asset.image.height
                                    )}
                                </Row>
                            ) : null}
                        </>
                    ) : null}
                    {asset.size !== undefined ? (
                        <Row label="File size">
                            {formatFileSize(asset.size)}
                        </Row>
                    ) : null}
                    {asset.mtime !== undefined ? (
                        <Row label="Last modified">
                            {new Date(asset.mtime).toLocaleString()}{' '}
                            <span className="opacity-70">
                                ({timeAgo(asset.mtime)})
                            </span>
                        </Row>
                    ) : null}
                    <Row label="Importers" top>
                        {asset.importer ? (
                            <div className="flex w-full items-center gap-1">
                                <FilepathItem filepath={asset.importer} />
                            </div>
                        ) : (
                            'None'
                        )}
                    </Row>
                </tbody>
            </table>
            {publicPath ? (
                <>
                    <Divider text="Actions" />
                    <div className="flex flex-wrap gap-2">
                        <Button
                            href={publicPath}
                            icon={<Icon icon="i-carbon-download" />}
                        >
                            Download
                        </Button>
                    </div>
                </>
            ) : null}
            <div className="flex-auto" />
            {snippet ? (
                <div className="border-base -mx-4 -mb-4 border-t p-2">
                    <pre className="overflow-auto p-2 font-mono text-xs">
                        {snippet}
                    </pre>
                </div>
            ) : null}
        </div>
    );
}
