import { useEffect, useRef } from 'react';
import LiveEvidencePanel from '@/components/Chat/LiveEvidencePanel';
import type { Capabilities } from '@/hooks/useCapabilities';
import type { Chat } from '@/hooks/useChat';
import { scrollToSource } from '@/features/chat/scrollToSource';
import ChatInput from './ChatInput';
import MessageItem from './MessageItem';
import WelcomeScreen from './WelcomeScreen';

interface ChatPageProps {
    chat: Chat;
    caps: Capabilities;
    onOpenHistory: () => void;
}

export default function ChatPage({ chat, caps, onOpenHistory }: ChatPageProps) {
    const { threadId, messages, runState, eventError, input, setInput, sending, sendingThreadId, sendMessage } =
        chat;
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const container = containerRef.current;
        if (container) container.scrollTop = container.scrollHeight;
    }, [messages]);

    return (
        <div className="chat-workspace">
            <section className="chat-area">
                <header className="chat-header">
                    <div className="header-info">
                        <h1>{threadId ? 'Knowledge Chat' : 'New chat'}</h1>
                        <span className="header-status-line">
                            <span className="status-dot" />
                            <span>{sending ? 'SuperMew is thinking' : 'SuperMew is online'}</span>
                            <span>·</span>
                            <span>Context synced</span>
                        </span>
                    </div>
                    <div className="chat-header-actions">
                        <button type="button" title="History" aria-label="Open History" onClick={onOpenHistory}>
                            <i className="fa-solid fa-clock-rotate-left" />
                        </button>
                    </div>
                </header>
                <div className="chat-container" ref={containerRef}>
                    {messages.length === 0 ? (
                        <WelcomeScreen caps={caps} />
                    ) : (
                        messages.map((message) => <MessageItem key={message.id} message={message} />)
                    )}
                </div>
                <ChatInput
                    caps={caps}
                    hasMessages={messages.length > 0}
                    input={input}
                    onInputChange={setInput}
                    sending={sending}
                    onSend={() => void sendMessage()}
                />
            </section>
            <LiveEvidencePanel
                threadId={threadId}
                messages={messages}
                runState={runState}
                isSending={sending && sendingThreadId === threadId}
                eventError={eventError}
                onSourceClick={scrollToSource}
            />
        </div>
    );
}
