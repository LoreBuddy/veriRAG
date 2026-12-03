export interface AppContext {
    authInfo?: { scopes: string[] };
    http?: { authInfo?: { scopes: string[] } };
}

function scopesFromContext(ctx?: AppContext): string[] | undefined {
    return ctx?.http?.authInfo?.scopes ?? ctx?.authInfo?.scopes;
}

// No token (stdio) => allowed. Token present => must include scope.
export function requireScope(ctx: AppContext | undefined, scope: string): void {
    const scopes = scopesFromContext(ctx);
    if (scopes !== undefined && !scopes.includes(scope)) {
        throw new Error(`Unauthorized: ${scope} scope is missing.`);
    }
}