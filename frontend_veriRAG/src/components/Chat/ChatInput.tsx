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
    'web-research': 'Describe a public topic to research...',
    'knowledge-base': 'Ask about uploaded documents and specify the sources you need...',
    default: 'Ask SuperMew anything...',
} as const;

const FOOTERS = {
    'web-research': 'Web information can change; verify the source and publication date.',
    'knowledge-base': 'Answers will use uploaded documents and link to the original evidence.',
    default: 'SuperMew · Credible knowledge desk',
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
                    text="Knowledge Base Q&A · Search private knowledge"
                    actionLabel="Back to Smart Chat"
                    actionAriaLabel="Back to Smart Chat"
                    onAction={backToChat}
                />
            )}
            {selectedMode === 'web-research' && (
                <ModeBanner
                    icon="fa-solid fa-globe"
                    text="Web Research · Search public sources"
                    actionLabel="Back to Smart Chat"
                    actionAriaLabel="Back to Smart Chat"
                    onAction={backToChat}
                />
            )}
            {selectedMode === null && hasMessages && (
                <ModeBanner
                    icon="fa-solid fa-globe"
                    text="Need to search public sources?"
                    actionLabel="Web Research"
                    actionAriaLabel="Switch to Web Research"
                    actionDisabled={!webResearchSkill?.available}
                    onAction={() => setSelectedMode('web-research')}
                />
            )}
            <div className="input-area">
                <button
                    className="attach-btn"
                    type="button"
                    title="Chat attachments are not supported in this version"
                    aria-label="Chat attachments are unavailable"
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
                    aria-label="Send message"
                >
                    <i className={sending ? 'fa-solid fa-spinner fa-spin' : 'fa-regular fa-paper-plane'} />
                </button>
            </div>
            <div className="input-footer">
                <span>{FOOTERS[modeKey]}</span>
                <span>
                    <kbd>Enter</kbd> Send · <kbd>Shift</kbd> + <kbd>Enter</kbd> New line
                </span>
            </div>
        </div>
    );
}
