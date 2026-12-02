export interface PublicErrorInfo {
  code: string;
  message: string;
  retryable: boolean;
  category?: string;
  stage?: string;
  provider?: string;
  retryAfterSeconds?: number;
  requestId?: string;
}

type UnknownRecord = Record<string, unknown>;

const CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;

const WEB_ERROR_MESSAGES: Record<string, string> = {
  WEB_SEARCH_UNAVAILABLE: 'The web search request failed, so no results were retrieved.',
  WEB_FETCH_UNAVAILABLE: 'Web page extraction failed, so source content could not be retrieved.',
  WEB_INVALID_SEARCH_RESPONSE: 'The web search service returned an invalid response.',
  WEB_INVALID_EXTRACT_RESPONSE: 'The web content extractor returned an invalid response.',
  WEB_INVALID_CONTENT: 'Web content is invalid and cannot support an answer.',
  WEB_DEADLINE_EXCEEDED: 'This web research run reached its time limit.',
  WEB_RESEARCH_DISABLED: 'Web research is not enabled.',
  WEB_RESEARCH_CLOSED: 'The web research service is unavailable.',
  WEB_RESEARCH_NOT_STARTED: 'The web research service has not started.',
  WEB_RESEARCH_RUNTIME_NOT_CONFIGURED: 'The web research service is not configured.',
  WEB_INVALID_INPUT: 'Invalid web research parameters; revise the query.',
  WEB_INPUT_TOO_LARGE: 'The web research input is too long; narrow the search scope.',
  WEB_OUTPUT_TOO_LARGE: 'The web research results exceed the size limit.',
  WEB_INVALID_EVIDENCE: 'Web evidence is invalid and cannot support an answer.',
  WEB_INVALID_SOURCE_ID: 'Invalid web source identifier.',
  WEB_SOURCE_NOT_FOUND: 'This web source is not available for the current run.',
  WEB_SOURCE_UNKNOWN: 'The answer cited an unknown source from this run.',
  WEB_SOURCE_CONTEXT_CLOSED: 'The web source context for this run is closed.',
  WEB_SOURCE_LIMIT: 'This run reached its web source limit.',
  WEB_SOURCE_INVALID_CONTENT: 'NetworkSourcesThe content is invalid and cannot be used as a basis for an answer',
  WEB_FETCH_BUDGET_EXHAUSTED: 'This run exhausted its web extraction budget; answer using the available results.',
};

const DEFAULT_MESSAGES: Record<string, string> = {
  ...WEB_ERROR_MESSAGES,
  INVALID_REQUEST: 'Invalid request parameters. Check the request and try again.',
  AUTHENTICATION_REQUIRED: 'Your session expired. Please sign in again.',
  PERMISSION_DENIED: 'Your account is not allowed to perform this action.',
  NOT_FOUND: 'The requested resource was not found.',
  CONFLICT: 'The state changed. Refresh and try again.',
  RATE_LIMITED: 'Too many requests. Please try again later.',
  MODEL_RATE_LIMITED: 'The model provider is busy. Please try again later.',
  MODEL_TIMEOUT: 'The model provider timed out. Please try again later.',
  MODEL_UNAVAILABLE: 'The model service is temporarily unavailable.',
  MODEL_CALL_LIMIT_EXCEEDED: 'This run reached the model call limit. Narrow the question and try again.',
  EMBEDDING_UNAVAILABLE: 'The embedding service is temporarily unavailable.',
  VECTOR_STORE_UNAVAILABLE: 'The knowledge retrieval service is temporarily unavailable.',
  RERANK_TIMEOUT: 'The reranking service timed out.',
  RERANK_RATE_LIMITED: 'The reranking service is busy. Please try again later.',
  RERANK_UNAVAILABLE: 'The reranking service is unavailable; original ranking was used.',
  TOOL_TIMEOUT: 'The tool timed out. Please try again.',
  TOOL_UNAVAILABLE: 'The tool service is temporarily unavailable.',
  PROVIDER_TIMEOUT: 'The run deadline was reached; waiting for the provider has stopped.',
  PROVIDER_AUTHENTICATION_FAILED: 'The upstream service is not configured correctly. Contact an administrator.',
  PROVIDER_REQUEST_INVALID: 'The upstream service rejected the request. Contact an administrator.',
  WEB_TOOL_RESULT_CONTEXT_BUDGET_EXCEEDED: 'The search results exceeded the context budget. Narrow the search and try again.',
  CONTEXT_TRIMMED: 'Earlier context was summarized automatically so the run could continue.',
  POLICY_DENIED: 'This action was denied by the safety policy.',
  TOOL_POLICY_DENIED: 'This tool is not available in the current run.',
  TOOL_GUARDRAIL_DENIED: 'This tool call was denied by the safety policy.',
  TOOL_APPROVAL_REQUIRED: 'This tool requires approval before it can run.',
  RUN_CANCELLED: 'Run cancelled',
  REQUEST_CANCELLED: 'Request cancelled',
  REQUEST_TIMEOUT: 'The request timed out. Please try again.',
  NETWORK_UNAVAILABLE: 'Unable to reach the service. Check your connection and try again.',
  STREAM_PROTOCOL_ERROR: 'The service returned an invalid event stream. Refresh and try again.',
  RUN_EXECUTION_FAILED: 'The run failed. Please try again.',
  TOOL_EXECUTION_FAILED: 'The tool failed to execute.',
  INTERNAL_ERROR: 'The service is temporarily unavailable.',
};

