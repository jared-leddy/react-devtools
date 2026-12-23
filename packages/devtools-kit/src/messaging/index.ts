import type {
    BirpcGroup,
    BirpcOptions,
    BirpcReturn,
    ChannelOptions
} from 'birpc';
import { createBirpc, createBirpcGroup } from 'birpc';
import SuperJSON from 'superjson';

import {
    isPlainJsonData,
    isSerializedRpcPayload,
    isValidRpcMessage
} from './guard.js';
import { getBroadcastChannelRpcChannel } from './presets/broadcast-channel/index.js';
import { getExtensionRpcChannel } from './presets/extension/index.js';
import { getIframeRpcChannel } from './presets/iframe/index.js';
import { getViteRpcChannel } from './presets/vite/index.js';

export * from './guard.js';
export * from './presets/broadcast-channel/index.js';
export * from './presets/extension/index.js';
export * from './presets/iframe/index.js';
export * from './presets/vite/index.js';

export type Presets = 'iframe' | 'vite' | 'extension' | 'broadcast-channel';
export type RpcHost = 'client' | 'proxy' | 'server';
export type RpcChannel = Pick<ChannelOptions, 'off' | 'on' | 'post'> & {
    dispose?: () => void;
    subscribeDisconnect?: (listener: () => void) => () => void;
};
export type RpcChannelFactory = (preset: Presets, host: RpcHost) => RpcChannel;
export type RpcFunctions = Record<string, (...args: never[]) => unknown>;

export interface CreateRpcClientOptions<
    RemoteFunctions extends object,
    LocalFunctions extends object
> {
    channel?: RpcChannel;
    getChannel?: RpcChannelFactory;
    options?: Partial<BirpcOptions<RemoteFunctions, LocalFunctions>>;
    preset?: Presets;
    onDisconnect?: () => void;
}

export interface CreateRpcServerOptions<
    RemoteFunctions extends object,
    LocalFunctions extends object
> {
    channel?: RpcChannel;
    getChannel?: RpcChannelFactory;
    options?: Partial<BirpcOptions<RemoteFunctions, LocalFunctions>>;
    preset?: Presets;
    onDisconnect?: () => void;
}

export interface CreateRpcProxyOptions<
    RemoteFunctions extends object,
    LocalFunctions extends object
> {
    channel?: RpcChannel;
    getChannel?: RpcChannelFactory;
    options?: Partial<BirpcOptions<RemoteFunctions, LocalFunctions>>;
    preset?: Presets;
}

interface ResolveRpcChannelOptions {
    channel?: RpcChannel;
    getChannel?: RpcChannelFactory;
    preset?: Presets;
}

/** A response for an id no caller is waiting on: birpc ignores it. */
const INERT_RPC_MESSAGE = { i: '__rejected__', t: 's' } as const;

export const rpcSerializer = {
    /**
     * Never throws. A payload that is malformed, oversized, or not a birpc
     * message becomes an inert acknowledgement, so hostile input cannot reach
     * a handler or surface as an unhandled rejection.
     */
    deserialize<T = unknown>(payload: unknown): T {
        if (!isSerializedRpcPayload(payload))
            return INERT_RPC_MESSAGE as unknown as T;

        try {
            const message = SuperJSON.deserialize<unknown>(
                payload as Parameters<typeof SuperJSON.deserialize>[0]
            );

            return (
                isValidRpcMessage(message) ? message : INERT_RPC_MESSAGE
            ) as T;
        } catch {
            return INERT_RPC_MESSAGE as unknown as T;
        }
    },
    serialize(payload: unknown): unknown {
        // Plain data needs no type annotations, so skip SuperJSON's rebuild.
        if (isPlainJsonData(payload)) return { json: payload };

        return SuperJSON.serialize(
            payload as Parameters<typeof SuperJSON.serialize>[0]
        );
    }
};

export function createRpcClient<
    RemoteFunctions extends object = Record<string, never>,
    LocalFunctions extends object = Record<string, never>
>(
    functions: LocalFunctions,
    options: CreateRpcClientOptions<RemoteFunctions, LocalFunctions> = {}
): BirpcReturn<RemoteFunctions, LocalFunctions> {
    const transport = resolveRpcChannel(options, 'client');
    const channel = withRpcSerializer(transport);
    const unsubscribe = transport.subscribeDisconnect?.(() =>
        options.onDisconnect?.()
    );

    const client = createBirpc<RemoteFunctions, LocalFunctions>(functions, {
        ...options.options,
        ...channel,
        timeout: options.options?.timeout ?? -1
    });
    let disposed = false;
    return new Proxy(client, {
        get(target, key) {
            if (key === '$close')
                return (error?: Error) => {
                    if (disposed) return;
                    disposed = true;
                    unsubscribe?.();
                    target.$close(error);
                    transport.dispose?.();
                };
            return Reflect.get(target, key);
        }
    });
}

export function createRpcServer<
    RemoteFunctions extends object = Record<string, never>,
    LocalFunctions extends object = Record<string, never>
>(
    functions: LocalFunctions,
    options: CreateRpcServerOptions<RemoteFunctions, LocalFunctions> = {}
): BirpcGroup<RemoteFunctions, LocalFunctions> & { dispose(): void } {
    const transport = resolveRpcChannel(options, 'server');
    const channel = withRpcSerializer(transport);
    const unsubscribe = transport.subscribeDisconnect?.(() =>
        options.onDisconnect?.()
    );

    const group = createBirpcGroup<RemoteFunctions, LocalFunctions>(
        functions,
        [channel],
        {
            ...options.options,
            timeout: options.options?.timeout ?? -1
        }
    );
    let disposed = false;
    return Object.assign(group, {
        dispose() {
            if (disposed) return;
            disposed = true;
            unsubscribe?.();
            group.clients.forEach((client) => client.$close());
            transport.dispose?.();
        }
    });
}

export function createRpcProxy<
    RemoteFunctions extends object = Record<string, never>,
    LocalFunctions extends object = Record<string, never>
>(
    options: CreateRpcProxyOptions<RemoteFunctions, LocalFunctions> = {}
): BirpcReturn<RemoteFunctions, LocalFunctions> {
    const channel = withRpcSerializer(resolveRpcChannel(options, 'proxy'));

    return createBirpc<RemoteFunctions, LocalFunctions>({} as LocalFunctions, {
        ...options.options,
        ...channel,
        timeout: options.options?.timeout ?? -1
    });
}

function withRpcSerializer(channel: RpcChannel): ChannelOptions {
    return {
        ...channel,
        deserialize: rpcSerializer.deserialize,
        serialize: rpcSerializer.serialize
    };
}

function resolveRpcChannel(
    options: ResolveRpcChannelOptions,
    host: RpcHost
): RpcChannel {
    if (options.channel) {
        return options.channel;
    }

    if (options.preset && options.getChannel) {
        return options.getChannel(options.preset, host);
    }

    if (options.preset) {
        return getDefaultPresetChannel(options.preset, host);
    }

    throw new Error('RPC channel is required when no preset is provided.');
}

function getDefaultPresetChannel(preset: Presets, host: RpcHost): RpcChannel {
    if (preset === 'iframe') {
        return getIframeRpcChannel(host);
    }

    if (preset === 'vite') {
        return getViteRpcChannel(host);
    }

    if (preset === 'extension') {
        return getExtensionRpcChannel(host);
    }

    if (preset === 'broadcast-channel') {
        return getBroadcastChannelRpcChannel(host);
    }

    throw new Error(
        `RPC preset "${preset}" is not available until its channel factory is registered.`
    );
}
