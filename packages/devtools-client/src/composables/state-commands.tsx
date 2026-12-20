import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode
} from 'react';
import type { CustomCommand } from '@devtools/kit';
import { useNavigate } from 'react-router';
import { getTabPath } from '../utils/tab';
import { useAllTabs } from './state-tab';
import { useDevToolsState } from './devtools-state';

export interface CommandItem {
    action: () => CommandItem[] | Promise<CommandItem[] | void> | void;
    description?: string;
    icon?: string;
    id: string;
    order?: number;
    title: string;
}

interface CommandRegistry {
    register: (key: string, items: CommandItem[]) => void;
    registered: Record<string, CommandItem[]>;
    unregister: (key: string) => void;
}

const CommandRegistryContext = createContext<CommandRegistry | undefined>(
    undefined
);

/** Holds the commands components register with `useRegisterCommands` (Vue's module-level map). */
export function CommandRegistryProvider({ children }: { children: ReactNode }) {
    const [registered, setRegistered] = useState<Record<string, CommandItem[]>>(
        {}
    );
    const register = useCallback(
        (key: string, items: CommandItem[]) =>
            setRegistered((current) => ({ ...current, [key]: items })),
        []
    );
    const unregister = useCallback(
        (key: string) =>
            setRegistered((current) => {
                const rest = { ...current };
                delete rest[key];
                return rest;
            }),
        []
    );
    const registry = useMemo<CommandRegistry>(
        () => ({ register, registered, unregister }),
        [register, registered, unregister]
    );
    return (
        <CommandRegistryContext.Provider value={registry}>
            {children}
        </CommandRegistryContext.Provider>
    );
}

let nextKey = 0;

/** Port of `registerCommands(getter)`: registers while the calling component is mounted. */
export function useRegisterCommands(items: CommandItem[]) {
    const registry = useContext(CommandRegistryContext);
    const key = useRef(`commands-${nextKey++}`);
    const register = registry?.register;
    const unregister = registry?.unregister;
    useEffect(() => {
        register?.(key.current, items);
    }, [items, register]);
    useEffect(() => {
        const current = key.current;
        return () => unregister?.(current);
    }, [unregister]);
}

function uniqueById(items: CommandItem[]): CommandItem[] {
    const unique = new Map<string, CommandItem>();
    items.forEach((item) => unique.set(item.id, item));
    return [...unique.values()];
}

function byOrderDescending<T extends { order?: number }>(a: T, b: T) {
    return (b.order ?? 0) - (a.order ?? 0);
}

function resolveCustomCommand(command: CustomCommand): CommandItem {
    return {
        action: () => {
            if (command.children?.length)
                return command.children
                    .map(resolveCustomCommand)
                    .sort(byOrderDescending);
            if (command.url) window.open(command.url, '_blank');
            else return command.action?.() as undefined;
            return undefined;
        },
        icon: command.icon,
        id: command.id,
        order: command.order,
        title: command.label
    };
}

export const reactDocsCommands: CommandItem[] = [
    ['learn', 'Learn React', 'https://react.dev/learn'],
    ['reference', 'API Reference', 'https://react.dev/reference/react'],
    ['hooks', 'Hooks', 'https://react.dev/reference/react/hooks'],
    ['components', 'Components', 'https://react.dev/reference/react/components']
].map(([id, title, url]) => ({
    action: () => {
        window.open(url, '_blank');
    },
    description: url,
    icon: 'i-carbon-launch',
    id: `docs:${id}`,
    title
}));

/** Port of `useCommands()`: fixed, tab, plugin and registered commands, de-duplicated by id. */
export function useCommands(): CommandItem[] {
    const { enabledFlattenTabs } = useAllTabs();
    const navigate = useNavigate();
    const { commands } = useDevToolsState();
    const registry = useContext(CommandRegistryContext);
    const registered = registry?.registered;
    return useMemo(() => {
        const fixed: CommandItem[] = [
            {
                action: () => {
                    void navigate('/settings');
                },
                icon: 'i-carbon-settings-adjust',
                id: 'fixed:settings',
                title: 'Settings'
            },
            {
                action: () => reactDocsCommands,
                icon: 'i-carbon-launch',
                id: 'fixed:docs',
                title: 'React Documentations'
            }
        ];
        const tabs = enabledFlattenTabs.map((tab): CommandItem => ({
            action: () => {
                if ('onClick' in tab && tab.onClick) tab.onClick();
                else void navigate(getTabPath(tab));
            },
            icon: tab.icon,
            id: `tab:${tab.name}`,
            title: tab.title || tab.name
        }));
        return uniqueById([
            ...fixed,
            ...tabs,
            ...commands.map(resolveCustomCommand).sort(byOrderDescending),
            ...Object.values(registered ?? {}).flat()
        ]);
    }, [commands, enabledFlattenTabs, navigate, registered]);
}
