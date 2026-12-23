type ChannelOptions = {
    deserialize?: (data: unknown) => unknown;
    off?: (listener: (data: unknown) => void) => void;
    on: (listener: (data: unknown) => void) => void;
    post: (data: unknown) => void | Promise<void>;
    serialize?: (data: unknown) => unknown;
};

/** The wire shape of the real birpc: "q" is a request, "s" a response. */
type RpcMessage =
    | { a: unknown[]; i: string; m: string; t: 'q' }
    | { e?: unknown; i: string; r?: unknown; t: 's' };

type RpcObject = Record<string, (...args: unknown[]) => unknown>;

let nextId = 0;

export function createBirpc<
    RemoteFunctions extends object,
    LocalFunctions extends object
>(functions: LocalFunctions, options: ChannelOptions): RemoteFunctions {
    const pending = new Map<
        string,
        {
            reject: (error: unknown) => void;
            resolve: (value: unknown) => void;
        }
    >();
    const localFunctions = functions as RpcObject;
    const serialize = options.serialize ?? ((data: unknown) => data);
    const deserialize = options.deserialize ?? ((data: unknown) => data);

    const listener = (rawMessage: unknown) => {
        const message = deserialize(rawMessage) as RpcMessage;

        if (message.t === 's') {
            const request = pending.get(message.i);

            if (!request) {
                return;
            }

            pending.delete(message.i);

            if (message.e) {
                request.reject(message.e);
            } else {
                request.resolve(message.r);
            }

            return;
        }

        const fn = localFunctions[message.m];

        void Promise.resolve()
            .then(() => fn(...message.a))
            .then(
                (result) =>
                    options.post(
                        serialize({
                            i: message.i,
                            r: result,
                            t: 's'
                        })
                    ),
                (error) =>
                    options.post(
                        serialize({
                            e: error,
                            i: message.i,
                            t: 's'
                        })
                    )
            );
    };

    options.on(listener);

    const proxyTarget = {
        $close() {
            options.off?.(listener);
            pending.forEach((request) =>
                request.reject(new Error('RPC closed'))
            );
            pending.clear();
        }
    } as unknown as RemoteFunctions;

    return new Proxy(proxyTarget, {
        get(target, property) {
            if (property in target) {
                return target[property as keyof typeof target];
            }

            return (...args: unknown[]) => {
                const id = String(++nextId);

                return new Promise((resolve, reject) => {
                    pending.set(id, { reject, resolve });
                    void options.post(
                        serialize({
                            a: args,
                            i: id,
                            m: String(property),
                            t: 'q'
                        })
                    );
                });
            };
        }
    }) as RemoteFunctions;
}

export function createBirpcGroup<
    RemoteFunctions extends object,
    LocalFunctions extends object
>(
    functions: LocalFunctions,
    channels: ChannelOptions[]
): {
    broadcast: RemoteFunctions;
    clients: RemoteFunctions[];
    functions: LocalFunctions;
    updateChannels: (
        callback?: (channels: ChannelOptions[]) => void
    ) => RemoteFunctions[];
} {
    const state = {
        channels: [...channels],
        clients: [] as RemoteFunctions[]
    };
    const createClients = () => {
        state.clients = state.channels.map((channel) =>
            createBirpc<RemoteFunctions, LocalFunctions>(functions, channel)
        );
    };

    createClients();

    return {
        get broadcast() {
            return new Proxy(
                {},
                {
                    get(_target, property) {
                        return (...args: unknown[]) =>
                            Promise.all(
                                state.clients.map((client) => {
                                    const fn = client[
                                        property as keyof RemoteFunctions
                                    ] as (...callArgs: unknown[]) => unknown;

                                    return fn(...args);
                                })
                            );
                    }
                }
            ) as RemoteFunctions;
        },
        get clients() {
            return state.clients;
        },
        functions,
        updateChannels(callback) {
            callback?.(state.channels);
            createClients();

            return state.clients;
        }
    };
}
