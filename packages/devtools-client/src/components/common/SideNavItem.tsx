import type { CustomTab } from '@devtools/kit';
import { NavLink, useLocation } from 'react-router';
import { Tooltip } from '@devtools/ui/kit';
import { updateDevtoolsClientState } from '../../composables';
import type { ModuleBuiltinTab } from '../../types';
import { cx } from '../../utils/cx';
import { getTabPath } from '../../utils/tab';
import { TabIcon } from './TabIcon';

export interface SideNavItemProps {
    disabled?: boolean;
    minimized?: boolean;
    tab: CustomTab | ModuleBuiltinTab;
    target?: 'main' | 'side';
}

/** Port of common/SideNavItem.vue. */
export function SideNavItem({
    disabled = false,
    minimized = true,
    tab,
    target = 'main'
}: SideNavItemProps) {
    const { pathname } = useLocation();
    const tabPath = getTabPath(tab);
    const badge = 'badge' in tab ? tab.badge?.() : undefined;
    const isActive = pathname.startsWith(tabPath);
    const exactActive = pathname === tabPath;
    const onClick = () => {
        if (disabled) return;
        if ('onClick' in tab && tab.onClick) tab.onClick();
        else if (target === 'side')
            updateDevtoolsClientState((state) => ({
                splitScreen: { ...state.splitScreen, view: tab.name }
            }));
    };
    const classes = cx(
        'relative block h-10 opacity-65 select-none',
        'flex items-center',
        minimized ? 'justify-center' : 'justify-between',
        disabled
            ? 'cursor-not-allowed opacity-40!'
            : 'hover:bg-active hover:opacity-100',
        minimized ? 'w-10 rounded-xl p-1' : 'w-full px-3'
    );
    const content = (
        <>
            <div className="flex items-center gap-3">
                <TabIcon
                    className="text-xl"
                    fallback={
                        'fallbackIcon' in tab ? tab.fallbackIcon : undefined
                    }
                    icon={tab.icon}
                    showTitle={false}
                    title={tab.name}
                />
                {!minimized ? (
                    <span className="overflow-hidden text-ellipsis whitespace-nowrap">
                        {tab.title}
                    </span>
                ) : null}
            </div>
            {badge ? (
                <div
                    className={cx(
                        'flex h-4 w-4 items-center justify-center rounded-full text-[9px] text-white',
                        isActive ? 'bg-primary-600' : 'bg-gray',
                        minimized && 'absolute right-0 bottom-0'
                    )}
                >
                    <span className="translate-y-[0.5px]">{badge}</span>
                </div>
            ) : null}
        </>
    );
    const activeClasses = 'text-primary-600! bg-active opacity-100!';
    return (
        <Tooltip
            className={cx(!minimized && 'w-full')}
            disabled={!minimized}
            placement="right"
            popper={<div>{tab.title}</div>}
        >
            {target === 'main' ? (
                <NavLink
                    aria-disabled={disabled}
                    aria-label={tab.title}
                    className={cx(classes, exactActive && activeClasses)}
                    onClick={(event) => {
                        if (disabled) event.preventDefault();
                        onClick();
                    }}
                    to={tabPath}
                >
                    {content}
                </NavLink>
            ) : (
                <button
                    aria-label={tab.title}
                    className={classes}
                    disabled={disabled}
                    onClick={onClick}
                    type="button"
                >
                    {content}
                </button>
            )}
        </Tooltip>
    );
}
