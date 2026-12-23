import { Icon } from '@devtools/ui/kit';
import { DevToolsLogo } from '../../../../components/common/DevToolsLogo';
import { useVirtualRouter } from '../../../composables/virtual-router';

/** Port of applet modules/pinia/components/About.vue. */
export function About({
    docLink,
    githubRepoLink,
    title
}: {
    docLink: string;
    githubRepoLink?: string;
    title: string;
}) {
    const router = useVirtualRouter();
    return (
        <div className="flex h-full w-full items-center">
            <div className="m-auto flex flex-col gap-2 px-5">
                <div className="flex-auto" />
                <div className="mt-20 flex flex-col items-center">
                    <div className="-mt-10 flex items-center justify-center">
                        <DevToolsLogo className="h-18" />
                    </div>
                    <div className="-mt-1 mb-6 flex gap-1 text-center text-sm">
                        <span className="opacity-40">{title}</span>
                    </div>
                </div>
                <div className="flex-auto" />
                <div className="flex flex-wrap gap-2">
                    <div
                        className="theme-card-lime flex min-w-40 flex-auto flex-col p-4"
                        onClick={() => router.push('/store')}
                    >
                        <Icon
                            className="text-3xl"
                            icon="i-carbon-tree-view-alt"
                        />
                        <code>Store</code>
                    </div>
                    <div
                        className="theme-card-lime flex min-w-40 flex-auto flex-col p-4"
                        onClick={() => router.push('/timeline')}
                    >
                        <Icon
                            className="text-3xl"
                            icon="i-mdi:timeline-clock-outline"
                        />
                        <div>Timeline</div>
                    </div>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-6">
                    {githubRepoLink ? (
                        <a
                            className="flex items-center gap-1 opacity-50 transition hover:text-blue-400 hover:opacity-100"
                            href={githubRepoLink}
                            rel="noreferrer"
                            target="_blank"
                        >
                            <Icon icon="i-carbon-star" />
                            Star on GitHub
                        </a>
                    ) : null}
                    <a
                        className="flex items-center gap-1 opacity-50 transition hover:text-yellow-400 hover:opacity-100"
                        href={docLink}
                        rel="noreferrer"
                        target="_blank"
                    >
                        <Icon icon="i-carbon-document" />
                        View Documentation
                    </a>
                </div>
                <div className="flex-auto" />
            </div>
        </div>
    );
}
