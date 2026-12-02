import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  assignModelRole,
  createModelProfile,
  getModelControlPlane,
} from '@/models/modelClient';
import type {
  ModelControlPlane,
  ModelProfilePayload,
  ModelRole,
} from '@/types/models';
import { getPublicError } from '@/utils/api';
import './model-center-page.css';

const ROLES: Array<{ key: ModelRole; label: string; description: string }> = [
  { key: 'answer', label: 'Answer', description: 'Generate a flow-oriented answer to the user。' },
  { key: 'fast', label: 'Fast', description: 'Responsible for rapid classification and structured analysis。' },
  { key: 'grader', label: 'Grader', description: 'EvaluationRetrievalEvidenceThe answer to the question.。' },
  { key: 'evaluator', label: 'Evaluator', description: 'Run Offline Evaluation。' },
];

const EMPTY_PROFILE: ModelProfilePayload = {
  display_name: '',
  provider: 'openai',
  model_name: '',
  base_url: '',
  timeout_seconds: 30,
  supports_stream: true,
  supports_structured_output: true,
  enabled: true,
};

function compatibleProfiles(controlPlane: ModelControlPlane, role: ModelRole) {
  const requirement = controlPlane.requirements[role];
  return controlPlane.profiles.filter(
    (profile) =>
      profile.enabled &&
      (!requirement.supports_stream || profile.supports_stream) &&
      (!requirement.supports_structured_output || profile.supports_structured_output)
  );
}

