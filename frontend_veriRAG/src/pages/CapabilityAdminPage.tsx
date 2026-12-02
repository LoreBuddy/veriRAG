import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  buildManagedHttpToolPayload,
  buildManagedSkillPayload,
  buildSqlAssistantPayload,
  type HttpToolFormDraft,
  type SkillFormDraft,
  type SqlAssistantFormDraft,
} from '@/capabilities/capabilityForms';
import {
  createManagedSkill,
  createManagedTool,
  deleteManagedSkill,
  deleteManagedTool,
  getCapabilityControlPlane,
  updateManagedSkill,
  updateManagedTool,
  updateSqlAssistantConfig,
  updateWebResearchConfig,
} from '@/capabilities/capabilityClient';
import type {
  CapabilityControlPlane,
  ManagedHttpTool,
  ManagedSkill,
  SqlAssistantConfig,
} from '@/types/capabilities';
import './css/capability-admin-page.css';

interface CapabilityAdminPageProps {
  onWebResearchUpdated: () => Promise<void>;
}

const initialSkillDraft = (): SkillFormDraft => ({
  description: '',
  instructions: '# Workflow\n\nDescriptionObjectives, steps, borders and export requirements。',
  allowedTools: [],
  requiredRoles: '',
  requiredSecrets: '',
  enabled: true,
});

const initialToolDraft = (): HttpToolFormDraft => ({
  description: '',
  group: 'custom-http',
  endpoint: '',
  method: 'POST',
  inputSchema: JSON.stringify(
    {
      type: 'object',
      properties: { query: { type: 'string', minLength: 1 } },
      required: ['query'],
      additionalProperties: false,
    },
    null,
    2
  ),
  staticHeaders: '{}',
  secretHeaders: '{}',
  requiredRoles: '',
  requiresApproval: false,
  idempotent: true,
  timeoutSeconds: 20,
  maxResponseBytes: 262_144,
  enabled: true,
});

const initialSqlDraft = (): SqlAssistantFormDraft => ({
  enabled: false,
  dsnSecretName: 'SQL_ASSISTANT_DSN',
  expectedRole: '',
  allowedSchemas: '',
  allowedTables: '',
  sensitiveColumns: '',
  statementTimeoutSeconds: 10,
  maxRows: 200,
  maxResultBytes: 262_144,
  maxEstimatedCost: 100_000,
  maxEstimatedRows: 100_000,
  maxEstimatedBytes: 8_388_608,
  catalogCacheTtlSeconds: 300,
});

