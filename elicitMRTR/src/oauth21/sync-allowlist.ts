// npx tsx .\src\oauth21\sync-allowlist.ts .\src\oauth21\allowlist.sample.csv
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const actionName = "veriRAG email allowlist data";
const triggerId = "post-login";
type Action = { id?: string; name?: string; code?: string; status?: string; all_changes_deployed?: boolean; installed_integration_id?: string };
type Binding = { id?: string; display_name?: string; action?: { id?: string } };

function csvEmails(csv: string): string[] {
    const [header, ...rows] = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
    if (header?.replace(/^"|"$/g, "").toLowerCase() !== "email") throw new Error('CSV must have an "email" header.');
    const emails = new Set(rows.filter((row) => row.trim()).map((row, i) => {
        const email = row.trim().replace(/^"|"$/g, "").toLowerCase();
        if (email.includes(",") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`Invalid email on line ${i + 2}.`);
        return email;
    }));
    if (!emails.size) throw new Error("The allowlist CSV contains no email addresses.");
    return [...emails];
}

async function main(): Promise<void> {
    const csvPath = process.argv[2];
    if (!csvPath || process.argv.length !== 3) throw new Error("Usage: npx tsx src/oauth21/sync-allowlist.ts <allowlist.csv>");
    const emails = csvEmails(await readFile(resolve(csvPath), "utf8"));
    const domain = process.env.AUTH0_DOMAIN?.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    if (!domain || domain.includes("/")) throw new Error("Set AUTH0_DOMAIN to the Auth0 tenant hostname.");

    const tokenResponse = await fetch(`https://${domain}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            grant_type: "client_credentials",
            client_id: process.env.AUTH0_MGMT_CLIENT_ID,
            client_secret: process.env.AUTH0_MGMT_CLIENT_SECRET,
            audience: `https://${domain}/api/v2/`,
            scope: "read:actions create:actions update:actions",
        }),
        signal: AbortSignal.timeout(15_000),
    });
    if (!tokenResponse.ok) throw new Error(`Auth0 token request failed: ${await tokenResponse.text()}`);
    const { access_token: token } = await tokenResponse.json() as { access_token: string };
    if (!token) throw new Error("Auth0 did not return an access token.");

    const api = async <T>(path: string, method = "GET", body?: unknown): Promise<T> => {
        const response = await fetch(`https://${domain}/api/v2/${path}`, {
            method,
            headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) throw new Error(`Auth0 ${method} ${path} failed: ${await response.text()}`);
        const text = await response.text();
        return (text ? JSON.parse(text) : undefined) as T;
    };

    const clientId = JSON.stringify(process.env.AUTH0_CLIENT_ID);
    const audience = JSON.stringify(process.env.AUTH0_AUDIENCE);
    if (!process.env.AUTH0_CLIENT_ID || !process.env.AUTH0_AUDIENCE) {
        throw new Error("Set AUTH0_CLIENT_ID and AUTH0_AUDIENCE.");
    }
    const code = `const allowlistedEmails = new Set(${JSON.stringify(emails)});
const targetClientId = ${clientId};
const targetAudience = ${audience};

exports.onExecutePostLogin = async (event, api) => {
  if (event.client?.client_id !== targetClientId || event.resource_server?.identifier !== targetAudience) return;
  const email = event.user.email;
  if (typeof email !== "string" || !allowlistedEmails.has(email.trim().toLowerCase())) return;
  api.accessToken.addScope("tickets:read");
  api.accessToken.addScope("tickets:write");
};`;
    const query = new URLSearchParams({ triggerId, actionName, per_page: "100" });
    const { actions = [] } = await api<{ actions?: Action[] }>(`actions/actions?${query}`);
    const matches = actions.filter((item) => item.name === actionName);
    if (matches.length > 1) throw new Error(`Multiple Actions named "${actionName}" exist.`);

    let action = matches[0];
    if (action?.installed_integration_id) throw new Error("The allowlist Action is integration-managed.");
    if (action?.id) {
        if (action.code !== code) await api(`actions/actions/${encodeURIComponent(action.id)}`, "PATCH", { code });
    } else {
        action = await api<Action>("actions/actions", "POST", {
            name: actionName,
            code,
            supported_triggers: [{ id: triggerId, version: "v3" }],
        });
    }
    if (!action.id) throw new Error("Auth0 did not return an Action ID.");

    for (let i = 0; i < 30; i++) {
        action = await api<Action>(`actions/actions/${encodeURIComponent(action.id)}`);
        if (action.status === "built" || action.status === "failed") break;
        await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    if (action.status !== "built") throw new Error("Auth0 Action did not build successfully within 30 seconds.");
    if (!action.all_changes_deployed) await api(`actions/actions/${encodeURIComponent(action.id)}/deploy`, "POST", {});

    const { bindings = [] } = await api<{ bindings?: Binding[] }>(
        `actions/triggers/${triggerId}/bindings?per_page=100`,
    );
    if (!bindings.some((binding) => binding.action?.id === action?.id)) {
        const nextBindings = bindings.map((binding) => {
            if (!binding.id) throw new Error("Auth0 returned a binding without an ID.");
            return {
                ref: { type: "binding_id", value: binding.id },
                ...(binding.display_name ? { display_name: binding.display_name } : {}),
            };
        });
        nextBindings.push({ ref: { type: "action_id", value: action.id } });
        await api(`actions/triggers/${triggerId}/bindings`, "PATCH", { bindings: nextBindings });
    }
    console.log(`Synced ${emails.length} emails and scope grants to Auth0 Action "${actionName}".`);
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
});
