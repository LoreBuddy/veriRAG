import { lazy, Suspense } from 'react';
import type { AdminNav } from '@/types/app';

const CapabilityAdminPage = lazy(() => import('@/pages/CapabilityAdminPage'));
const KnowledgeBasePage = lazy(() => import('@/pages/KnowledgeBasePage'));
const ModelCenterPage = lazy(() => import('@/pages/ModelCenterPage'));
const EvaluationsPage = lazy(() => import('@/pages/EvaluationsPage'));
const LearningPage = lazy(() => import('@/pages/LearningPage'));

const PAGE_META: Record<AdminNav, { hostClass: string; loading: string }> = {
    capabilities: { hostClass: 'capability-admin-host', loading: 'Loading Abilities…' },
    settings: { hostClass: 'knowledge-base-host', loading: 'Loading Knowledge Base…' },
    models: { hostClass: 'model-center-host', loading: 'Loading LLM Models…' },
    evaluations: { hostClass: 'evaluation-host', loading: 'Loading Evaluation…' },
    learning: { hostClass: 'learning-host', loading: 'Loading Learning…' },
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
                {nav === 'learning' && <LearningPage key={username} />}
            </Suspense>
        </section>
    );
}
