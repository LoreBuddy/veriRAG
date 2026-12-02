import superMewMark from '@/assets/images/supermew-mark.png';

export default function AuthRestoring() {
    return (
        <section className="auth-page auth-restore-page" role="status">
            <div className="auth-panel auth-restore-panel">
                <span className="auth-mini-logo">
                    <img src={superMewMark} className="brand-mark-image" alt="" />
                </span>
                <i className="fa-solid fa-spinner fa-spin" />
                <h1>Restoring sign-in...</h1>
                <p>I am trying to reach you safely.PrivateKnowledge space…</p>
            </div>
        </section>
    );
}
