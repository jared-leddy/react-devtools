import type { ReactNode } from 'react';
import { ReactLogo } from '../../../components/common/DevToolsLogo';

/** Port of applet components/basic/AppConnecting.vue. */
export function AppConnecting({ children }: { children?: ReactNode }) {
    return (
        <div className="ui-fcc h-screen w-screen flex-col">
            <div className="connecting-outer">
                <div className="connecting-inner">
                    <ReactLogo
                        className="w-18"
                        role="img"
                        aria-label="React logo"
                    />
                </div>
            </div>
            {children}
        </div>
    );
}
