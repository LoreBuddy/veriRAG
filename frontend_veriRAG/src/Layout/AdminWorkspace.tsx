import { lazy, Suspense } from 'react';
import type { AdminNav } from '@/types/app';

const CapabilityAdminPage = lazy(() => import('@/components/Capabilities/CapabilityAdminPage'));
const KnowledgeBasePage = lazy(() => import('@/components/Documents/KnowledgeBasePage'));
const ModelCenterPage = lazy(() => import('@/components/Models/ModelCenterPage'));
// NOTE: path kept exactly as in the original ('too' looks like a typo for 'tools').
const EvaluationsPage = lazy(() => import('@/pages/EvaluationsPage'));

const PAGE_META: Record<AdminNav, { hostClass: string; loading: string }> = {
    capabilities: { hostClass: 'capability-admin-host', loading: '正在加载能力管理…' },
    settings: { hostClass: 'knowledge-base-host', loading: '正在加载Knowledge Base…' },
    models: { hostClass: 'model-center-host', loading: '正在加载LLM Models…' },
    evaluations: { hostClass: 'evaluation-host', loading: '正在加载 Evaluation…' },
};

interface AdminWorkspaceProps {
    nav: AdminNav;
    /** Used as `key` so each page remounts when the signed-in user changes. */
    username: string | undefined;
    onWebResearchUpdated: () => Promise<void>;
}

export default function AdminWorkspace({ nav, username, onWebResearchUpdated }: AdminWorkspaceProps) {
    const { hostClass, loading } = PAGE_META[nav];

    return (
        <section className={`chat-area ${hostClass}`} style={{ width: '100%', padding: 0 }}>
            <Suspense fallback={<div role="status">{loading}</div>}>
                {nav === 'capabilities' && (
                    <CapabilityAdminPage key={username} onWebResearchUpdated={onWebResearchUpdated} />
                )}
                {nav === 'settings' && <KnowledgeBasePage key={username} />}
                {nav === 'models' && <ModelCenterPage key={username} />}
                {nav === 'evaluations' && <EvaluationsPage key={username} />}
            </Suspense>
        </section>
    );
}