const PROVIDER_CODES = new Set([
  'MODEL_RATE_LIMITED',
  'MODEL_TIMEOUT',
  'MODEL_UNAVAILABLE',
  'EMBEDDING_UNAVAILABLE',
  'VECTOR_STORE_UNAVAILABLE',
  'RERANK_TIMEOUT',
  'RERANK_RATE_LIMITED',
  'RERANK_UNAVAILABLE',
  'TOOL_TIMEOUT',
  'TOOL_UNAVAILABLE',
  'PROVIDER_TIMEOUT',
  'PROVIDER_AUTHENTICATION_FAILED',
  'PROVIDER_REQUEST_INVALID',
]);

const FIXED_CLIENT_MESSAGE_CODES = new Set([
  ...Object.keys(WEB_ERROR_MESSAGES),
  'WEB_TOOL_RESULT_CONTEXT_BUDGET_EXCEEDED',
  'CONTEXT_TRIMMED',
  'TOOL_POLICY_DENIED',
  'TOOL_GUARDRAIL_DENIED',
  'TOOL_APPROVAL_REQUIRED',
]);

const RETRYABLE_CODES = new Set([
  'RATE_LIMITED',
  'MODEL_RATE_LIMITED',
  'MODEL_TIMEOUT',
  'MODEL_UNAVAILABLE',
  'EMBEDDING_UNAVAILABLE',
  'VECTOR_STORE_UNAVAILABLE',
  'RERANK_TIMEOUT',
  'RERANK_RATE_LIMITED',
  'RERANK_UNAVAILABLE',
  'TOOL_TIMEOUT',
  'TOOL_UNAVAILABLE',
  'REQUEST_TIMEOUT',
  'NETWORK_UNAVAILABLE',
  'RUN_EXECUTION_FAILED',
  'INTERNAL_ERROR',
]);

function asRecord(value: unknown): UnknownRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function safeString(value: unknown, maxLength = 240): string | undefined {
  if (typeof value !== 'string') return undefined;
  const compact = value.trim();
  return compact ? compact.slice(0, maxLength) : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  return value;
}

export function publicErrorMessage(code: string): string {
  return DEFAULT_MESSAGES[code] || DEFAULT_MESSAGES.INTERNAL_ERROR;
}

export function normalizePublicErrorInfo(
  value: unknown,
  defaults: Partial<PublicErrorInfo> = {}
): PublicErrorInfo {
  const outer = asRecord(value) || {};
  const nested = asRecord(outer.error);
  const source = nested || outer;
  const rawCode = safeString(source.code ?? outer.error_code ?? defaults.code, 64);
  const code = rawCode && CODE_PATTERN.test(rawCode) ? rawCode : 'INTERNAL_ERROR';
  const category = safeString(source.category ?? defaults.category, 64);
  const serverMessage = safeString(source.message ?? defaults.message, 500);
  const message =
    category === 'provider' || PROVIDER_CODES.has(code) || FIXED_CLIENT_MESSAGE_CODES.has(code)
      ? publicErrorMessage(code)
      : serverMessage || publicErrorMessage(code);
  const retryable =
    typeof source.retryable === 'boolean'
      ? source.retryable
      : typeof defaults.retryable === 'boolean'
        ? defaults.retryable
        : RETRYABLE_CODES.has(code);
  const stage = safeString(source.stage ?? defaults.stage, 64);
  const provider = safeString(source.provider ?? defaults.provider, 80);
  const sourceRetryAfterSeconds = optionalNumber(
    source.retry_after ?? source.retry_after_seconds ?? source.retryAfterSeconds
  );
  const defaultRetryAfterSeconds = optionalNumber(defaults.retryAfterSeconds);
  const retryAfterSeconds =
    sourceRetryAfterSeconds === undefined
      ? defaultRetryAfterSeconds
      : defaultRetryAfterSeconds === undefined
        ? sourceRetryAfterSeconds
        : Math.max(sourceRetryAfterSeconds, defaultRetryAfterSeconds);
  const requestId = safeString(source.request_id ?? source.requestId ?? defaults.requestId, 120);

  return {
    code,
    message,
    retryable,
    ...(category ? { category } : {}),
    ...(stage ? { stage } : {}),
    ...(provider ? { provider } : {}),
    ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    ...(requestId ? { requestId } : {}),
  };
}
