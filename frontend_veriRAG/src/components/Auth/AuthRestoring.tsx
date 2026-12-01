import superMewMark from '@/assets/images/supermew-mark.png';

export default function AuthRestoring() {
    return (
        <section className="auth-page auth-restore-page" role="status">
            <div className="auth-panel auth-restore-panel">
                <span className="auth-mini-logo">
                    <img src={superMewMark} className="brand-mark-image" alt="" />
                </span>
                <i className="fa-solid fa-spinner fa-spin" />
                <h1>正在恢复登录状态</h1>
                <p>正在安全连接你的私有知识空间…</p>
            </div>
        </section>
    );
}
