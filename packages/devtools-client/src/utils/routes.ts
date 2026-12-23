import type { RouteRecord } from '@devtools/core/browser';

/** Port of `parseExpressRoute`: splits a path into literal and `:param` parts. */
export function parseExpressRoute(route: string): string[] {
    return route.split(/(:\w+[?*+]?(?:\([^)]*\))?[?*+]?)/).filter(Boolean);
}

function toPattern(path: string): RegExp {
    const source = parseExpressRoute(path)
        .map((part) =>
            part[0] === ':'
                ? '[^/]+'
                : part
                      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
                      .replace(/\*+/g, '.*')
        )
        .join('');
    return new RegExp(`^${source}/?$`);
}

/**
 * Stand-in for `getMatchedRoutes(path)`: the session has no router, so the
 * registered route paths are matched locally.
 */
export function matchRoutes(
    routes: RouteRecord[],
    path: string
): RouteRecord[] {
    return routes.filter((route) => toPattern(route.path).test(path));
}
