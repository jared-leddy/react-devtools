import { Button, Drawer, Icon } from '@devtools/ui/kit';
import { useCopy } from '../../composables';
import type { DrawerData } from '../../utils/graph';

const keys = [
    ['refs', 'references'],
    ['deps', 'dependencies']
] as const;

export interface GraphDrawerProps {
    data?: DrawerData;
    mountTo?: HTMLElement;
    onClose: () => void;
    onFilter: (id: string) => void;
    onSelect: (id: string) => void;
    open: boolean;
    top?: HTMLElement | null;
}

/**
 * Port of components/graph/GraphDrawer.vue. There is no editor RPC, so a path
 * selects that module in the graph instead of opening it in the editor.
 */
export function GraphDrawer({
    data,
    mountTo,
    onClose,
    onFilter,
    onSelect,
    open,
    top
}: GraphDrawerProps) {
    const { copied, copy } = useCopy();
    return (
        <Drawer
            closeOutside={false}
            contentBlur
            mountTo={mountTo}
            onChange={(next) => {
                if (!next) onClose();
            }}
            open={open && !!mountTo}
            permanent
            position="absolute"
            top={top}
        >
            <div className="h-full w-[300px] overflow-auto">
                <div className="text-md border-base flex h-[80px] flex-col gap-1 border-b p-3">
                    <span className="flex items-center gap-2 text-lg">
                        {data?.name}
                        {copied ? (
                            <Icon
                                className="text-primary-500"
                                icon="i-material-symbols-check-small"
                                inline
                            />
                        ) : data ? (
                            <Icon
                                className="cursor-pointer text-sm opacity-50 hover:opacity-100"
                                icon="i-carbon-copy"
                                inline
                                onClick={() => copy(data.name)}
                                title="Copy name"
                            />
                        ) : null}
                    </span>
                    <button
                        className="truncate text-left text-gray-500 hover:underline"
                        onClick={() => data && copy(data.path)}
                        title={data?.displayPath}
                        type="button"
                    >
                        {data?.displayPath}
                    </button>
                </div>
                {keys.map(([key, display]) => (
                    <div
                        className="border-base max-h-60 overflow-auto border-b p-3 text-[0.875rem]"
                        key={key}
                    >
                        <div className="pb-2 text-gray-500">
                            <span className="text-primary-500">
                                {data?.[key].length}
                            </span>{' '}
                            {display}
                        </div>
                        <div className="flex flex-col items-start gap-2">
                            {data?.[key].map((item) => (
                                <button
                                    className="truncate overflow-hidden pr-3 whitespace-nowrap text-gray-800 hover:underline dark:text-gray-200"
                                    key={item.path}
                                    onClick={() => onSelect(item.path)}
                                    type="button"
                                >
                                    {item.displayPath}
                                </button>
                            ))}
                        </div>
                    </div>
                ))}
                <div className="p-3">
                    <Button
                        onClick={() => data && onFilter(data.path)}
                        variant="primary"
                    >
                        Filter to this module
                    </Button>
                </div>
            </div>
        </Drawer>
    );
}
