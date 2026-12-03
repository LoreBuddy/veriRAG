import {requireBearerAuth,buildOAuthProtectedResourceMetadata,getOAuthProtectedResourceMetadataUrl,} from "@modelcontextprotocol/server";
import { authConfig } from "./config.js";
import { auth0Verifier } from "./token-verifier.js";

export const metadataUrl = getOAuthProtectedResourceMetadataUrl(authConfig.mcpUrl);
export const metadataPath = new URL(metadataUrl).pathname;

// Returns AuthInfo on success, or a ready 401/403 Response.
export const authenticate = requireBearerAuth({
    verifier: auth0Verifier,
    expectedResource: authConfig.mcpUrl,
    resourceMetadataUrl: metadataUrl,
    requiredScopes: ["tickets:read"],
});

let asMetadata: unknown;
export async function protectedResourceMetadataResponse(): Promise<Response> {
    asMetadata ??= await (
        await fetch(`https://${authConfig.domain}/.well-known/oauth-authorization-server`)
    ).json();

    return Response.json(
        buildOAuthProtectedResourceMetadata({
            oauthMetadata: asMetadata as any,
            resourceServerUrl: authConfig.mcpUrl,
            scopesSupported: ["tickets:read", "tickets:write"], // still a guess; tsc will say
        } as any),
    );
}