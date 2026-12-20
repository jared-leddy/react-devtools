import { useMemo } from 'react';
import { useDevToolsState } from './devtools-state';

/** Counterpart of `@vue/devtools-kit`'s `AppRecord`: one entry per React root. */
export interface AppRecord {
    id: string;
    name: string;
    rendererId?: number | string;
}

/**
 * Port of client/src/composables/app.ts (`activeAppRecords`, `activeAppRecordId`,
 * `activeAppRecord`), backed by the session's roots.
 */
export function useActiveAppRecords() {
    const { state } = useDevToolsState();
    return useMemo(() => {
        const records: AppRecord[] = (state?.roots ?? []).map((root) => ({
            id: root.id,
            name: root.label ?? root.id,
            rendererId: root.rendererId
        }));
        const activeAppRecordId =
            state?.selectedRootId ?? records[0]?.id ?? null;
        return {
            activeAppRecord: records.find(
                (record) => record.id === activeAppRecordId
            ),
            activeAppRecordId,
            activeAppRecords: records
        };
    }, [state?.roots, state?.selectedRootId]);
}
