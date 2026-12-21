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
import type { PageActionResponse } from '@devtools/core/browser';
import type { CustomCommand } from '@devtools/kit';
import { showNotification } from '@devtools/ui/kit';
import { useNavigate } from 'react-router';
import { useDevToolsSession } from '../session';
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

interface CommandRunners {
    /** Moves the panel (not the app) to one of its own routes. */
    navigate: (path: string) => void;
    /** Runs the command's action in the inspected app. */
    run: (commandId: string) => Promise<PageActionResponse>;
}

function isHttpUrl(value: string): boolean {
    try {
        const { protocol } = new URL(value);
        return protocol === 'http:' || protocol === 'https:';
    } catch {
        return false;
    }
}

/**
 * A plugin command. Submenus open, web links open in a new tab, `route` moves
 * the panel, and anything else runs in the app, where its action lives; a
 * refusal or failure is shown instead of being swallowed.
 */
function resolveCustomCommand(
    command: CustomCommand,
    runners: CommandRunners
): CommandItem {
    return {
        action: () => {
            if (command.children?.length)
                return command.children
                    .map((child) => resolveCustomCommand(child, runners))
                    .sort(byOrderDescending);
            if (command.url) {
                if (isHttpUrl(command.url))
                    window.open(command.url, '_blank', 'noopener,noreferrer');
                return undefined;
            }
            if (command.route && /^\/(?!\/)/.test(command.route)) {
                runners.navigate(command.route);
                return undefined;
            }
            return runners.run(command.id).then((result) => {
                if (!result.ok)
                    showNotification({
                        message: `${command.label}: ${result.error}`,
                        type: 'error'
                    });
            });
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
    const session = useDevToolsSession();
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
            ...commands
                .map((command) =>
                    resolveCustomCommand(command, {
                        navigate: (path) => {
                            void navigate(path);
                        },
                        run: async (commandId) =>
                            session?.runCommand
                                ? session.runCommand(commandId)
                                : {
                                      error: 'Page actions unavailable',
                                      ok: false
                                  }
                    })
                )
                .sort(byOrderDescending),
            ...Object.values(registered ?? {}).flat()
        ]);
    }, [commands, enabledFlattenTabs, navigate, registered, session]);
}