export default function ModelCenterPage() {
  const [controlPlane, setControlPlane] = useState<ModelControlPlane | null>(null);
  const [Loading , setLoading ] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [profileForm, setProfileForm] = useState<ModelProfilePayload>(EMPTY_PROFILE);

  const refresh = useCallback(async () => {
    setLoading (true);
    setError('');
    try {
      setControlPlane(await getModelControlPlane());
    } catch (reason: unknown) {
      setError(getPublicError(reason).message);
    } finally {
      setLoading (false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const assignedCount = useMemo(
    () =>
      ROLES.filter((role) => Boolean(controlPlane?.assignments[role.key])).length,
    [controlPlane]
  );

  const handleAssignment = async (role: ModelRole, profileId: string) => {
    if (!profileId || !controlPlane || profileId === controlPlane.assignments[role]?.id) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      setControlPlane(await assignModelRole(role, { profile_id: profileId }));
      setNotice(`Updated ${role} models; new Assignment Impact follow-up only Run`);
    } catch (reason: unknown) {
      setError(getPublicError(reason).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      setControlPlane(
        await createModelProfile({
          ...profileForm,
          display_name: profileForm.display_name.trim(),
          model_name: profileForm.model_name.trim(),
          base_url: profileForm.base_url.trim(),
          timeout_seconds: Number(profileForm.timeout_seconds),
        })
      );
      setFormOpen(false);
      setProfileForm(EMPTY_PROFILE);
      setNotice(`AlreadyCreate Model Profile「${profileForm.display_name.trim()}」`);
    } catch (reason: unknown) {
      setError(getPublicError(reason).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="model-center-page">
      <header className="model-center-header">
        <div>
          <span className="panel-eyebrow">Model control plane</span>
          <h1>LLM Models</h1>
          <p>Manage model configurations for new Run Allocation Answer、Fast、Grader with Evaluator。</p>
        </div>
        <div className="model-center-actions">
          <button type="button" className="model-secondary-button" onClick={() => void refresh()}>
            <i className="fa-solid fa-rotate" aria-hidden="true" /> RefreshContents
          </button>
          <button
            type="button"
            className="model-primary-button"
            onClick={() => {
              setProfileForm(EMPTY_PROFILE);
              setError('');
              setFormOpen(true);
            }}
          >
            <i className="fa-solid fa-plus" aria-hidden="true" /> New model profile
          </button>
        </div>
      </header>

      {error && (
        <div className="model-center-alert is-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      )}
      {notice && (
        <div className="model-center-alert is-success" role="status">
          {notice}
        </div>
      )}

      {Loading && !controlPlane ? (
        <div className="model-center-empty" role="status">
          Synchronizing model directory…
        </div>
      ) : controlPlane ? (
        <>
          <section className="model-center-summary" aria-label="Model control face state">
            <article>
              <small>API Key</small>
              <strong>{controlPlane.api_key_configured ? 'Configured on the server' : 'Service not configured'}</strong>
              <p>Read only from ARK_API_KEY，Do Not Record or View Frontend。</p>
            </article>
            <article>
              <small>Model Profiles</small>
              <strong>{controlPlane.profiles.length} individual</strong>
              <p>{controlPlane.profiles.filter((profile) => profile.enabled).length} NumbersEnabled</p>
            </article>
            <article>
              <small>Assignments</small>
              <strong>
                {assignedCount} / {ROLES.length}
              </strong>
              <p>The new allocation only affects follow-up Run。</p>
            </article>
            <article>
              <small>Catalog Hash</small>
              <strong>{controlPlane.catalog_hash.slice(0, 12)}</strong>
              <p>Run CreateFreezing Modelshots。</p>
            </article>
          </section>

          <section className="model-center-section">
            <div className="model-center-section-heading">
              <div>
                <h2>Model Role</h2>
                <p>Select Compatible Model Profile；Running Run Keep the original model snapshot.。</p>
              </div>
              <span>New Run Entry into force</span>
            </div>
            <div className="model-role-grid">
              {ROLES.map((role) => {
                const assignment = controlPlane.assignments[role.key];
                const profiles = compatibleProfiles(controlPlane, role.key);
                const requirement = controlPlane.requirements[role.key];
                return (
                  <article className="model-role-card" key={role.key}>
                    <div className="model-role-card-heading">
                      <div>
                        <h3>{role.label}</h3>
                        <p>{role.description}</p>
                      </div>
                      <span className={assignment ? 'is-ready' : 'is-missing'}>
                        {assignment ? 'Distributed' : 'To be configured'}
                      </span>
                    </div>
                    <label className="model-assignment-select">
                      <span>Current Model Profile</span>
                      <select
                        aria-label={`${role.label} Model`}
                        value={assignment?.id || ''}
                        disabled={saving || profiles.length === 0}
                        onChange={(event) =>
                          void handleAssignment(role.key, event.currentTarget.value)
                        }
                      >
                        <option value="" disabled>
                          {profiles.length ? 'Select Compatible Model Profile' : 'It is not compatible. Profile'}
                        </option>
                        {profiles.map((profile) => (
                          <option value={profile.id} key={profile.id}>
                            {profile.display_name} · {profile.model_name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <small className="model-role-requirements">
                      {requirement.supports_stream ? 'Yes. Stream · ' : ''}
                      {requirement.supports_structured_output ? 'Yes. Structured Output · ' : ''}
                      Temperature {requirement.temperature}
                    </small>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="model-center-section">
            <div className="model-center-section-heading">
              <div>
                <h2>Model Profile Contents</h2>
                <p>API Key Keep in service environment, no.SavePresent. Profile Or send to browser。</p>
              </div>
            </div>
            {controlPlane.profiles.length ? (
              <div className="model-profile-list">
                {controlPlane.profiles.map((profile) => {
                  const roles = ROLES.filter(
                    (role) => controlPlane.assignments[role.key]?.id === profile.id
                  );
                  return (
                    <article className="model-profile-row" key={profile.id}>
                      <div>
                        <strong>{profile.display_name}</strong>
                        <span>
                          {profile.model_name} · {profile.base_url || 'Default Provider Endpoint'}
                        </span>
                      </div>
                      <div className="model-profile-tags">
                        {profile.supports_stream && <span>Stream</span>}
                        {profile.supports_structured_output && <span>Structured Output</span>}
                        <span>{profile.enabled ? 'AlreadyEnabled' : 'Disabled'}</span>
                      </div>
                      <div className="model-profile-roles">
                        {roles.length ? roles.map((role) => role.label).join(' · ') : 'Unallocated'}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="model-center-empty">Not yet. Model Profile。</div>
            )}
          </section>
        </>
      ) : null}

      {formOpen && (
        <div
          className="model-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setFormOpen(false);
          }}
        >
          <section
            className="model-profile-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-model-profile-title"
          >
            <header>
              <div>
                <span className="panel-eyebrow">Create profile</span>
                <h2 id="create-model-profile-title">New model profile</h2>
                <p>OnlySaveNone Secret , and then click the。</p>
              </div>
              <button
                type="button"
                aria-label="Close Model Profile Forms"
                disabled={saving}
                onClick={() => setFormOpen(false)}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </header>
            <form onSubmit={(event) => void handleCreateProfile(event)}>
              <label>
                <span>Display name</span>
                <input
                  autoFocus
                  aria-label="Display name"
                  required
                  maxLength={120}
                  value={profileForm.display_name}
                  onChange={(event) =>
                    setProfileForm({ ...profileForm, display_name: event.currentTarget.value })
                  }
                  placeholder="For example: Production answer model"
                />
              </label>
              <label>
                <span>Provider</span>
                <select value="openai" disabled aria-label="Provider">
                  <option value="openai">OpenAI-compatible</option>
                </select>
              </label>
              <label>
                <span>Model ID</span>
                <input
                  aria-label="Model ID"
                  required
                  maxLength={160}
                  value={profileForm.model_name}
                  onChange={(event) =>
                    setProfileForm({ ...profileForm, model_name: event.currentTarget.value })
                  }
                  placeholder="For example:：doubao-seed-1-6"
                />
              </label>
              <label>
                <span>Base URL</span>
                <input
                  aria-label="Base URL"
                  type="url"
                  maxLength={512}
                  value={profileForm.base_url}
                  onChange={(event) =>
                    setProfileForm({ ...profileForm, base_url: event.currentTarget.value })
                  }
                  placeholder="Save service defaults Endpoint"
                />
              </label>
              <label>
                <span>Timeout (seconds)）</span>
                <input
                  aria-label="Timeout (seconds)）"
                  type="number"
                  min={1}
                  max={600}
                  step={1}
                  required
                  value={profileForm.timeout_seconds}
                  onChange={(event) =>
                    setProfileForm({
                      ...profileForm,
                      timeout_seconds: Number(event.currentTarget.value),
                    })
                  }
                />
              </label>
              <div className="model-profile-capabilities">
                <label>
                  <input
                    type="checkbox"
                    checked={profileForm.supports_stream}
                    onChange={(event) =>
                      setProfileForm({
                        ...profileForm,
                        supports_stream: event.currentTarget.checked,
                      })
                    }
                  />
                  Support streaming
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={profileForm.supports_structured_output}
                    onChange={(event) =>
                      setProfileForm({
                        ...profileForm,
                        supports_structured_output: event.currentTarget.checked,
                      })
                    }
                  />
                  Support structured output
                </label>
              </div>
              {error && <p className="model-form-error" role="alert">{error}</p>}
              <footer>
                <button
                  type="button"
                  className="model-secondary-button"
                  disabled={saving}
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="model-primary-button" disabled={saving}>
                  {saving ? 'OngoingCreate…' : 'Create profile'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
