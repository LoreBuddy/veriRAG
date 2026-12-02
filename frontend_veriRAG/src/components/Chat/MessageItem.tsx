import type { Message } from '@/types/app';
import ReferencesList from './ReferencesList';

export default function MessageItem({ message }: { message: Message }) {
    const chunks = message.ragTrace?.retrieved_chunks;

    return (
        <article
            id={`message-${message.id}`}
            className={message.isUser ? 'chat-message chat-message-user' : 'chat-message'}
        >
            <div className="message-bubble" aria-live={message.isThinking ? 'polite' : undefined}>
                {message.text || (message.isThinking ? 'Processing…' : '')}
            </div>
            {!message.isUser && chunks?.length ? (
                <ReferencesList messageId={message.id} chunks={chunks} />
            ) : null}
        </article>
    );
}
