import { useEffect, useState } from 'react';
import type { ComponentStateSection } from '@devtools/core/browser';
import { useDevToolsSession } from '../../session';

interface Inspection {
    id: string;
    sections: ComponentStateSection[];
}

/**
 * Port of `getComponentState(id)` plus the `INSPECTOR_STATE_UPDATED` listener:
 * fetches the sections of the active component and refetches whenever the
 * session revision changes. Returns `undefined` until the first response.
 */
export function useComponentState(
    componentId: string,
    rootId: string | undefined
): ComponentStateSection[] | undefined {
    const session = useDevToolsSession();
    const [inspection, setInspection] = useState<Inspection>();
    useEffect(() => {
        if (!session?.inspectComponent || !componentId || !rootId)
            return undefined;
        let current = true;
        let fetching = false;
        let dirty = false;
        let revision = session.getSnapshot().revision;
        const refresh = async () => {
            if (!current || session.getSnapshot().status !== 'connected')
                return;
            if (fetching) {
                dirty = true;
                return;
            }
            fetching = true;
            dirty = false;
            try {
                const response = await session.inspectComponent?.({
                    componentId,
                    rootId
                });
                if (current && response)
                    setInspection({
                        id: componentId,
                        sections: response.sections
                    });
            } finally {
                fetching = false;
                if (dirty && current) void refresh();
            }
        };
        const unsubscribe = session.subscribe(() => {
            const next = session.getSnapshot();
            if (next.revision !== revision) {
                revision = next.revision;
                void refresh();
            }
        });
        void refresh().catch(() => {});
        return () => {
            current = false;
            unsubscribe();
        };
    }, [componentId, rootId, session]);
    return inspection?.id === componentId ? inspection.sections : undefined;
}
