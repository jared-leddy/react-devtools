import { EmptyPane } from '../components/common/EmptyPane';
import { RouterPanel } from '../applet/modules/router/RouterPanel';
import { useDevToolsState } from '../composables';

/** Port of client/src/pages/router.vue: the Router tab over the registered `router-inspector`. */
export function RouterPage() {
    const { customInspectors } = useDevToolsState();
    const inspector = customInspectors.find((item) =>
        item.id.startsWith('router-inspector')
    );
    if (!inspector)
        return (
            <EmptyPane icon="i-carbon-queued">
                No router inspector registered.
            </EmptyPane>
        );
    return <RouterPanel inspector={inspector} key={inspector.id} />;
}
