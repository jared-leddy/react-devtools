import { Checkbox, Icon, Input } from '@devtools/ui/kit';
import { cx } from '../../utils/cx';
import type { GraphSettingsValue } from '../../utils/graph';

const selectableItems = [
    ['node_modules'],
    ['virtual', 'virtual module'],
    ['lib', 'library module']
] as const;

export interface GraphNavbarProps {
    filterId: string;
    onClearFilter: () => void;
    onSearchChange: (value: string) => void;
    onSettingsChange: (settings: GraphSettingsValue) => void;
    search: string;
    settings: GraphSettingsValue;
}

/** Port of components/graph/GraphNavbar.vue (shared refs become props). */
export function GraphNavbar({
    filterId,
    onClearFilter,
    onSearchChange,
    onSettingsChange,
    search,
    settings
}: GraphNavbarProps) {
    return (
        <div
            data-graph-navbar=""
            className="navbar-base glass-effect absolute top-0 left-0 z-10 flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1 text-[0.875rem] [&>*]:flex-none"
        >
            <Input
                onChange={onSearchChange}
                placeholder="Search modules..."
                value={search}
            />
            {selectableItems.map((item) => {
                const key = item[0];
                return (
                    <div className="flex items-center gap-2" key={key}>
                        <Checkbox
                            onChange={(value) =>
                                onSettingsChange({ ...settings, [key]: value })
                            }
                            value={settings[key]}
                        />
                        <span
                            className={cx(
                                !settings[key] &&
                                    'text-gray-400 dark:text-gray-600'
                            )}
                        >
                            Show {item[1] ?? key}
                        </span>
                    </div>
                );
            })}
            <div className="flex-auto" />
            {filterId ? (
                <button
                    className="rounded-full bg-gray-500/20 py-1 pr-2 pl-3 text-xs opacity-50 hover:opacity-100"
                    onClick={onClearFilter}
                    type="button"
                >
                    Clear filter
                    <Icon
                        className="mb-[2px] inline-block"
                        icon="i-carbon-close"
                        inline
                    />
                </button>
            ) : null}
        </div>
    );
}
