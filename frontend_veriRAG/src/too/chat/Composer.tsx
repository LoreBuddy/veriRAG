import { useState, type KeyboardEvent } from 'react';
import { useChatStore } from './chat-store';
import { useWebResearchStore } from '@/stores/web-research-store';

interface ComposerProps {
    onSend: (text: string) => void;
}

export default function Composer({ onSend }: ComposerProps) {
    const [input, setInput] = useState('');
    const sending = useChatStore((state) => state.sending);
    const hasMessages = useChatStore((state) => state.messages.length > 0);
    const { skill, selected, select } = useWebResearchStore();

    const submit = () => {
        const text = input.trim();
        if (!text || sending) return;
        setInput('');
        onSend(text);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
        }
    };

    return (
        <div className="input-area-wrapper">
            {selected && (
                <div className="selected-mode-banner">
                    <i className="fa-solid fa-globe" aria-hidden="true" />
                    <span>Web Research · Search public sources</span>
                    <button type="button" onClick={() => select(false)} aria-label="Back to Smart Chat">
                        Back to Smart Chat
                    </button>
                </div>
            )}
            {!selected && hasMessages && (
                <div className="selected-mode-banner">
                    <i className="fa-solid fa-globe" aria-hidden="true" />
                    <span>Need to search public sources?</span>
                    <button
                        type="button"
                        disabled={!skill?.available}
                        onClick={() => select(true)}
                        aria-label="Switch to Web Research"
                    >
                        Web Research
                    </button>
                </div>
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
                    onChange={(event) => setInput(event.target.value)}
                    onKeyDown={onKeyDown}
                    placeholder={selected ? 'Describe a public topic to research...' : 'Ask SuperMew anything...'}
                    rows={1}
                />
                <button
                    type="button"
                    className="send-btn"
                    disabled={!input.trim() || sending}
                    onClick={submit}
                    aria-label="Send message"
                >
                    <i className={sending ? 'fa-solid fa-spinner fa-spin' : 'fa-regular fa-paper-plane'} />
                </button>
            </div>
            <div className="input-footer">
                <span>
                    {selected
                        ? 'Web information can change; verify the source and publication date.'
                        : 'SuperMew · Credible knowledge desk'}
                </span>
                <span>
                    <kbd>Enter</kbd> Send · <kbd>Shift</kbd> + <kbd>Enter</kbd> New line
                </span>
            </div>
        </div>
    );
}
