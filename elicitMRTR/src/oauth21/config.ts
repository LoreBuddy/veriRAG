const need = (name: string) => {
    const v = process.env[name];
    if (!v) throw new Error(`Missing env var: ${name}`);
    return v;
};

const domain = need("AUTH0_DOMAIN");
const audience = need("AUTH0_AUDIENCE");

export const authConfig = {
    domain,
    audience,
    issuer: `https://${domain}/`,
    jwksUrl: new URL(`https://${domain}/.well-known/jwks.json`),
    mcpUrl: new URL(audience),
};