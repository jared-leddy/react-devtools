export interface ClientRouteEnvironment {
    transport: 'extension' | 'iframe' | 'standalone' | 'vite';
}

let currentEnvironment: ClientRouteEnvironment = { transport: 'standalone' };

/** Records how the client reaches the page; the hosts call it before mounting. */
export function setClientRouteEnvironment(
    environment: Partial<ClientRouteEnvironment>
): void {
    currentEnvironment = { ...currentEnvironment, ...environment };
}

export function getClientRouteEnvironment(): ClientRouteEnvironment {
    return currentEnvironment;
}
