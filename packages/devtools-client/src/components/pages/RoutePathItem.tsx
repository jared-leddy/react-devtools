import { useMemo, useState, type FormEvent } from 'react';
import type { RouteRecord } from '@devtools/core/browser';
import { Button, Dropdown, Input } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';
import { parseExpressRoute } from '../../utils/routes';

/**
 * Port of pages/RoutePathItem.vue. The session cannot navigate the page, so
 * the "Navigate" action hands the filled path to `onNavigate`, which the page
 * uses to fill the route input.
 */
export function RoutePathItem({
    className,
    onNavigate,
    route
}: {
    className?: string;
    onNavigate: (path: string) => void;
    route: RouteRecord;
}) {
    const parts = useMemo(() => parseExpressRoute(route.path), [route.path]);
    const [inputs, setInputs] = useState<string[]>(() => parts.map(() => ''));
    const hasWildcard = route.path.includes(':');
    const path = parts
        .map((part, index) => (part[0] === ':' ? inputs[index] : part))
        .join('')
        .replace(/\/+/g, '/');
    if (!hasWildcard)
        return (
            <button
                className={className}
                onClick={() => onNavigate(route.path)}
                type="button"
            >
                <code>{route.path}</code>
            </button>
        );
    return (
        <Dropdown
            popper={({ hide }) => (
                <div className="p-2">
                    <form
                        className="flex flex-col"
                        onSubmit={(event: FormEvent) => {
                            event.preventDefault();
                            onNavigate(path);
                            hide();
                        }}
                    >
                        <div className="px-2 text-sm opacity-50">
                            Fill params and navigate:
                        </div>
                        <div className="flex items-center p-2 font-mono text-sm">
                            {parts.map((part, index) =>
                                part[0] === ':' ? (
                                    <Input
                                        className="w-20"
                                        key={index}
                                        onChange={(value) =>
                                            setInputs((current) =>
                                                current.map((item, i) =>
                                                    i === index ? value : item
                                                )
                                            )
                                        }
                                        placeholder={part.slice(1)}
                                        value={inputs[index] ?? ''}
                                    />
                                ) : (
                                    <span key={index}>{part}</span>
                                )
                            )}
                        </div>
                        <Button
                            className="w-full"
                            onClick={(event) => {
                                event.preventDefault();
                                onNavigate(path);
                                hide();
                            }}
                            variant="primary"
                        >
                            Navigate
                        </Button>
                    </form>
                </div>
            )}
        >
            <code className={cx('block cursor-pointer', className)}>
                {parts.map((part, index) => (
                    <span
                        className={
                            part[0] === ':'
                                ? 'rounded border border-dashed border-gray/50 px-1 text-gray-400'
                                : ''
                        }
                        key={index}
                    >
                        {part[0] === ':' ? part.slice(1) : part}
                    </span>
                ))}
            </code>
        </Dropdown>
    );
}
