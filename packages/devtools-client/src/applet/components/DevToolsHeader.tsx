import type { ReactNode } from 'react';
import { IconSvg } from '@devtools/ui/kit';
import { useVirtualRouter } from '../composables/virtual-router';

/** Port of applet components/basic/DevToolsHeader.vue. */
export function DevToolsHeader({
    children,
    docLink,
    githubRepoLink
}: {
    children?: ReactNode;
    docLink: string;
    githubRepoLink?: string;
}) {
    const router = useVirtualRouter();
    return (
        <div className="flex items-center justify-between border-b border-base px-3">
            <div>
                {children ?? (
                    <i
                        className="cursor-pointer text-[1rem] opacity-70 hover:opacity-100"
                        onClick={() => router.push('/')}
                    >
                        <IconSvg name="i-ep:back" />
                    </i>
                )}
            </div>
            <div>
                <a
                    className="pr-2"
                    href={docLink}
                    rel="noreferrer"
                    target="_blank"
                    title="View Documentation"
                >
                    <i className="cursor-pointer text-[1rem] opacity-70 hover:opacity-100">
                        <IconSvg name="i-clarity:document-line" />
                    </i>
                </a>
                {githubRepoLink ? (
                    <a
                        href={githubRepoLink}
                        rel="noreferrer"
                        target="_blank"
                        title="Star on GitHub"
                    >
                        <i className="cursor-pointer text-[1rem] opacity-70 hover:opacity-100">
                            <IconSvg name="i-mdi:github" />
                        </i>
                    </a>
                ) : null}
            </div>
        </div>
    );
}
