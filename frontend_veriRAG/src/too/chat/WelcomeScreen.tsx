import veriRAGMascot from '@/assets/images/supermew-mascot.png';
import { useWebResearchStore } from '@/stores/web-research-store';

export default function WelcomeScreen() {
    const { skill, status, reason, error, selected, select } = useWebResearchStore();

    const webResearchTitle =
        status === 'error'
            ? error
            : reason === 'permission_required'
              ? 'Your account does not have permission'
              : reason === 'not_configured'
                ? 'Ask an administrator to enable it in Skill / Tool management'
                : undefined;

    const webResearchHint =
        status === 'Loading '
            ? 'Checking availability...'
            : skill?.available
              ? 'Search public sources'
              : reason === 'permission_required'
                ? 'Your account does not have permission'
                : 'An administrator must enable Web Research';

    return (
        <section className="welcome-screen">
            <img src={veriRAGMascot} className="welcome-avatar" alt="" />
            <span className="welcome-eyebrow">
                <i className="fa-solid fa-sparkles" /> veriRAG is ready
            </span>
            {/* <h2>Hi, I am veriRAG.</h2> */}
            <p>I’ll search your Knowledge Base, show the process, and link key conclusions to the original evidence.</p>
            <div className="welcome-mode-grid" aria-label="Choose a mode">
                <button
                    type="button"
                    className={selected ? '' : 'active'}
                    aria-pressed={!selected}
                    onClick={() => select(false)}
                >
                    <span>
                        <i className="fa-regular fa-message" />
                    </span>
                    <strong>Smart Chat</strong>
                    <small>AutoSelect Tool</small>
                </button>

                <button type="button">
                    <span>
                        <i className="fa-solid fa-book-open" />
                    </span>
                    <strong>Knowledge Base</strong>
                    <small>Search private knowledge</small>
                </button>
                
                <button
                    type="button"
                    className={selected ? 'active' : ''}
                    aria-pressed={selected}
                    disabled={status === 'Loading ' || !skill?.available}
                    title={webResearchTitle}
                    onClick={() => select(true)}
                >
                    <span>
                        <i className="fa-solid fa-globe" />
                    </span>
                    <strong>Web Research</strong>
                    <small>{webResearchHint}</small>
                </button>
                
                <button type="button">
                    <span>
                        <i className="fa-solid fa-database" />
                    </span>
                    <strong>SQL Assistant</strong>
                    <small>Analyze data in read-only mode</small>
                </button>
                
                <button type="button">
                    <span>
                        <i className="fa-solid fa-terminal" />
                    </span>
                    <strong>Code Sandbox</strong>
                    <small>Run code in an isolated environment</small>
                </button>
            </div>
            {status === 'error' && (
                <p className="mode-catalog-error" role="status">
                    {error}
                </p>
            )}
        </section>
    );
}
