import { useMemo } from 'react';
import type { RouteRecord } from '@devtools/core/browser';
import { Badge } from '@devtools/ui/kit';
import { RoutePathItem } from './RoutePathItem';

/** Port of pages/RoutesTable.vue (no route meta, active route or editor link: the session has none). */
export function RoutesTable({
    matchedPending,
    onNavigate,
    pages
}: {
    matchedPending: RouteRecord[];
    onNavigate: (path: string) => void;
    pages: RouteRecord[];
}) {
    const sorted = useMemo(
        () => [...pages].sort((a, b) => a.path.localeCompare(b.path)),
        [pages]
    );
    return (
        <div>
            <table className="w-full">
                <thead className="border-b border-base px-3">
                    <tr>
                        <th className="text-left" />
                        <th className="text-left">Route Path</th>
                        <th className="text-left">Name</th>
                    </tr>
                </thead>
                <tbody>
                    {sorted.map((item) => {
                        const pending = matchedPending.some(
                            (m) => m.id === item.id
                        );
                        return (
                            <tr
                                className="group h-7 border-b border-dashed border-transparent hover:border-gray/20"
                                key={item.id}
                            >
                                <td className="w-20 pr-1">
                                    <div className="flex items-center justify-end">
                                        {pending ? (
                                            <Badge
                                                className="bg-teal-400/10 text-teal-400"
                                                title="next"
                                            >
                                                next
                                            </Badge>
                                        ) : null}
                                    </div>
                                </td>
                                <td className="text-sm">
                                    <div className="inline-flex items-center gap-3">
                                        <RoutePathItem
                                            className={
                                                pending
                                                    ? 'text-teal-500'
                                                    : undefined
                                            }
                                            onNavigate={onNavigate}
                                            route={item}
                                        />
                                    </div>
                                </td>
                                <td className="w-0 pr-1 text-left font-mono text-sm whitespace-nowrap opacity-50">
                                    {item.component ?? item.id}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
