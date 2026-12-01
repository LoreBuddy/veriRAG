import type { KeyboardEvent } from 'react';
import type { Capabilities } from '@/hooks/useCapabilities';
import ModeBanner from './ModeBanner';

interface ChatInputProps {
    caps: Capabilities;
    hasMessages: boolean;
    input: string;
    onInputChange: (value: string) => void;
    sending: boolean;
    onSend: () => void;
}

const PLACEHOLDERS = {
    'web-research': '描述要调研的公开问题…',
    'knowledge-base': '询问已上传文档，并说明需要引用的范围…',
    default: '和喵喵说点什么吧...',
} as const;

const FOOTERS = {
    'web-research': '网页信息可能过时，请核对来源与发布时间。',
    'knowledge-base': '回答将基于已上传文档并链接原始证据。',
    default: 'SuperMew · 可信知识工作台',
} as const;

export default function ChatInput({ caps, hasMessages, input, onInputChange, sending, onSend }: ChatInputProps) {
    const { selectedMode, setSelectedMode, webResearchSkill } = caps;
    const modeKey = selectedMode ?? 'default';
    const backToChat = () => setSelectedMode(null);

    const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onSend();
        }
    };

    return (
        <div className="input-area-wrapper">
            {selectedMode === 'knowledge-base' && (
                <ModeBanner
                    icon="fa-solid fa-book-open"
                    text="Knowledge Base问答 · 检索私有知识"
                    actionLabel="切回Smart Chat"
                    actionAriaLabel="切回Smart Chat"
                    onAction={backToChat}
                />
            )}
            {selectedMode === 'web-research' && (
                <ModeBanner
                    icon="fa-solid fa-globe"
                    text="网络研究 · 查询公开来源"
                    actionLabel="切回Smart Chat"
                    actionAriaLabel="切回Smart Chat"
                    onAction={backToChat}
                />
            )}
            {selectedMode === null && hasMessages && (
                <ModeBanner
                    icon="fa-solid fa-globe"
                    text="需要查询公开来源？"
                    actionLabel="网络研究"
                    actionAriaLabel="切换到网络研究"
                    actionDisabled={!webResearchSkill?.available}
                    onAction={() => setSelectedMode('web-research')}
                />
            )}
            <div className="input-area">
                <button
                    className="attach-btn"
                    type="button"
                    title="当前版本暂不支持聊天附件"
                    aria-label="聊天附件暂不可用"
                    disabled
                >
                    <i className="fa-solid fa-paperclip" />
                </button>
                <textarea
                    className="chat-input-textarea"
                    value={input}
                    onChange={(event) => onInputChange(event.target.value)}
                    onKeyDown={onKeyDown}
                    placeholder={PLACEHOLDERS[modeKey]}
                    rows={1}
                />
                <button
                    type="button"
                    className="send-btn"
                    disabled={!input.trim() || sending}
                    onClick={onSend}
                    aria-label="发送消息"
                >
                    <i className={sending ? 'fa-solid fa-spinner fa-spin' : 'fa-regular fa-paper-plane'} />
                </button>
            </div>
            <div className="input-footer">
                <span>{FOOTERS[modeKey]}</span>
                <span>
                    <kbd>Enter</kbd> 发送 · <kbd>Shift</kbd> + <kbd>Enter</kbd> 换行
                </span>
            </div>
        </div>
    );
}
