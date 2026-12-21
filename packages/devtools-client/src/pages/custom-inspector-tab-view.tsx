import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import { IconSvg } from '@devtools/ui/kit';
import { CustomInspectorPanel } from '../applet/modules/custom-inspector/CustomInspectorPanel';
import { useDevToolsState } from '../composables';

/**
 * Port of client/src/pages/custom-inspector-tab-view.vue. The inspector comes
 * from the session; when it is not registered the page reports it and goes
 * back to the overview after two seconds (the Vue `loadError` path).
 */
export function CustomInspectorTabViewPage() {
    const { name } = useParams();
    const navigate = useNavigate();
    const { customInspectors } = useDevToolsState();
    const inspector = customInspectors.find((item) => item.id === name);
    useEffect(() => {
        if (inspector) return;
        const timer = setTimeout(() => {
            void navigate('/overview', { replace: true });
        }, 2000);
        return () => clearTimeout(timer);
    }, [inspector, navigate]);
    if (!inspector)
        return (
            <div className="flex h-full flex-col items-center justify-center">
                <div className="mx-auto flex flex-col items-center gap-2">
                    <IconSvg
                        className="mb-2 text-5xl opacity-50"
                        name="i-carbon-queued"
                    />
                    <p className="text-xl">
                        <code className="text-rose-500">{name}</code> not found
                    </p>
                    <p className="mt-8 animate-pulse">
                        Redirecting to overview page...
                    </p>
                </div>
            </div>
        );
    return <CustomInspectorPanel inspector={inspector} key={inspector.id} />;
}
