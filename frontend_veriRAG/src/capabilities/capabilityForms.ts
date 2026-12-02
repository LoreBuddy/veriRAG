import type {
  ManagedHttpToolPayload,
  ManagedSkillPayload,
  SqlAssistantConfigPayload,
} from '@/types/capabilities';

export interface SkillFormDraft {
  description: string;
  instructions: string;
  allowedTools: string[];
  requiredRoles: string;
  requiredSecrets: string;
  enabled: boolean;
}

export interface HttpToolFormDraft {
  description: string;
  group: string;
  endpoint: string;
  method: 'GET' | 'POST';
  inputSchema: string;
  staticHeaders: string;
  secretHeaders: string;
  requiredRoles: string;
  requiresApproval: boolean;
  idempotent: boolean;
  timeoutSeconds: number;
  maxResponseBytes: number;
  enabled: boolean;
}

export interface SqlAssistantFormDraft {
  enabled: boolean;
  dsnSecretName: string;
  expectedRole: string;
  allowedSchemas: string;
  allowedTables: string;
  sensitiveColumns: string;
  statementTimeoutSeconds: number;
  maxRows: number;
  maxResultBytes: number;
  maxEstimatedCost: number;
  maxEstimatedRows: number;
  maxEstimatedBytes: number;
  catalogCacheTtlSeconds: number;
}

export function splitList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/[\n,]/)
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  ];
}

function requiredText(value: string, label: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label}It cannot be empty`);
  return normalized;
}

function boundedNumber(value: number, label: string, minimum: number, maximum: number): number {
  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${label}It must be. ${minimum} Present. ${maximum} Between`);
  }
  return value;
}

function parseJsonRecord(value: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error(`${label}It has to be legal. JSON`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label}It must be. JSON Object`);
  }
  return parsed as Record<string, unknown>;
}

function parseStringRecord(value: string, label: string): Record<string, string> {
  const parsed = parseJsonRecord(value, label);
  for (const [name, item] of Object.entries(parsed)) {
    if (!name.trim() || typeof item !== 'string') {
      throw new Error(`${label}Keys and values must be string`);
    }
  }
  return parsed as Record<string, string>;
}

export function buildManagedSkillPayload(draft: SkillFormDraft): ManagedSkillPayload {
  return {
    description: requiredText(draft.description, 'Skill Description'),
    instructions: requiredText(draft.instructions, 'Skill Command'),
    allowed_tools: [...new Set(draft.allowedTools.map((item) => item.trim()).filter(Boolean))],
    required_roles: splitList(draft.requiredRoles),
    required_secrets: splitList(draft.requiredSecrets),
    enabled: draft.enabled,
  };
}

export function buildManagedHttpToolPayload(draft: HttpToolFormDraft): ManagedHttpToolPayload {
  const endpoint = requiredText(draft.endpoint, 'Endpoint');
  if (!endpoint.toLocaleLowerCase().startsWith('https://')) {
    throw new Error('Endpoint Must use HTTPS');
  }
  return {
    description: requiredText(draft.description, 'Tool Description'),
    group: requiredText(draft.group, 'Tool Group'),
    endpoint,
    method: draft.method,
    input_schema: parseJsonRecord(draft.inputSchema, 'Input Schema'),
    static_headers: parseStringRecord(draft.staticHeaders, 'Static Headers'),
    secret_headers: parseStringRecord(draft.secretHeaders, 'Secret Headers'),
    required_roles: splitList(draft.requiredRoles),
    requires_approval: draft.requiresApproval,
    idempotent: draft.idempotent,
    timeout_seconds: boundedNumber(draft.timeoutSeconds, 'Timeout', 0.001, 120),
    max_response_bytes: Math.trunc(
      boundedNumber(draft.maxResponseBytes, 'Response ceiling', 1024, 8_388_608)
    ),
    enabled: draft.enabled,
  };
}

export function buildSqlAssistantPayload(draft: SqlAssistantFormDraft): SqlAssistantConfigPayload {
  const dsnSecretName = requiredText(draft.dsnSecretName, 'DSN Secret Name');
  if (!/^[A-Z][A-Z0-9_]{0,127}$/.test(dsnSecretName)) {
    throw new Error('DSN Secret Names must be capital letters, numbers and underlined');
  }
  return {
    enabled: draft.enabled,
    dsn_secret_name: dsnSecretName,
    expected_role: draft.expectedRole.trim(),
    allowed_schemas: splitList(draft.allowedSchemas),
    allowed_tables: splitList(draft.allowedTables),
    sensitive_columns: splitList(draft.sensitiveColumns),
    statement_timeout_seconds: boundedNumber(
      draft.statementTimeoutSeconds,
      'SQL Timeout',
      0.001,
      120
    ),
    max_rows: Math.trunc(boundedNumber(draft.maxRows, 'Maximum number of rows', 1, 10_000)),
    max_result_bytes: Math.trunc(boundedNumber(draft.maxResultBytes, 'Result Size', 1024, 16_777_216)),
    max_estimated_cost: boundedNumber(draft.maxEstimatedCost, 'Maximum estimated cost', 0.001, 1_000_000_000),
    max_estimated_rows: Math.trunc(
      boundedNumber(draft.maxEstimatedRows, 'Maximum estimated rows', 1, 1_000_000_000)
    ),
    max_estimated_bytes: Math.trunc(
      boundedNumber(draft.maxEstimatedBytes, 'Maximum estimated bytes', 1024, 1_073_741_824)
    ),
    catalog_cache_ttl_seconds: boundedNumber(
      draft.catalogCacheTtlSeconds,
      'Catalog Cache Time',
      1,
      3600
    ),
  };
}
