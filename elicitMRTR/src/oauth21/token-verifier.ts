import { createRemoteJWKSet, jwtVerify } from "jose";
import { OAuthError, OAuthErrorCode, type OAuthTokenVerifier } from "@modelcontextprotocol/server";

const domain = process.env.AUTH0_DOMAIN!;
const audience = process.env.AUTH0_AUDIENCE!;
const issuer = `https://${domain}/`; // trailing slash matters
const jwks = createRemoteJWKSet(new URL(`https://${domain}/.well-known/jwks.json`));

export const auth0Verifier: OAuthTokenVerifier = {
    async verifyAccessToken(token) {
        try {
            const { payload } = await jwtVerify(token, jwks, { issuer, audience });

            // Auth0 puts requested scopes in `scope` and role grants in `permissions` (with RBAC on).
            const scopes = [
                ...String(payload.scope ?? "").split(" ").filter(Boolean),
                ...((payload.permissions as string[] | undefined) ?? []),
            ];

            return {
                token,
                clientId: String(payload.azp ?? payload.client_id ?? ""),
                scopes: [...new Set(scopes)],
                expiresAt: payload.exp, // required: the SDK rejects tokens without it
                resource: new URL(audience), // GUESS: may need to be a string, see below
            };
        } catch (error) {
            console.error(
                "Auth0 access token validation failed:",
                error instanceof Error ? error.message : String(error),
            );
            throw new OAuthError(OAuthErrorCode.InvalidToken, "Invalid or expired token"); // GUESS: constructor signature
        }
    },
};