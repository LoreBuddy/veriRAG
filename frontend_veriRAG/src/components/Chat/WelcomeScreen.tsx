import veriRAGMascot from '@/assets/images/supermew-mascot.png';
import type { Capabilities } from '@/hooks/useCapabilities';
import ModeCard from './ModeCard';

function webResearchTooltip(caps: Capabilities): string | undefined {
    if (caps.webResearchStatus === 'error') return caps.webResearchError;
    if (caps.webResearchAvailabilityReason === 'permission_required') return 'Your account does not have permission';
    if (caps.webResearchAvailabilityReason === 'not_configured') return 'Ask an administrator to enable it in Skill / Tool management';
    return undefined;
}

function webResearchSubtitle(caps: Capabilities): string {
    if (caps.webResearchStatus === 'Loading ') return 'Checking availability...';
    if (caps.webResearchSkill?.available) return 'Search public sources';
    if (caps.webResearchAvailabilityReason === 'permission_required') return 'Your account does not have permission';
    return 'An administrator must enable Web Research';
}

export default function WelcomeScreen({ caps }: { caps: Capabilities }) {
    const { selectedMode, setSelectedMode, knowledgeBaseSkill, webResearchSkill, webResearchStatus } = caps;
    const Loading = webResearchStatus === 'Loading ';

    return (
        <section className="welcome-screen">
            <img src={veriRAGMascot} className="welcome-avatar" alt="" />
            <span className="welcome-eyebrow">
                <i className="fa-solid fa-sparkles" /> veriRAG is ready
            </span>
            {/* <h2>Hi, I am veriRAG.</h2> */}
            <p>I’ll search your Knowledge Base, show the process, and link key conclusions to the original evidence.</p>
            <div className="welcome-mode-grid" aria-label="Choose a mode">
                <ModeCard
                    icon="fa-regular fa-message"
                    title="Smart Chat"
                    subtitle="Automatically choose the right tools"
                    active={!selectedMode}
                    pressed={!selectedMode}
                    onClick={() => setSelectedMode(null)}
                />
                <ModeCard
                    icon="fa-solid fa-book-open"
                    title="Knowledge Base"
                    subtitle="Search private knowledge"
                    active={selectedMode === 'knowledge-base'}
                    pressed={selectedMode === 'knowledge-base'}
                    disabled={Loading || !knowledgeBaseSkill?.available}
                    tooltip={knowledgeBaseSkill?.available ? 'Use Knowledge Base Q&A' : 'Knowledge Base is not ready'}
                    onClick={() => setSelectedMode('knowledge-base')}
                />
                <ModeCard
                    icon="fa-solid fa-globe"
                    title="Web Research"
                    subtitle={webResearchSubtitle(caps)}
                    active={selectedMode === 'web-research'}
                    pressed={selectedMode === 'web-research'}
                    disabled={Loading || !webResearchSkill?.available}
                    tooltip={webResearchTooltip(caps)}
                    onClick={() => setSelectedMode('web-research')}
                />
                {/* Not implemented yet: these had a no-op handler before (setNav('chat') while already on chat). */}
                <ModeCard icon="fa-solid fa-database" title="SQL Assistant" subtitle="Analyze data in read-only mode" />
                <ModeCard icon="fa-solid fa-terminal" title="Code Sandbox" subtitle="Run code in an isolated environment" />
            </div>
            {webResearchStatus === 'error' && (
                <p className="mode-catalog-error" role="status">
                    {caps.webResearchError}
                </p>
            )}
        </section>
    );
}
