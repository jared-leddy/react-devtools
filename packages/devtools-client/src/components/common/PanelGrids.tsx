import type { ReactNode } from 'react';

/** Port of common/PanelGrids.vue. */
export function PanelGrids({ children }: { children?: ReactNode }) {
    return <div className="panel-grids-center">{children}</div>;
}
