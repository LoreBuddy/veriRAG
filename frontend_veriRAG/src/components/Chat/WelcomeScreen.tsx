import superMewMascot from '@/assets/images/supermew-mascot.webp';
import type { Capabilities } from '@/hooks/useCapabilities';
import ModeCard from './ModeCard';

function webResearchTooltip(caps: Capabilities): string | undefined {
    if (caps.webResearchStatus === 'error') return caps.webResearchError;
    if (caps.webResearchAvailabilityReason === 'permission_required') return '当前账号权限不足';
    if (caps.webResearchAvailabilityReason === 'not_configured') return '请管理员在 Skill / Tool 管理中启用';
    return undefined;
}

function webResearchSubtitle(caps: Capabilities): string {
    if (caps.webResearchStatus === 'loading') return '正在检查可用性…';
    if (caps.webResearchSkill?.available) return '查询公开来源';
    if (caps.webResearchAvailabilityReason === 'permission_required') return '当前账号权限不足';
    return '需管理员启用网络研究';
}

export default function WelcomeScreen({ caps }: { caps: Capabilities }) {
    const { selectedMode, setSelectedMode, knowledgeBaseSkill, webResearchSkill, webResearchStatus } = caps;
    const loading = webResearchStatus === 'loading';

    return (
        <section className="welcome-screen">
            <img src={superMewMascot} className="welcome-avatar" alt="" />
            <span className="welcome-eyebrow">
                <i className="fa-solid fa-sparkles" /> 喵喵已准备好
            </span>
            <h2>你好，我是喵喵。</h2>
            <p>我会检索Knowledge Base、展示处理过程，并把关键结论链接回原始证据。</p>
            <div className="welcome-mode-grid" aria-label="快速选择能力">
                <ModeCard
                    icon="fa-regular fa-message"
                    title="Smart Chat"
                    subtitle="自动选择合适工具"
                    active={!selectedMode}
                    pressed={!selectedMode}
                    onClick={() => setSelectedMode(null)}
                />
                <ModeCard
                    icon="fa-solid fa-book-open"
                    title="Knowledge Base"
                    subtitle="检索私有知识"
                    active={selectedMode === 'knowledge-base'}
                    pressed={selectedMode === 'knowledge-base'}
                    disabled={loading || !knowledgeBaseSkill?.available}
                    tooltip={knowledgeBaseSkill?.available ? '使用Knowledge Base问答' : 'Knowledge Base能力尚未就绪'}
                    onClick={() => setSelectedMode('knowledge-base')}
                />
                <ModeCard
                    icon="fa-solid fa-globe"
                    title="网络研究"
                    subtitle={webResearchSubtitle(caps)}
                    active={selectedMode === 'web-research'}
                    pressed={selectedMode === 'web-research'}
                    disabled={loading || !webResearchSkill?.available}
                    tooltip={webResearchTooltip(caps)}
                    onClick={() => setSelectedMode('web-research')}
                />
                {/* Not implemented yet: these had a no-op handler before (setNav('chat') while already on chat). */}
                <ModeCard icon="fa-solid fa-database" title="SQL 助手" subtitle="只读分析数据" />
                <ModeCard icon="fa-solid fa-terminal" title="代码沙盒" subtitle="隔离执行代码" />
            </div>
            {webResearchStatus === 'error' && (
                <p className="mode-catalog-error" role="status">
                    {caps.webResearchError}
                </p>
            )}
        </section>
    );
}
