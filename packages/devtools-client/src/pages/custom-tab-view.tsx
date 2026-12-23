import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { CustomTab } from '@devtools/kit';
import { CustomTabComponent } from '../components/CustomTabComponent';
import { useAllTabs } from '../composables';

/**
 * Port of client/src/pages/custom-tab-view.vue: renders the registered tab
 * with this name, or goes back to the overview after two seconds.
 */
export function CustomTabViewPage() {
    const { name } = useParams();
    const navigate = useNavigate();
    const { flattenedTabs } = useAllTabs();
    const tab = flattenedTabs.find((item) => item.name === name);
    useEffect(() => {
        if (tab) return;
        const timer = setTimeout(() => {
            void navigate('/overview', { replace: true });
        }, 2000);
        return () => clearTimeout(timer);
    }, [navigate, tab]);
    return <CustomTabComponent tab={tab as CustomTab | undefined} />;
}
