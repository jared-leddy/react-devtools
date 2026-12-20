/** Content area of the owner's reference screenshots (docs/recovery/r02/OWNER_REFERENCES.md). */
export const viewport = { height: 828, width: 1920 };

/**
 * Every page compared against Vue. `vue` and `react` are the in-panel route
 * paths. A null path means that side has no equivalent page yet.
 */
export const pages = [
    { id: 'overview', react: '/overview', vue: '/overview' },
    { id: 'components', react: '/components', vue: '/components' },
    { id: 'routes', react: '/pages-routes', vue: '/pages' },
    { id: 'timeline', react: '/timeline', vue: '/timeline' },
    { id: 'assets', react: '/assets', vue: '/assets' },
    { id: 'graph', react: '/graph', vue: '/graph' },
    { id: 'stores', react: null, vue: '/pinia' },
    { id: 'settings', react: '/settings', vue: '/settings' }
];
