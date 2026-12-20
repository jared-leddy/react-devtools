import { NavLink } from 'react-router';
import { Button, DarkToggle, IconSvg } from '@devtools/ui/kit';
import { useDevtoolsClientState } from '../../composables';

/** Port of common/DockingPanel.vue. The app selector waits for a session root-selection API. */
export function DockingPanel() {
    const [{ expandSidebar, reduceMotion, splitScreen }, update] =
        useDevtoolsClientState();
    return (
        <div>
            <div className="border-base flex gap-2 border-b px-3 py-2">
                <DarkToggle animation={!reduceMotion}>
                    {({ isDark, toggle }) => (
                        <Button
                            icon={
                                <IconSvg
                                    className="translate-y-[-1px]"
                                    name={
                                        isDark
                                            ? 'i-carbon-moon'
                                            : 'i-carbon-sun'
                                    }
                                />
                            }
                            onClick={toggle}
                            outlined
                            variant="primary"
                        >
                            {isDark ? 'Dark' : 'Light'}
                        </Button>
                    )}
                </DarkToggle>
                <Button
                    icon={
                        <IconSvg
                            name={
                                expandSidebar
                                    ? 'i-carbon-side-panel-close'
                                    : 'i-carbon-side-panel-open'
                            }
                        />
                    }
                    onClick={() => update({ expandSidebar: !expandSidebar })}
                    outlined
                    variant="primary"
                >
                    {expandSidebar ? 'Minimize Sidebar' : 'Expand Sidebar'}
                </Button>
                <Button
                    as={NavLink}
                    icon={<IconSvg name="i-carbon-settings-adjust" />}
                    outlined
                    to="/settings"
                    variant="primary"
                >
                    Settings
                </Button>
            </div>
            <div className="border-base flex gap-2 border-b px-3 py-2">
                <Button
                    icon={<IconSvg name="i-carbon-split-screen" />}
                    onClick={() =>
                        update({
                            splitScreen: {
                                ...splitScreen,
                                enabled: !splitScreen.enabled
                            }
                        })
                    }
                    outlined
                    variant="primary"
                >
                    {splitScreen.enabled
                        ? 'Close Split Screen'
                        : 'Split Screen'}
                </Button>
            </div>
            <div className="flex gap-2 px-3 py-2">
                <Button
                    onClick={() => window.location.reload()}
                    outlined
                    variant="primary"
                >
                    Refresh Page
                </Button>
            </div>
        </div>
    );
}
