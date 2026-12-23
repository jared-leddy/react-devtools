import { Icon } from '@devtools/ui/kit';
import { DevToolsLogo } from '../../../../components/common/DevToolsLogo';
import { useVirtualRouter } from '../../../composables/virtual-router';

/** Port of applet modules/custom-inspector/components/About.vue. */
export function About({
    hasTimeline,
    label
}: {
    hasTimeline: boolean;
    label: string;
}) {
    const router = useVirtualRouter();
    return (
        <div className="flex h-full w-full items-center">
            <div className="m-auto flex flex-col gap-2 px-5">
                <div className="flex-auto" />
                <div className="mt-20 flex flex-col items-center">
                    <div className="-mt-10 flex items-center justify-center">
                        <span className="mr-1">
                            <span className="mr-2 inline-block min-w-20 text-center text-[2.5rem] font-semibold">
                                {label}
                            </span>
                        </span>
                        <span>
                            <DevToolsLogo className="h-18" />
                        </span>
                    </div>
                    <div className="-mt-1 mb-6 flex gap-1 text-center text-[0.875rem]">
                        <span className="opacity-40">{label} DevTools</span>
                    </div>
                </div>
                <div className="flex-auto" />
                <div className="flex flex-wrap gap-2">
                    <div
                        className="theme-card-lime flex min-w-40 flex-auto flex-col p-4"
                        onClick={() => router.push('/state')}
                    >
                        <Icon
                            className="text-3xl"
                            icon="i-carbon-tree-view-alt"
                        />
                        <code>State</code>
                    </div>
                    {hasTimeline ? (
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
                    ) : null}
                </div>
                <div className="flex-auto" />
            </div>
        </div>
    );
}
