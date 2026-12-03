import { createRemoteJWKSet, jwtVerify } from "jose";
import "dotenv/config";

const domain = process.env.AUTH0_DOMAIN!;
const audience = process.env.AUTH0_AUDIENCE!;
const clientId = process.env.AUTH0_CLIENT_ID!;
const clientSecret = process.env.AUTH0_CLIENT_SECRET!;

// 1. Get a token from Auth0 (machine-to-machine)
const res = await fetch(`https://${domain}/oauth/token`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    client_id: clientId,
    client_secret: clientSecret,
    audience,
    grant_type: "client_credentials",
  }),
});
const body = await res.json();
if (!res.ok) {
  console.error("TOKEN REQUEST FAILED:", body);
  process.exit(1);
}

// 2. Verify it like the server will
const jwks = createRemoteJWKSet(new URL(`https://${domain}/.well-known/jwks.json`));
const { payload } = await jwtVerify(body.access_token, jwks, {
  issuer: `https://${domain}/`,
  audience,
});

console.log("OK: token verified");
console.log(body.access_token)
console.log("iss:", payload.iss);
console.log("aud:", payload.aud);
console.log("exp:", payload.exp);
console.log("scope:", payload.scope);
console.log("permissions:", payload.permissions);