import superMewMark from '@/assets/images/supermew-mark.png';
import { useAuthForm } from './useAuthForm';

export default function LoginPage() {
    const form = useAuthForm();
    const isLogin = form.mode === 'login';

    return (
        <section className="auth-page">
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
                    <div>
                        <i className="fa-solid fa-magnifying-glass-chart" />
                        <span>
                            <strong>Hybrid RAG</strong>
                            <small>Dense + BM25 + Rerank</small>
                        </span>
                    </div>
                    <div>
                        <i className="fa-solid fa-diagram-project" />
                        <span>
                            <strong>Parallel agents</strong>
                            <small>Break down and synthesize complex questions</small>
                        </span>
                    </div>
                    <div>
                        <i className="fa-regular fa-file-lines" />
                        <span>
                            <strong>Cited evidence</strong>
                            <small>Match answers to their original sources</small>
                        </span>
                    </div>
                </div>
            </div>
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
                {form.notice && (
                    <p className="operation-notice" role="status">
                        {form.notice}
                    </p>
                )}
                <form className="auth-form" onSubmit={form.submit}>
                    <label className="form-field">
                        <span>Email</span>
                        <span className="field-input">
                            <i className="fa-regular fa-envelope" />
                            <input
                                value={form.email}
                                onChange={(event) => form.setEmail(event.target.value)}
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
                                value={form.password}
                                onChange={(event) => form.setPassword(event.target.value)}
                                type="password"
                                autoComplete={isLogin ? 'current-password' : 'new-password'}
                                placeholder="Enter your password"
                            />
                        </span>
                    </label>
                    <button className="auth-submit" type="submit" disabled={form.loading}>
                        <span>{form.loading ? 'Connecting...' : isLogin ? 'Open workspace' : 'Create account'}</span>
                        <i className={form.loading ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-arrow-right'} />
                    </button>
                </form>
                <div className="auth-divider">
                    <span>or</span>
                </div>
                <button className="auth-switch" type="button" onClick={form.toggleMode}>
                    {isLogin ? 'New here? Create an account' : 'Already have an account? Sign in'}
                </button>
                <p className="auth-footnote">By signing in, you acknowledge that AI output requires human review.</p>
            </div>
        </section>
    );
}
