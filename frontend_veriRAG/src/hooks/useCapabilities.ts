import { useEffect, useState } from 'react';
import { getAuthSession, type AuthSession } from '@/auth/session';
import { getCapabilityCatalog } from '@/capabilities/capabilityClient';
import type { CapabilityAvailabilityReason, CapabilitySkill } from '@/types/capabilities';
import type { CapabilityStatus, SelectedMode } from '@/types/app';

type Catalog = Awaited<ReturnType<typeof getCapabilityCatalog>>;

const findSkill = (catalog: Catalog, name: string) =>
    catalog.skills.find((item) => item.name === name) || null;

export function useCapabilities(session: AuthSession | null) {
    const [selectedMode, setSelectedMode] = useState<SelectedMode>(null);
    const [webResearchSkill, setWebResearchSkill] = useState<CapabilitySkill | null>(null);
    const [knowledgeBaseSkill, setKnowledgeBaseSkill] = useState<CapabilitySkill | null>(null);
    const [webResearchStatus, setWebResearchStatus] = useState<CapabilityStatus>('idle');
    const [webResearchAvailabilityReason, setWebResearchAvailabilityReason] =
        useState<CapabilityAvailabilityReason>(null);
    const [webResearchError, setWebResearchError] = useState('');

    const applyCatalog = (catalog: Catalog) => {
        const webSkill = findSkill(catalog, 'web-research');
        const knowledgeSkill = findSkill(catalog, 'knowledge-base');
        setWebResearchSkill(webSkill);
        setKnowledgeBaseSkill(knowledgeSkill);
        setWebResearchAvailabilityReason(webSkill?.availability_reason ?? 'not_configured');
        setWebResearchStatus('ready');
        return { webSkill, knowledgeSkill };
    };

    // Reload the catalog whenever the signed-in user changes.
    useEffect(() => {
        let current = true;
        setSelectedMode(null);
        setWebResearchSkill(null);
        setKnowledgeBaseSkill(null);
        setWebResearchAvailabilityReason(null);
        setWebResearchError('');

        if (!session) {
            setWebResearchStatus('idle');
            return () => {
                current = false;
            };
        }

        setWebResearchStatus('Loading ');
        void getCapabilityCatalog()
            .then((catalog) => {
                if (current) applyCatalog(catalog);
            })
            .catch((error: unknown) => {
                if (!current) return;
                setWebResearchError(
                    error instanceof Error ? error.message : 'Web ResearchCapability DirectoryFailed to load。'
                );
                setWebResearchStatus('error');
            });

        return () => {
            current = false;
        };
    }, [session?.username]);

    /** Called by the admin page after it changes the web-research configuration. */
    const refreshWebResearchCapability = async () => {
        const username = getAuthSession()?.username;
        if (!username) return;
        setWebResearchStatus('Loading ');
        setWebResearchError('');

        try {
            const catalog = await getCapabilityCatalog();
            if (getAuthSession()?.username !== username) return;
            const { webSkill, knowledgeSkill } = applyCatalog(catalog);
            setSelectedMode((mode) =>
                (mode === 'web-research' && !webSkill?.available) ||
                (mode === 'knowledge-base' && !knowledgeSkill?.available)
                    ? null
                    : mode
            );
        } catch (error: unknown) {
            if (getAuthSession()?.username === username) {
                setWebResearchError(
                    error instanceof Error ? error.message : 'Web ResearchConfigure UpdatesFailed。'
                );
                setWebResearchStatus('error');
            }
            throw error;
        }
    };

    return {
        selectedMode,
        setSelectedMode,
        webResearchSkill,
        knowledgeBaseSkill,
        webResearchStatus,
        webResearchAvailabilityReason,
        webResearchError,
        refreshWebResearchCapability,
    };
}

export type Capabilities = ReturnType<typeof useCapabilities>;
