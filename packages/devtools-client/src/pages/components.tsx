import { useCallback } from 'react';
import type { ComponentSourceLocation } from '@devtools/core/browser';
import { useOpenInEditor } from '../composables';
import { ComponentsPanel } from '../applet/modules/components/ComponentsPanel';

/** Port of client/src/pages/components.vue. */
export function ComponentsPage() {
    const openInEditor = useOpenInEditor();
    const open = useCallback(
        (source: ComponentSourceLocation) => void openInEditor(source),
        [openInEditor]
    );
    return <ComponentsPanel onOpenInEditor={open} />;
}
