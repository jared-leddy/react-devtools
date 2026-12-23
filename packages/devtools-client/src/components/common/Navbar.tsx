import type { ReactNode } from 'react';
import { Input } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';

export interface NavbarProps {
    actions?: ReactNode;
    children?: ReactNode;
    noPadding?: boolean;
    onSearchChange?: (value: string) => void;
    search?: string;
    /** Replaces the default search input (Vue `search` slot). */
    searchSlot?: ReactNode;
}

/** Port of common/Navbar.vue (`update:search` becomes `onSearchChange`). */
export function Navbar({
    actions,
    children,
    noPadding,
    onSearchChange,
    search,
    searchSlot
}: NavbarProps) {
    return (
        <div className="navbar-glass border-base flex flex-1 flex-col gap-2 border-b p-4">
            <div className="flex items-center gap-4">
                {searchSlot ??
                    (search !== undefined ? (
                        <Input
                            className={cx(
                                'flex-auto',
                                !noPadding && 'px-5 py-2'
                            )}
                            leftIcon="i-carbon-search"
                            onChange={(value) => onSearchChange?.(value)}
                            placeholder="Search..."
                            value={search}
                        />
                    ) : null)}
                {actions}
            </div>
            {children}
        </div>
    );
}
