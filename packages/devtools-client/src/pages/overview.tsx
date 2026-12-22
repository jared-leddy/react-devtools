import { useMemo } from 'react';
import { Link } from 'react-router';
import { Button, Icon } from '@devtools/ui/kit';
import { DevToolsLogo, ReactLogo } from '../components/common/DevToolsLogo';
import {
    isInChromePanel,
    isInElectron,
    isMacOS,
    useDevToolsState
} from '../composables';
import { flattenTreeNodes, toTreeNodes } from '../applet/utils/tree';

function Keys({ keys }: { keys: string[] }) {
    return (
        <>
            {keys.map((key, index) => (
                <span className="contents" key={key}>
                    {index > 0 ? <span>+</span> : null}
                    <Button>{key}</Button>
                </span>
            ))}
        </>
    );
}

/** Port of client/src/pages/overview.vue. */
export function OverviewPage() {
    const { state } = useDevToolsState();
    const mac = isMacOS();
    const inChromePanel = isInChromePanel();
    const reactVersion = state?.renderers[0]?.version;
    const pageCount = state?.routes.length ?? 0;
    const components = state?.components;
    const truncation = state?.diagnostics.find(
        (diagnostic) => diagnostic.code === 'tree-node-limit-truncated'
    );
    const truncatedTotal = truncation?.details?.total;
    const componentCount = useMemo(
        () => flattenTreeNodes(toTreeNodes(components ?? [])).length,
        [components]
    );
    return (
        <div className="flex h-full w-full overflow-auto">
            <div className="m-auto flex h-full w-full max-w-300 flex-col gap-2 px-20">
                <div className="flex-auto" />

                <div className="mt-20 flex flex-col items-center">
                    <div className="-mt-10 flex items-center justify-center">
                        <DevToolsLogo className="h-18" />
                    </div>
                    {!inChromePanel ? (
                        <div className="-mt-1 mb-6 flex gap-1 text-center text-sm">
                            <span className="opacity-40">React DevTools</span>
                            <code className="opacity-40">
                                v{__DEVTOOLS_VERSION__}
                            </code>
                        </div>
                    ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                    <div className="theme-card-green flex flex-auto flex-col p-4">
                        <ReactLogo className="h-[1.875rem] w-[1.875rem]" />
                        {reactVersion ? <code>v{reactVersion}</code> : null}
                    </div>
                    {pageCount ? (
                        <Link
                            className="theme-card-lime flex min-w-40 flex-auto flex-col p-4"
                            replace
                            to="/pages"
                        >
                            <Icon
                                className="text-3xl"
                                icon="i-carbon-tree-view-alt"
                            />
                            <div>
                                {pageCount} {pageCount === 1 ? 'page' : 'pages'}
                            </div>
                        </Link>
                    ) : null}
                    {componentCount ? (
                        <Link
                            className="theme-card-lime flex min-w-40 flex-auto flex-col p-4"
                            replace
                            title="Every component in the tree, including those inside collapsed rows"
                            to="/components"
                        >
                            <Icon
                                className="text-3xl"
                                icon="i-carbon-assembly-cluster"
                            />
                            <div>{componentCount} components</div>
                            {typeof truncatedTotal === 'number' ? (
                                <div className="text-xs opacity-60">
                                    of {truncatedTotal} on the page
                                </div>
                            ) : null}
                        </Link>
                    ) : null}
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-6">
                    {[
                        [
                            'i-carbon-star',
                            'Star on GitHub',
                            'https://github.com/jared-leddy/react-devtools',
                            'hover:text-blue-400'
                        ],
                        [
                            'i-carbon-data-enrichment',
                            'Ideas & Suggestions',
                            'https://github.com/jared-leddy/react-devtools/discussions',
                            'hover:text-yellow-400'
                        ],
                        [
                            'i-carbon-plan',
                            'Project Roadmap',
                            'https://github.com/jared-leddy/react-devtools/projects',
                            'hover:text-lime-400'
                        ],
                        [
                            'i-carbon-debug',
                            'Bug Reports',
                            'https://github.com/jared-leddy/react-devtools/issues',
                            'hover:text-rose-400'
                        ]
                    ].map(([icon, label, href, hover]) => (
                        <a
                            className={`flex items-center gap-1 opacity-50 transition hover:opacity-100 ${hover}`}
                            href={href}
                            key={label}
                            rel="noreferrer"
                            target="_blank"
                        >
                            <Icon icon={icon} />
                            {label}
                        </a>
                    ))}
                    <Link
                        className="flex items-center gap-1 opacity-50 hover:opacity-80"
                        replace
                        to="/settings"
                    >
                        <Icon icon="i-carbon-settings" />
                        Settings
                    </Link>
                </div>
                <div className="flex-auto" />
                <div className="flex cursor-default items-center justify-center gap-1 pb-2 text-sm opacity-40">
                    Press
                    <Keys keys={mac ? ['⌘ Command', 'K'] : ['Alt', 'K']} />
                    to toggle Command Palette
                </div>
                {!isInElectron() && !inChromePanel ? (
                    <div className="flex cursor-default items-center justify-center gap-1 pb-8 text-sm opacity-40">
                        Press
                        <Keys
                            keys={
                                mac
                                    ? ['⇧ Shift', '⌥ Option', 'D']
                                    : ['Shift', 'Alt', 'D']
                            }
                        />
                        to toggle DevTools
                    </div>
                ) : null}
            </div>
        </div>
    );
}