function sqlDraftFromConfig(config: SqlAssistantConfig): SqlAssistantFormDraft {
  return {
    enabled: config.enabled,
    dsnSecretName: config.dsn_secret_name,
    expectedRole: config.expected_role,
    allowedSchemas: config.allowed_schemas.join('\n'),
    allowedTables: config.allowed_tables.join('\n'),
    sensitiveColumns: config.sensitive_columns.join('\n'),
    statementTimeoutSeconds: config.statement_timeout_seconds,
    maxRows: config.max_rows,
    maxResultBytes: config.max_result_bytes,
    maxEstimatedCost: config.max_estimated_cost,
    maxEstimatedRows: config.max_estimated_rows,
    maxEstimatedBytes: config.max_estimated_bytes,
    catalogCacheTtlSeconds: config.catalog_cache_ttl_seconds,
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export default function CapabilityAdminPage({ onWebResearchUpdated }: CapabilityAdminPageProps) {
  const [controlPlane, setControlPlane] = useState<CapabilityControlPlane | null>(null);
  const [Loading , setLoading ] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sqlDraft, setSqlDraft] = useState<SqlAssistantFormDraft>(initialSqlDraft);
  const [sqlFormError, setSqlFormError] = useState('');
  const [modal, setModal] = useState<'skill' | 'tool' | null>(null);
  const [editingSkill, setEditingSkill] = useState<ManagedSkill | null>(null);
  const [skillName, setSkillName] = useState('');
  const [skillDraft, setSkillDraft] = useState<SkillFormDraft>(initialSkillDraft);
  const [skillFormError, setSkillFormError] = useState('');
  const [editingTool, setEditingTool] = useState<ManagedHttpTool | null>(null);
  const [toolName, setToolName] = useState('');
  const [toolDraft, setToolDraft] = useState<HttpToolFormDraft>(initialToolDraft);
  const [toolFormError, setToolFormError] = useState('');

  const loadControlPlane = useCallback(async (): Promise<boolean> => {
    setLoading (true);
    setError('');
    try {
      const current = await getCapabilityControlPlane();
      setControlPlane(current);
      setSqlDraft(sqlDraftFromConfig(current.sql_assistant));
      return true;
    } catch (reason: unknown) {
      setError(errorMessage(reason, 'Capability controlFailed to load。'));
      return false;
    } finally {
      setLoading (false);
    }
  }, []);

  useEffect(() => {
    void loadControlPlane();
  }, [loadControlPlane]);

  const selectableTools = useMemo(() => {
    if (!controlPlane) return [];
    return [
      ...controlPlane.builtin_tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        kind: 'built-in',
        enabled: true,
      })),
      ...controlPlane.custom_tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        kind: 'Custom',
        enabled: tool.enabled,
      })),
    ].sort((left, right) => left.name.localeCompare(right.name));
  }, [controlPlane]);

  const enabledSkillCount = controlPlane?.skills.filter((skill) => skill.enabled).length ?? 0;
  const customSkillCount =
    controlPlane?.skills.filter((skill) => skill.source === 'custom').length ?? 0;
  const enabledToolCount = controlPlane?.custom_tools.filter((tool) => tool.enabled).length ?? 0;

  async function mutate(
    operation: () => Promise<CapabilityControlPlane>,
    successNotice: string
  ): Promise<CapabilityControlPlane | null> {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await operation();
      setControlPlane(updated);
      setNotice(successNotice);
      return updated;
    } catch (reason: unknown) {
      setError(errorMessage(reason, 'SaveCapacity ConfigurationFailed。'));
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function toggleWebResearch() {
    if (!controlPlane) return;
    const enabled = !controlPlane.web_research.enabled;
    const updated = await mutate(
      () => updateWebResearchConfig(enabled),
      `Tavily Keyless Web Research Already${enabled ? 'Enabled' : 'Disable'}`
    );
    if (!updated) return;
    try {
      await onWebResearchUpdated();
    } catch (reason: unknown) {
      setError(errorMessage(reason, 'Web ResearchStatusRefreshFailed。'));
    }
  }

  async function saveSqlAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSqlFormError('');
    try {
      const payload = buildSqlAssistantPayload(sqlDraft);
      const updated = await mutate(
        () => updateSqlAssistantConfig(payload),
        'SQL Assistant ConfiguredSave'
      );
      if (updated) setSqlDraft(sqlDraftFromConfig(updated.sql_assistant));
    } catch (reason: unknown) {
      setSqlFormError(errorMessage(reason, 'SQL Assistant Configure Invalid'));
    }
  }

  function openCreateSkill() {
    setEditingSkill(null);
    setSkillName('');
    setSkillDraft(initialSkillDraft());
    setSkillFormError('');
    setModal('skill');
  }

  function openEditSkill(skill: ManagedSkill) {
    setEditingSkill(skill);
    setSkillName(skill.name);
    setSkillDraft({
      description: skill.description,
      instructions: skill.instructions,
      allowedTools: [...skill.allowed_tools],
      requiredRoles: skill.required_roles.join('\n'),
      requiredSecrets: skill.required_secrets.join('\n'),
      enabled: skill.enabled,
    });
    setSkillFormError('');
    setModal('skill');
  }

  function closeModal() {
    if (saving) return;
    setModal(null);
    setEditingSkill(null);
    setEditingTool(null);
    setSkillFormError('');
    setToolFormError('');
  }

  async function saveSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSkillFormError('');
    const name = skillName.trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
      setSkillFormError('Skill nameYou have to use lowercase kebab-case');
      return;
    }
    try {
      const payload = buildManagedSkillPayload(skillDraft);
      const updated = editingSkill
        ? await mutate(() => updateManagedSkill(name, payload), `Updated Skill「${name}」`)
        : await mutate(() => createManagedSkill({ name, ...payload }), `AlreadyCreate Skill「${name}」`);
      if (updated) closeModal();
    } catch (reason: unknown) {
      setSkillFormError(errorMessage(reason, 'Skill Configure Invalid'));
    }
  }

  async function removeSkill(skill: ManagedSkill) {
    if (!window.confirm(`ConfirmDeleteCustom Skill「${skill.name}」You think so?？`)) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await deleteManagedSkill(skill.name);
      if (await loadControlPlane()) setNotice(`AlreadyDelete Skill「${skill.name}」`);
    } catch (reason: unknown) {
      setError(errorMessage(reason, 'Delete Skill Failed。'));
    } finally {
      setSaving(false);
    }
  }

  function openCreateTool() {
    setEditingTool(null);
    setToolName('');
    setToolDraft(initialToolDraft());
    setToolFormError('');
    setModal('tool');
  }

  function openEditTool(tool: ManagedHttpTool) {
    setEditingTool(tool);
    setToolName(tool.name);
    setToolDraft({
      description: tool.description,
      group: tool.group,
      endpoint: tool.endpoint,
      method: tool.method,
      inputSchema: JSON.stringify(tool.input_schema, null, 2),
      staticHeaders: JSON.stringify(tool.static_headers, null, 2),
      secretHeaders: JSON.stringify(tool.secret_headers, null, 2),
      requiredRoles: tool.required_roles.join('\n'),
      requiresApproval: tool.requires_approval,
      idempotent: tool.idempotent,
      timeoutSeconds: tool.timeout_seconds,
      maxResponseBytes: tool.max_response_bytes,
      enabled: tool.enabled,
    });
    setToolFormError('');
    setModal('tool');
  }

  async function saveTool(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setToolFormError('');
    const name = toolName.trim();
    if (!/^[a-z][a-z0-9_.-]*$/.test(name)) {
      setToolFormError('Tool nameIt must start with lowercase letters and contain only lowercase letters, numbers, dots, underlineds or hyphens');
      return;
    }
    try {
      const payload = buildManagedHttpToolPayload(toolDraft);
      const updated = editingTool
        ? await mutate(() => updateManagedTool(name, payload), `Updated Tool「${name}」`)
        : await mutate(() => createManagedTool({ name, ...payload }), `AlreadyCreate Tool「${name}」`);
      if (updated) closeModal();
    } catch (reason: unknown) {
      setToolFormError(errorMessage(reason, 'Tool Configure Invalid'));
    }
  }

  async function removeTool(tool: ManagedHttpTool) {
    if (!window.confirm(`ConfirmDeleteCustom Tool「${tool.name}」You think so?？`)) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await deleteManagedTool(tool.name);
      if (await loadControlPlane()) setNotice(`AlreadyDelete Tool「${tool.name}」`);
    } catch (reason: unknown) {
      setError(errorMessage(reason, 'Delete Tool Failed。'));
    } finally {
      setSaving(false);
    }
  }

  if (Loading && !controlPlane) {
    return (
      <div className="capability-admin-page" role="status">
        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
        Reading capability control face…
      </div>
    );
  }

  return (
    <div className="capability-admin-page">
      <header className="capability-admin-header">
        <div>
          <span className="panel-eyebrow">Capability control plane</span>
          <h1>Skill with Tool Management</h1>
          <p>Configure built-in and custom Skill、Limited HTTPS Tool，and SQL Assistant & NetpageRetrieval。</p>
        </div>
        <div className="capability-admin-actions">
          <button
            type="button"
            className="secondary-button"
            disabled={Loading }
            onClick={() => void loadControlPlane()}
          >
            <i className={`fa-solid fa-rotate${Loading ? ' fa-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <button type="button" className="btn-primary" onClick={openCreateSkill}>
            <i className="fa-solid fa-plus" aria-hidden="true" />
            New skill
          </button>
          <button type="button" className="btn-primary is-lilac" onClick={openCreateTool}>
            <i className="fa-solid fa-plug" aria-hidden="true" />
            New tool
          </button>
        </div>
      </header>

      {error && (
        <div className="operation-notice is-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void loadControlPlane()}>
            Retry
          </button>
        </div>
      )}
      {notice && (
        <div className="operation-notice" role="status">
          <span>{notice}</span>
          <button type="button" aria-label="CloseHint" onClick={() => setNotice('')}>
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>
      )}

      {controlPlane && (
        <>
          <section className="capability-summary-grid" aria-label="Capability control summary">
            <article>
              <span className="summary-icon is-mint">
                <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
              </span>
              <div>
                <small>Skills</small>
                <strong>{controlPlane.skills.length} individual</strong>
                <p>
                  {enabledSkillCount} NumbersEnabled，Organisation {customSkillCount} Custom Skill。
                </p>
              </div>
            </article>
            <article>
              <span className="summary-icon is-lilac">
                <i className="fa-solid fa-plug-circle-bolt" aria-hidden="true" />
              </span>
              <div>
                <small>Custom Tools</small>
                <strong>{controlPlane.custom_tools.length} individual</strong>
                <p>{enabledToolCount} NumbersEnabled；Allow only fixed public HTTPS JSON Endpoint。</p>
              </div>
            </article>
          </section>

          <section className="capability-provider-grid">
            <article className="capability-provider-card">
              <div className="capability-provider-heading">
                <span className="provider-icon">
                  <i className="fa-solid fa-globe" aria-hidden="true" />
                </span>
                <div>
                  <span className="panel-eyebrow">Web research</span>
                  <h2>Tavily Keyless</h2>
                </div>
                <span
                  className={`status-pill${controlPlane.web_research.enabled ? ' is-enabled' : ' is-disabled'}`}
                >
                  {controlPlane.web_research.enabled ? 'AlreadyEnabled' : 'Disabled'}
                </span>
              </div>
              <p>
                Use <code>X-Tavily-Access-Mode: keyless</code>，No API key required。The search is still going through. DNS
                Pin、SSRF、Timeout Border with Response Size。
              </p>
              <button
                type="button"
                className="btn-primary web-research-action"
                aria-pressed={controlPlane.web_research.enabled}
                disabled={saving}
                onClick={() => void toggleWebResearch()}
              >
                {saving && <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />}
                {controlPlane.web_research.enabled ? 'DisableWeb Research' : 'Enable Web Research'}
              </button>
              <div className="provider-meta">
                <span>
                  <i className="fa-solid fa-key" aria-hidden="true" /> None API Key
                </span>
                <span>
                  <i className="fa-solid fa-shield-halved" aria-hidden="true" /> Public HTTPS only
                </span>
              </div>
            </article>
            <article className="capability-provider-card">
              <div className="capability-provider-heading">
                <span className="provider-icon is-lilac">
                  <i className="fa-solid fa-database" aria-hidden="true" />
                </span>
                <div>
                  <span className="panel-eyebrow">Private data</span>
                  <h2>SQL Assistant</h2>
                </div>
                <span
                  className={`status-pill${controlPlane.sql_assistant.enabled ? ' is-enabled' : ' is-disabled'}`}
                >
                  {controlPlane.sql_assistant.enabled ? 'AlreadyEnabled' : 'Disabled'}
                </span>
              </div>
              <p>DSN Do not write to a database orBackfrontend;hereonlySaveService-end environment variable name and read-only policy。</p>
              <div className="provider-meta">
                <span>
                  <i className="fa-solid fa-vault" aria-hidden="true" />
                  {controlPlane.sql_assistant.dsn_secret_name}
                </span>
                <span className={controlPlane.sql_assistant.dsn_configured ? '' : 'is-danger'}>
                  <i className="fa-solid fa-circle" aria-hidden="true" />
                  {controlPlane.sql_assistant.dsn_configured ? 'Secret Configured' : 'Secret Unconfigured'}
                </span>
              </div>
            </article>
          </section>

          <section className="capability-admin-section">
            <header>
              <span className="panel-eyebrow">SQL policy</span>
              <h2>SQL Assistant Configure</h2>
              <p>Configure independent read-only references、Schema/Table White List, Sensitive Columns and Query Budget。</p>
            </header>
            <form
              className="capability-sql-form"
              onSubmit={(event) => void saveSqlAssistant(event)}
            >
              <div className="capability-form-grid">
                <label className="capability-toggle-field capability-wide-field">
                  <input
                    checked={sqlDraft.enabled}
                    onChange={(event) =>
                      setSqlDraft((current) => ({ ...current, enabled: event.target.checked }))
                    }
                    type="checkbox"
                  />
                  <span>
                    <strong>Enable SQL Assistant</strong>
                    <small>The required secrets must be configured in the API/worker environment before enabling.</small>
                  </span>
                </label>
                <label className="capability-form-field">
                  <span>DSN Secret Name</span>
                  <input
                    value={sqlDraft.dsnSecretName}
                    onChange={(event) =>
                      setSqlDraft((current) => ({ ...current, dsnSecretName: event.target.value }))
                    }
                    maxLength={128}
                    placeholder="SQL_ASSISTANT_DSN"
                    autoComplete="off"
                  />
                  <small>For example: ANALYTICS_READER_DSN；Frontend Never Receives DSN Value。</small>
                </label>
                <label className="capability-form-field">
                  <span>Expected database role</span>
                  <input
                    value={sqlDraft.expectedRole}
                    onChange={(event) =>
                      setSqlDraft((current) => ({ ...current, expectedRole: event.target.value }))
                    }
                    maxLength={63}
                    placeholder="analytics_reader"
                    autoComplete="off"
                  />
                  <small>For validation DSN username Consistency with an independent read-only role。</small>
                </label>
                <label className="capability-form-field">
                  <span>Allowed Schemas</span>
                  <textarea
                    value={sqlDraft.allowedSchemas}
                    onChange={(event) =>
                      setSqlDraft((current) => ({ ...current, allowedSchemas: event.target.value }))
                    }
                    rows={4}
                    placeholder={'analytics\nreporting'}
                  />
                  <small>Comma orNew lineSeparate。</small>
                </label>
                <label className="capability-form-field">
                  <span>Allowed Tables</span>
                  <textarea
                    value={sqlDraft.allowedTables}
                    onChange={(event) =>
                      setSqlDraft((current) => ({ ...current, allowedTables: event.target.value }))
                    }
                    rows={4}
                    placeholder={'analytics.orders\nanalytics.customers'}
                  />
                  <small>Use schema.table；It is still allowed when it is empty. Schema Limits。</small>
                </label>
                <label className="capability-form-field capability-wide-field">
                  <span>Sensitive Columns</span>
                  <textarea
                    value={sqlDraft.sensitiveColumns}
                    onChange={(event) =>
                      setSqlDraft((current) => ({
                        ...current,
                        sensitiveColumns: event.target.value,
                      }))
                    }
                    rows={3}
                    placeholder={'analytics.customers.phone\nanalytics.customers.email'}
                  />
                  <small>These columns will be rejected by the policy layer.。</small>
                </label>
              </div>

              <details className="capability-advanced-settings">
                <summary>Query and Results Budgeting</summary>
                <div className="capability-form-grid">
                  {(
                    [
                      ['statementTimeoutSeconds', 'Statement Timeout（sec）', 0.001, 120, 'any'],
                      ['maxRows', 'MaxBackLines', 1, 10_000, 1],
                      ['maxResultBytes', 'Maximum result bytes', 1024, 16_777_216, 1024],
                      ['maxEstimatedCost', 'Maximum estimate Cost', 0.001, 1_000_000_000, 'any'],
                      ['maxEstimatedRows', 'Maximum estimated rows', 1, 1_000_000_000, 1],
                      ['maxEstimatedBytes', 'Maximum estimated bytes', 1024, 1_073_741_824, 1024],
                      ['catalogCacheTtlSeconds', 'Catalog Cache TTL（sec）', 1, 3600, 1],
                    ] as const
                  ).map(([key, label, min, max, step]) => (
                    <label className="capability-form-field" key={key}>
                      <span>{label}</span>
                      <input
                        type="number"
                        min={min}
                        max={max}
                        step={step}
                        value={sqlDraft[key]}
                        onChange={(event) =>
                          setSqlDraft((current) => ({
                            ...current,
                            [key]: Number(event.target.value),
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
              </details>

              {sqlFormError && <p className="capability-form-error">{sqlFormError}</p>}
              <footer className="capability-form-footer">
                <span>SaveApply to the current immediately after Runtime。</span>
                <button type="submit" className="btn-primary" disabled={saving}>
                  <i
                    className={saving ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-floppy-disk'}
                    aria-hidden="true"
                  />
                  Save SQL configuration
                </button>
              </footer>
            </form>
          </section>

          <section className="capability-admin-section">
            <header className="capability-section-heading">
              <div>
                <span className="panel-eyebrow">Skill registry</span>
                <h2>Skills</h2>
                <p>built-in Skill Yeah.Editor disable; custom Skill It is okay.Delete。</p>
              </div>
              <button type="button" className="secondary-button" onClick={openCreateSkill}>
                <i className="fa-solid fa-plus" aria-hidden="true" />
                New Custom Skill
              </button>
            </header>
            <div className="capability-table-wrap">
              <table className="capability-admin-table">
                <thead>
                  <tr>
                    <th>Skill</th>
                    <th>Allowed Tools</th>
                    <th>Request for a visit</th>
                    <th>Status</th>
                    <th>Operation</th>
                  </tr>
                </thead>
                <tbody>
                  {controlPlane.skills.map((skill) => (
                    <tr key={skill.name}>
                      <td>
                        <strong>{skill.name}</strong>
                        <small>
                          {skill.source === 'builtin' ? 'built-in' : 'Custom'} · v{skill.version}
                        </small>
                        <p>{skill.description}</p>
                      </td>
                      <td>
                        {skill.allowed_tools.length ? skill.allowed_tools.join(', ') : 'None Tool'}
                      </td>
                      <td>
                        {skill.required_roles.length > 0 && (
                          <span>Role: {skill.required_roles.join(', ')}</span>
                        )}
                        {skill.required_secrets.length > 0 && (
                          <span>Secret: {skill.required_secrets.join(', ')}</span>
                        )}
                        {!skill.required_roles.length && !skill.required_secrets.length && (
                          <span>No additional request</span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`status-pill${skill.enabled ? ' is-enabled' : ' is-disabled'}`}
                        >
                          {skill.enabled ? 'AlreadyEnabled' : 'Disabled'}
                        </span>
                      </td>
                      <td>
                        <div className="capability-row-actions">
                          <button
                            type="button"
                            aria-label={`Edit ${skill.name}`}
                            onClick={() => openEditSkill(skill)}
                          >
                            <i className="fa-regular fa-pen-to-square" aria-hidden="true" />
                          </button>
                          {skill.source === 'custom' && (
                            <button
                              type="button"
                              className="is-danger"
                              aria-label={`Delete ${skill.name}`}
                              disabled={saving}
                              onClick={() => void removeSkill(skill)}
                            >
                              <i className="fa-regular fa-trash-can" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="capability-admin-section">
            <header className="capability-section-heading">
              <div>
                <span className="panel-eyebrow">Declarative integrations</span>
                <h2>Custom HTTPS tools</h2>
                <p>Support GET/POST JSON、JSON Schema、Static Header Environment Secret Header References。</p>
              </div>
              <button type="button" className="secondary-button" onClick={openCreateTool}>
                <i className="fa-solid fa-plus" aria-hidden="true" />
                New Custom Tool
              </button>
            </header>
            {!controlPlane.custom_tools.length ? (
              <div className="capability-empty-tools">
                <i className="fa-solid fa-plug-circle-plus" aria-hidden="true" />
                <strong>Not yet defined Tool</strong>
                <p>CreateA fixed public HTTPS JSON Endpoint，Then we tie it to a custom. Skill。</p>
                <button type="button" className="btn-primary" onClick={openCreateTool}>
                  CreatePageOne. Tool
                </button>
              </div>
            ) : (
              <div className="capability-table-wrap">
                <table className="capability-admin-table">
                  <thead>
                    <tr>
                      <th>Tool</th>
                      <th>Endpoint</th>
                      <th>Policy</th>
                      <th>Status</th>
                      <th>Operation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {controlPlane.custom_tools.map((tool) => (
                      <tr key={tool.name}>
                        <td>
                          <strong>{tool.name}</strong>
                          <small>
                            {tool.group} · v{tool.version}
                          </small>
                          <p>{tool.description}</p>
                        </td>
                        <td>
                          <span className="method-chip">{tool.method}</span>
                          <code className="endpoint-code">{tool.endpoint}</code>
                        </td>
                        <td>
                          <span>
                            {tool.timeout_seconds}s · {formatBytes(tool.max_response_bytes)}
                          </span>
                          {tool.requires_approval && <span>Need manual approval</span>}
                          {tool.required_roles.length > 0 && (
                            <span>Role: {tool.required_roles.join(', ')}</span>
                          )}
                          {Object.keys(tool.secret_headers).length > 0 && (
                            <span>{Object.keys(tool.secret_headers).length} individual Secret Header</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`status-pill${tool.enabled ? ' is-enabled' : ' is-disabled'}`}
                          >
                            {tool.enabled ? 'AlreadyEnabled' : 'Disabled'}
                          </span>
                        </td>
                        <td>
                          <div className="capability-row-actions">
                            <button
                              type="button"
                              aria-label={`Edit ${tool.name}`}
                              onClick={() => openEditTool(tool)}
                            >
                              <i className="fa-regular fa-pen-to-square" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="is-danger"
                              aria-label={`Delete ${tool.name}`}
                              disabled={saving}
                              onClick={() => void removeTool(tool)}
                            >
                              <i className="fa-regular fa-trash-can" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {modal === 'skill' && (
        <div
          className="capability-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            className="capability-admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="skill-form-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape') closeModal();
            }}
          >
            <header>
              <div>
                <span className="panel-eyebrow">
                  {editingSkill ? 'Edit skill' : 'Create skill'}
                </span>
                <h2 id="skill-form-title">
                  {editingSkill ? `Edit ${editingSkill.name}` : 'New Custom Skill'}
                </h2>
                <p>Skill SaveCommands and permitted use Tool；SaveEffective immediately thereafter。</p>
              </div>
              <button type="button" aria-label="Close" onClick={closeModal}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </header>
            <form onSubmit={(event) => void saveSkill(event)}>
              <div className="capability-form-grid">
                <label className="capability-form-field capability-wide-field">
                  <span>Skill name</span>
                  <input
                    value={skillName}
                    onChange={(event) => setSkillName(event.target.value)}
                    maxLength={64}
                    pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                    placeholder="release-research"
                    disabled={Boolean(editingSkill)}
                    autoComplete="off"
                  />
                  <small>Lowercase kebab-case；CreateThen you cannot change your name.。</small>
                </label>
                <label className="capability-form-field capability-wide-field">
                  <span>Description</span>
                  <input
                    value={skillDraft.description}
                    onChange={(event) =>
                      setSkillDraft((current) => ({ ...current, description: event.target.value }))
                    }
                    maxLength={500}
                    placeholder="Which means this. Skill When to use"
                  />
                </label>
                <label className="capability-form-field capability-wide-field">
                  <span>Skill Command</span>
                  <textarea
                    value={skillDraft.instructions}
                    onChange={(event) =>
                      setSkillDraft((current) => ({ ...current, instructions: event.target.value }))
                    }
                    rows={10}
                    placeholder={'# Workflow\nDescriptionObjectives, steps, borders and export requirements。'}
                  />
                </label>
                <label className="capability-form-field">
                  <span>Required Roles</span>
                  <input
                    value={skillDraft.requiredRoles}
                    onChange={(event) =>
                      setSkillDraft((current) => ({
                        ...current,
                        requiredRoles: event.target.value,
                      }))
                    }
                    placeholder="admin"
                  />
                  <small>Comma orNew lineSeparate。</small>
                </label>
                <label className="capability-form-field">
                  <span>Required Secrets</span>
                  <input
                    value={skillDraft.requiredSecrets}
                    onChange={(event) =>
                      setSkillDraft((current) => ({
                        ...current,
                        requiredSecrets: event.target.value,
                      }))
                    }
                    placeholder="OPTIONAL_SECRET_NAME"
                  />
                  <small>Only name of environment variable, not Secret Value。</small>
                </label>
              </div>
              <fieldset className="capability-tool-picker">
                <legend>Allowed Tools</legend>
                {selectableTools.map((tool) => (
                  <label key={tool.name}>
                    <input
                      type="checkbox"
                      checked={skillDraft.allowedTools.includes(tool.name)}
                      onChange={(event) =>
                        setSkillDraft((current) => ({
                          ...current,
                          allowedTools: event.target.checked
                            ? [...current.allowedTools, tool.name]
                            : current.allowedTools.filter((name) => name !== tool.name),
                        }))
                      }
                    />
                    <span>
                      <strong>{tool.name}</strong>
                      <small>
                        {tool.kind} · {tool.description}
                      </small>
                    </span>
                    {!tool.enabled && <em>Disabled</em>}
                  </label>
                ))}
              </fieldset>
              <label className="capability-toggle-field">
                <input
                  aria-label="Enable skill"
                  type="checkbox"
                  checked={skillDraft.enabled}
                  onChange={(event) =>
                    setSkillDraft((current) => ({ ...current, enabled: event.target.checked }))
                  }
                />
                <span>
                  <strong>Enable skill</strong>
                  <small>SaveImmediately afterEnabledOr disable。</small>
                </span>
              </label>
              {skillFormError && <p className="capability-form-error">{skillFormError}</p>}
              <footer>
                <button type="button" className="secondary-button" onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  <i
                    className={saving ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-floppy-disk'}
                    aria-hidden="true"
                  />
                  Save skill
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {modal === 'tool' && (
        <div
          className="capability-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            className="capability-admin-modal is-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tool-form-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape') closeModal();
            }}
          >
            <header>
              <div>
                <span className="panel-eyebrow">{editingTool ? 'Edit tool' : 'Create tool'}</span>
                <h2 id="tool-form-title">
                  {editingTool ? `Edit ${editingTool.name}` : 'New Custom HTTPS Tool'}
                </h2>
                <p>
                  Only pro-declaration public HTTPS JSON Call, do not execute upload Python、Shell or any service-end code。
                </p>
              </div>
              <button type="button" aria-label="Close" onClick={closeModal}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </header>
            <form onSubmit={(event) => void saveTool(event)}>
              <div className="capability-form-grid">
                <label className="capability-form-field">
                  <span>Tool name</span>
                  <input
                    value={toolName}
                    onChange={(event) => setToolName(event.target.value)}
                    maxLength={128}
                    pattern="[a-z][a-z0-9_.-]*"
                    placeholder="release_lookup"
                    disabled={Boolean(editingTool)}
                    autoComplete="off"
                  />
                  <small>CreateIt cannot be changed and it cannot cover the interior. Tool。</small>
                </label>
                <label className="capability-form-field">
                  <span>Group</span>
                  <input
                    value={toolDraft.group}
                    onChange={(event) =>
                      setToolDraft((current) => ({ ...current, group: event.target.value }))
                    }
                    maxLength={128}
                    placeholder="custom-http"
                  />
                </label>
                <label className="capability-form-field capability-wide-field">
                  <span>Description</span>
                  <input
                    value={toolDraft.description}
                    onChange={(event) =>
                      setToolDraft((current) => ({ ...current, description: event.target.value }))
                    }
                    maxLength={1000}
                    placeholder="Annotations Tool Usees andBackContents"
                  />
                </label>
                <label className="capability-form-field capability-wide-field">
                  <span>Fixed HTTPS endpoint</span>
                  <input
                    type="url"
                    value={toolDraft.endpoint}
                    onChange={(event) =>
                      setToolDraft((current) => ({ ...current, endpoint: event.target.value }))
                    }
                    maxLength={2048}
                    placeholder="https://api.example-service.com/v1/search"
                  />
                  <small>It has to be public. FQDN Or global. IP；Prohibition of evidence、Fragment、Private Internet and Special Purpose Address。</small>
                </label>
                <label className="capability-form-field">
                  <span>Method</span>
                  <select
                    value={toolDraft.method}
                    onChange={(event) =>
                      setToolDraft((current) => ({
                        ...current,
                        method: event.target.value as 'GET' | 'POST',
                      }))
                    }
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                  </select>
                </label>
                <label className="capability-form-field capability-wide-field">
                  <span>Input JSON Schema</span>
                  <textarea
                    value={toolDraft.inputSchema}
                    onChange={(event) =>
                      setToolDraft((current) => ({ ...current, inputSchema: event.target.value }))
                    }
                    rows={10}
                    spellCheck={false}
                  />
                </label>
                <label className="capability-form-field">
                  <span>Static Headers（JSON）</span>
                  <textarea
                    value={toolDraft.staticHeaders}
                    onChange={(event) =>
                      setToolDraft((current) => ({ ...current, staticHeaders: event.target.value }))
                    }
                    rows={5}
                    spellCheck={false}
                    placeholder='{"X-Client":"veriRAG"}'
                  />
                  <small>Authorization、X-API-Key Waiting for sensitivity. Header Must Use Right Secret References。</small>
                </label>
                <label className="capability-form-field">
                  <span>Secret Headers（JSON）</span>
                  <textarea
                    value={toolDraft.secretHeaders}
                    onChange={(event) =>
                      setToolDraft((current) => ({ ...current, secretHeaders: event.target.value }))
                    }
                    rows={5}
                    spellCheck={false}
                    placeholder='{"Authorization":"RELEASE_API_TOKEN"}'
                  />
                  <small>Value is the name of the environment variable, real Secret No access to control.。</small>
                </label>
                <label className="capability-form-field">
                  <span>Required Roles</span>
                  <input
                    value={toolDraft.requiredRoles}
                    onChange={(event) =>
                      setToolDraft((current) => ({ ...current, requiredRoles: event.target.value }))
                    }
                    placeholder="admin"
                  />
                </label>
                <label className="capability-form-field">
                  <span>Timeout（sec）</span>
                  <input
                    type="number"
                    min={0.001}
                    max={120}
                    step="any"
                    value={toolDraft.timeoutSeconds}
                    onChange={(event) =>
                      setToolDraft((current) => ({
                        ...current,
                        timeoutSeconds: Number(event.target.value),
                      }))
                    }
                  />
                </label>
                <label className="capability-form-field">
                  <span>Max. Response bytes</span>
                  <input
                    type="number"
                    min={1024}
                    max={8_388_608}
                    step={1024}
                    value={toolDraft.maxResponseBytes}
                    onChange={(event) =>
                      setToolDraft((current) => ({
                        ...current,
                        maxResponseBytes: Number(event.target.value),
                      }))
                    }
                  />
                </label>
              </div>
              <div className="capability-toggle-grid">
                <label className="capability-toggle-field">
                  <input
                    aria-label="Enable custom tool"
                    type="checkbox"
                    checked={toolDraft.enabled}
                    onChange={(event) =>
                      setToolDraft((current) => ({ ...current, enabled: event.target.checked }))
                    }
                  />
                  <span>
                    <strong>Enabled</strong>
                    <small>Available immediately after saving.</small>
                  </span>
                </label>
                <label className="capability-toggle-field">
                  <input
                    type="checkbox"
                    checked={toolDraft.idempotent}
                    onChange={(event) =>
                      setToolDraft((current) => ({ ...current, idempotent: event.target.checked }))
                    }
                  />
                  <span>
                    <strong>Idempotent</strong>
                    <small>Repeated calls must not create additional side effects.</small>
                  </span>
                </label>
                <label className="capability-toggle-field">
                  <input
                    type="checkbox"
                    checked={toolDraft.requiresApproval}
                    onChange={(event) =>
                      setToolDraft((current) => ({
                        ...current,
                        requiresApproval: event.target.checked,
                      }))
                    }
                  />
                  <span>
                    <strong>Approval required</strong>
                    <small>Each run requires explicit authorization before invocation.</small>
                  </span>
                </label>
              </div>
              {toolFormError && <p className="capability-form-error">{toolFormError}</p>}
              <footer>
                <button type="button" className="secondary-button" onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  <i
                    className={saving ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-floppy-disk'}
                    aria-hidden="true"
                  />
                  Save tool
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
