import superMewMark from '@/assets/images/supermew-mark.png';
import type { useAuth } from '@/hooks/useAuth';

type Auth = ReturnType<typeof useAuth>;

const FEATURES = [
    { icon: 'fa-solid fa-magnifying-glass-chart', title: 'Hybrid RAG', text: 'Dense + BM25 + Rerank' },
    { icon: 'fa-solid fa-diagram-project', title: 'Parallel agents', text: 'Break down and synthesize complex questions' },
    { icon: 'fa-regular fa-file-lines', title: 'Cited evidence', text: 'Match answers to their original sources' },
];

function AuthShowcase() {
    return (
        <div className="auth-showcase">
            <div className="auth-showcase-badge">
                <i className="fa-solid fa-sparkles" />
                <span>SuperMew Knowledge Copilot</span>
            </div>
            <h2>
                ♪ Let every knowledge
                <br />
                There is a clear echo.。
            </h2>
            <p>Hybrid retrieval, parallel agents, evidence ranking, and traceable citations in one workspace.</p>
            <div className="auth-feature-list">
                {FEATURES.map((feature) => (
                    <div key={feature.title}>
                        <i className={feature.icon} />
                        <span>
                            <strong>{feature.title}</strong>
                            <small>{feature.text}</small>
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default function AuthPage({ auth }: { auth: Auth }) {
    const { authMode, setAuthMode, email, setEmail, password, setPassword, authLoading, authNotice, handleAuth } =
        auth;
    const isLogin = authMode === 'login';

    return (
        <section className="auth-page">
            <AuthShowcase />
            <div className="auth-panel">
                <div className="auth-panel-heading">
                    <span className="auth-mini-logo">
                        <img src={superMewMark} className="brand-mark-image" alt="" />
                    </span>
                    <div>
                        <span className="auth-eyebrow">{isLogin ? 'Welcome back' : 'Create account'}</span>
                        <h1>{isLogin ? 'Sign in to veriRAG' : 'Create your veriRAG account'}</h1>
                    </div>
                </div>
                <p className="auth-description">
                    {isLogin
                        ? 'Open your private knowledge space and continue where you left off.'
                        : 'Create an account to start chats and save your history.'}
                </p>
                {authNotice && (
                    <p className="operation-notice" role="status">
                        {authNotice}
                    </p>
                )}
                <form className="auth-form" onSubmit={handleAuth}>
                    <label className="form-field">
                        <span>Email</span>
                        <span className="field-input">
                            <i className="fa-regular fa-envelope" />
                            <input
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                type="email"
                                autoComplete="email"
                                placeholder="Enter your email"
                            />
                        </span>
                    </label>
                    <label className="form-field">
                        <span>Password</span>
                        <span className="field-input">
                            <i className="fa-solid fa-lock" />
                            <input
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                type="password"
                                autoComplete={isLogin ? 'current-password' : 'new-password'}
                                placeholder="Enter your password"
                            />
                        </span>
                    </label>
                    <button className="auth-submit" type="submit" disabled={authLoading}>
                        <span>{authLoading ? 'Connecting...' : isLogin ? 'Open workspace' : 'Create account'}</span>
                        <i className={authLoading ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-arrow-right'} />
                    </button>
                </form>
                <div className="auth-divider">
                    <span>or</span>
                </div>
                <button
                    className="auth-switch"
                    type="button"
                    onClick={() => setAuthMode(isLogin ? 'register' : 'login')}
                >
                    {isLogin ? 'New here? Create an account' : 'Already have an account? Sign in'}
                </button>
                <p className="auth-footnote">By signing in, you acknowledge that AI output requires human review.</p>
            </div>
        </section>
    );
}
