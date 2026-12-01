import type { Message } from '@/types/app';
import { scrollToSource } from '@/features/chat/scrollToSource';

type Chunks = NonNullable<NonNullable<Message['ragTrace']>['retrieved_chunks']>;

interface ReferencesListProps {
    messageId: string;
    chunks: Chunks;
}

export default function ReferencesList({ messageId, chunks }: ReferencesListProps) {
    return (
        <details className="references-details references-section" id={`references-${messageId}`}>
            <summary className="references-title">
                <span>
                    <i className="fa-solid fa-link" aria-hidden="true" />
                    参考来源
                </span>
                <small>{chunks.length} 个片段</small>
            </summary>
            <ul className="sources-list references-list">
                {chunks.map((source, index) => (
                    <li
                        className="source-item"
                        id={`chunk-${messageId}-${index + 1}`}
                        key={`${source.filename}:${source.chunk_id}`}
                    >
                        <button
                            className="ref-index"
                            type="button"
                            aria-label={`跳转到引用 ${index + 1}`}
                            onClick={() => scrollToSource(messageId, index + 1)}
                        >
                            {index + 1}
                        </button>
                        <div className="source-content">
                            <div className="source-title-line">
                                <strong className="source-file">
                                    <i className="fa-regular fa-file-lines" aria-hidden="true" />
                                    {source.filename}
                                </strong>
                                {source.page_number && (
                                    <span className="source-page">第 {source.page_number} 页</span>
                                )}
                            </div>
                            <div className="source-meta-line">
                                RRF #{source.rrf_rank || index + 1}
                                {source.rerank_score != null && ` · 精排 ${source.rerank_score.toFixed(2)}`}
                            </div>
                            {source.text && <p className="source-excerpt">{source.text}</p>}
                        </div>
                    </li>
                ))}
            </ul>
        </details>
    );
}
