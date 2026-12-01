import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { getPublicError } from '@/utils/api';
import { wikiApi, wikiApiBaseUrl } from '@/utils/wikiApi';
import './css/learning-page.css';

interface WikiNode {
    id: number;
    parent_id: number | null;
    level: number;
    name: string;
    icon: string | null;
    content: string | null;
    tag: string | null;
    sort_order: number;
}

interface WikiTreeResponse {
    nodes: WikiNode[];
}

interface LearningArticle {
    id: string;
    title: string;
    content: string;
    tag: string;
}

interface LearningTopic {
    id: string;
    name: string;
    articles: LearningArticle[];
}

interface LearningSubcategory {
    id: string;
    name: string;
    topics: LearningTopic[];
}

interface LearningCategory {
    id: string;
    name: string;
    subcategories: LearningSubcategory[];
}

interface WikiNodeUpdateResponse {
    node?: {
        name?: string;
        content?: string | null;
    };
}

function buildLearningTree(nodes: WikiNode[]): LearningCategory[] {
    const childrenByParent = new Map<number | null, WikiNode[]>();
    for (const node of nodes) {
        const siblings = childrenByParent.get(node.parent_id) ?? [];
        siblings.push(node);
        childrenByParent.set(node.parent_id, siblings);
    }
    for (const siblings of childrenByParent.values()) {
        siblings.sort((left, right) => left.sort_order - right.sort_order || left.id - right.id);
    }

    const childrenOf = (parentId: number) => childrenByParent.get(parentId) ?? [];
    return (childrenByParent.get(null) ?? []).map((category) => ({
        id: String(category.id),
        name: category.name,
        subcategories: childrenOf(category.id).map((subcategory) => ({
            id: String(subcategory.id),
            name: subcategory.name,
            topics: childrenOf(subcategory.id).map((topic) => ({
                id: String(topic.id),
                name: topic.name,
                articles: childrenOf(topic.id).map((article) => ({
                    id: String(article.id),
                    title: article.name,
                    content: article.content ?? '',
                    tag: article.tag ?? '',
                })),
            })),
        })),
    }));
}

function errorMessage(error: unknown): string {
    if (error instanceof Error && !('response' in error)) return error.message;
    return getPublicError(error).message;
}

export default function LearningPage() {
    const [categories, setCategories] = useState<LearningCategory[]>([]);
    const [selectedCategoryId, setSelectedCategoryId] = useState('');
    const [selectedSubcategoryId, setSelectedSubcategoryId] = useState('');
    const [selectedTopicId, setSelectedTopicId] = useState('');
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [selectedArticle, setSelectedArticle] = useState<LearningArticle | null>(null);
    const [titleDraft, setTitleDraft] = useState('');
    const [contentDraft, setContentDraft] = useState('');
    const [editing, setEditing] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [saveError, setSaveError] = useState('');
    const [loadAttempt, setLoadAttempt] = useState(0);

    useEffect(() => {
        let stale = false;

        const loadTree = async () => {
            setLoading(true);
            setError('');
            try {
                const response = await wikiApi.get<WikiTreeResponse>('/wiki/tree');
                if (!Array.isArray(response.data?.nodes)) {
                    throw new Error('The knowledge hierarchy response is invalid.');
                }
                const tree = buildLearningTree(response.data.nodes);
                if (stale) return;

                setCategories(tree);
                const firstCategory = tree[0];
                const firstSubcategory = firstCategory?.subcategories[0];
                const firstTopic = firstSubcategory?.topics[0];
                setSelectedCategoryId(firstCategory?.id ?? '');
                setSelectedSubcategoryId(firstSubcategory?.id ?? '');
                setSelectedTopicId(firstTopic?.id ?? '');
                setExpandedCategories(firstCategory ? new Set([firstCategory.id]) : new Set());
            } catch (reason: unknown) {
                if (!stale) setError(errorMessage(reason));
            } finally {
                if (!stale) setLoading(false);
            }
        };

        if (!wikiApiBaseUrl) {
            setError('VITE_WIKI_API is not configured.');
            setLoading(false);
            return () => {
                stale = true;
            };
        }

        void loadTree();
        return () => {
            stale = true;
        };
    }, [loadAttempt]);

    const selectedCategory = categories.find((category) => category.id === selectedCategoryId);
    const selectedSubcategory = selectedCategory?.subcategories.find(
        (subcategory) => subcategory.id === selectedSubcategoryId
    );
    const selectedTopic = selectedSubcategory?.topics.find((topic) => topic.id === selectedTopicId);
    const articleCount = useMemo(
        () =>
            categories.reduce(
                (total, category) =>
                    total +
                    category.subcategories.reduce(
                        (subcategoryTotal, subcategory) =>
                            subcategoryTotal +
                            subcategory.topics.reduce((topicTotal, topic) => topicTotal + topic.articles.length, 0),
                        0
                    ),
                0
            ),
        [categories]
    );

    const selectSubcategory = (categoryId: string, subcategoryId: string) => {
        const category = categories.find((item) => item.id === categoryId);
        const subcategory = category?.subcategories.find((item) => item.id === subcategoryId);
        setSelectedCategoryId(categoryId);
        setSelectedSubcategoryId(subcategoryId);
        setSelectedTopicId(subcategory?.topics[0]?.id ?? '');
        setExpandedCategories((current) => new Set(current).add(categoryId));
        setSelectedArticle(null);
        setEditing(false);
        setSaveError('');
    };

    const selectTopic = (topicId: string) => {
        setSelectedTopicId(topicId);
        setSelectedArticle(null);
        setEditing(false);
        setSaveError('');
    };

    const openArticle = (article: LearningArticle) => {
        setSelectedArticle(article);
        setTitleDraft(article.title);
        setContentDraft(article.content);
        setEditing(false);
        setSaveError('');
    };

    const closeArticle = () => {
        setSelectedArticle(null);
        setEditing(false);
        setSaveError('');
    };

    const saveArticle = async () => {
        if (!selectedArticle || !titleDraft.trim()) return;

        setSaving(true);
        setSaveError('');
        try {
            const response = await wikiApi.put<WikiNodeUpdateResponse>(
                `/wiki/node/${encodeURIComponent(selectedArticle.id)}`,
                { name: titleDraft.trim(), content: contentDraft }
            );
            const savedNode = response.data?.node;
            if (!savedNode || typeof savedNode.name !== 'string') {
                throw new Error('The server did not return the saved article.');
            }

            const savedArticle = {
                ...selectedArticle,
                title: savedNode.name,
                content: savedNode.content ?? '',
            };
            setCategories((current) =>
                current.map((category) => ({
                    ...category,
                    subcategories: category.subcategories.map((subcategory) => ({
                        ...subcategory,
                        topics: subcategory.topics.map((topic) => ({
                            ...topic,
                            articles: topic.articles.map((article) =>
                                article.id === savedArticle.id ? savedArticle : article
                            ),
                        })),
                    })),
                }))
            );
            setSelectedArticle(savedArticle);
            setTitleDraft(savedArticle.title);
            setContentDraft(savedArticle.content);
            setEditing(false);
        } catch (reason: unknown) {
            setSaveError(errorMessage(reason));
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="learning-state">
                <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                <span>正在加载知识层级…</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="learning-state">
                <div className="learning-state-card" role="alert">
                    <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                    <h1>无法加载学习内容</h1>
                    <p>{error}</p>
                    <button
                        type="button"
                        className="learning-button is-primary"
                        onClick={() => setLoadAttempt((attempt) => attempt + 1)}
                    >
                        重试
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="learning-page">
            <aside
                className={`learning-tree-sidebar${sidebarCollapsed ? ' is-collapsed' : ''}`}
                aria-label="学习内容层级"
            >
                <div className="learning-tree-header">
                    <div className="learning-tree-brand">
                        <span className="learning-tree-brand-icon">
                            <i className="fa-solid fa-book-open" aria-hidden="true" />
                        </span>
                        {!sidebarCollapsed && (
                            <span>
                                <strong>Learning</strong>
                                <small>{articleCount} 篇知识文章</small>
                            </span>
                        )}
                    </div>
                    <button
                        type="button"
                        className="learning-collapse-button"
                        aria-label={sidebarCollapsed ? '展开层级侧栏' : '折叠层级侧栏'}
                        title={sidebarCollapsed ? '展开层级侧栏' : '折叠层级侧栏'}
                        onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
                    >
                        <i
                            className={`fa-solid ${sidebarCollapsed ? 'fa-angles-right' : 'fa-angles-left'}`}
                            aria-hidden="true"
                        />
                    </button>
                </div>

                <nav className="learning-tree" aria-label="知识分类">
                    {categories.map((category) => {
                        const expanded = expandedCategories.has(category.id);
                        const activeCategory = category.id === selectedCategoryId;
                        return (
                            <section className="learning-tree-group" key={category.id}>
                                <button
                                    type="button"
                                    className={`learning-category${activeCategory ? ' is-active' : ''}`}
                                    aria-expanded={!sidebarCollapsed && expanded}
                                    title={sidebarCollapsed ? category.name : undefined}
                                    onClick={() => {
                                        if (sidebarCollapsed) {
                                            setSidebarCollapsed(false);
                                            setExpandedCategories((current) => new Set(current).add(category.id));
                                            return;
                                        }
                                        setExpandedCategories((current) => {
                                            const next = new Set(current);
                                            if (next.has(category.id)) next.delete(category.id);
                                            else next.add(category.id);
                                            return next;
                                        });
                                    }}
                                >
                                    <i className="fa-solid fa-folder-tree" aria-hidden="true" />
                                    {!sidebarCollapsed && (
                                        <>
                                            <span>{category.name}</span>
                                            <i
                                                className={`fa-solid fa-chevron-right learning-category-chevron${expanded ? ' is-open' : ''}`}
                                                aria-hidden="true"
                                            />
                                        </>
                                    )}
                                </button>

                                {expanded && !sidebarCollapsed && (
                                    <div className="learning-subcategories">
                                        {category.subcategories.map((subcategory) => {
                                            const active = subcategory.id === selectedSubcategoryId;
                                            return (
                                                <button
                                                    type="button"
                                                    className={`learning-subcategory${active ? ' is-active' : ''}`}
                                                    key={subcategory.id}
                                                    aria-current={active ? 'page' : undefined}
                                                    onClick={() => selectSubcategory(category.id, subcategory.id)}
                                                >
                                                    <i className="fa-regular fa-folder-open" aria-hidden="true" />
                                                    <span>{subcategory.name}</span>
                                                </button>
                                            );
                                        })}
                                        {category.subcategories.length === 0 && (
                                            <p className="learning-tree-empty">暂无子分类</p>
                                        )}
                                    </div>
                                )}
                            </section>
                        );
                    })}
                    {categories.length === 0 && (
                        <p className="learning-tree-empty">暂时没有可展示的知识层级</p>
                    )}
                </nav>
            </aside>

            <main className="learning-content">
                {selectedSubcategory ? (
                    <>
                        <header className="learning-heading">
                            <div>
                                <span className="learning-eyebrow">KNOWLEDGE LIBRARY</span>
                                <h1>{selectedSubcategory.name}</h1>
                                <p>{selectedCategory?.name ?? '知识库'} · {selectedSubcategory.topics.length} 个主题</p>
                            </div>
                        </header>

                        {selectedSubcategory.topics.length > 0 && (
                            <nav className="learning-topic-tabs" aria-label="主题">
                                {selectedSubcategory.topics.map((topic) => {
                                    const active = topic.id === selectedTopicId;
                                    return (
                                        <button
                                            type="button"
                                            key={topic.id}
                                            className={`learning-topic-tab${active ? ' is-active' : ''}`}
                                            aria-current={active ? 'page' : undefined}
                                            onClick={() => selectTopic(topic.id)}
                                        >
                                            <i className="fa-regular fa-bookmark" aria-hidden="true" />
                                            {topic.name}
                                        </button>
                                    );
                                })}
                            </nav>
                        )}

                        <div className="learning-scroll-area">
                            {selectedArticle ? (
                                <article className="learning-article">
                                    <div className="learning-article-actions">
                                        <button type="button" className="learning-text-button" onClick={closeArticle}>
                                            <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                                            返回文章列表
                                        </button>
                                        {editing ? (
                                            <div className="learning-action-group">
                                                <button
                                                    type="button"
                                                    className="learning-button is-secondary"
                                                    disabled={saving}
                                                    onClick={() => {
                                                        setEditing(false);
                                                        setTitleDraft(selectedArticle.title);
                                                        setContentDraft(selectedArticle.content);
                                                        setSaveError('');
                                                    }}
                                                >
                                                    取消
                                                </button>
                                                <button
                                                    type="button"
                                                    className="learning-button is-primary"
                                                    disabled={saving || !titleDraft.trim()}
                                                    onClick={() => void saveArticle()}
                                                >
                                                    {saving ? '保存中…' : '保存'}
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                className="learning-button is-secondary"
                                                onClick={() => setEditing(true)}
                                            >
                                                <i className="fa-solid fa-pen" aria-hidden="true" />
                                                编辑文章
                                            </button>
                                        )}
                                    </div>

                                    {editing ? (
                                        <div className="learning-editor">
                                            <label>
                                                文章标题
                                                <input
                                                    value={titleDraft}
                                                    maxLength={200}
                                                    onChange={(event) => setTitleDraft(event.target.value)}
                                                />
                                            </label>
                                            <label>
                                                文章内容
                                                <textarea
                                                    rows={18}
                                                    value={contentDraft}
                                                    onChange={(event) => setContentDraft(event.target.value)}
                                                />
                                            </label>
                                        </div>
                                    ) : (
                                        <>
                                            <header className="learning-article-heading">
                                                {selectedArticle.tag && <span>{selectedArticle.tag}</span>}
                                                <h2>{selectedArticle.title}</h2>
                                                <small>
                                                    <i className="fa-regular fa-file-lines" aria-hidden="true" />
                                                    知识库文章
                                                </small>
                                            </header>
                                            <ArticleBody content={selectedArticle.content || '这篇文章还没有内容。'} />
                                        </>
                                    )}
                                    {saveError && (
                                        <p className="learning-save-error" role="alert">
                                            {saveError}
                                        </p>
                                    )}
                                </article>
                            ) : selectedTopic ? (
                                <>
                                    <div className="learning-article-grid">
                                        {selectedTopic.articles.map((article) => (
                                            <button
                                                type="button"
                                                className="learning-article-card"
                                                key={article.id}
                                                onClick={() => openArticle(article)}
                                            >
                                                <span className="learning-card-title">
                                                    <i className="fa-regular fa-file-lines" aria-hidden="true" />
                                                    <strong>{article.title}</strong>
                                                </span>
                                                <span className="learning-card-excerpt">
                                                    {article.content || '暂无文章摘要'}
                                                </span>
                                                {article.tag && <span className="learning-card-tag">{article.tag}</span>}
                                            </button>
                                        ))}
                                        {selectedTopic.articles.length === 0 && (
                                            <div className="learning-empty">
                                                <i className="fa-regular fa-folder-open" aria-hidden="true" />
                                                <p>这个主题下还没有文章</p>
                                            </div>
                                        )}
                                    </div>
                                    <div className="learning-topic-summary">
                                        <span>
                                            <i className="fa-regular fa-file-lines" aria-hidden="true" />
                                            {selectedTopic.articles.length} 篇文章
                                        </span>
                                        <span>
                                            <i className="fa-regular fa-bookmark" aria-hidden="true" />
                                            {selectedSubcategory.topics.length} 个主题
                                        </span>
                                    </div>
                                </>
                            ) : (
                                <div className="learning-empty">
                                    <i className="fa-solid fa-book-open" aria-hidden="true" />
                                    <p>这个分类下还没有主题</p>
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="learning-empty">
                        <i className="fa-solid fa-folder-tree" aria-hidden="true" />
                        <p>从左侧选择一个知识分类</p>
                    </div>
                )}
            </main>
        </div>
    );
}

function ArticleBody({ content }: { content: string }) {
    const blocks = content.split(/\n{2,}/).filter((block) => block.length > 0);

    return (
        <div className="learning-article-body">
            {blocks.map((block, blockIndex) => {
                const lines = block.split('\n');
                const isList = lines.every((line) => /^\s*[-*]\s+/.test(line));
                if (isList) {
                    return (
                        <ul key={blockIndex}>
                            {lines.map((line, lineIndex) => (
                                <li key={lineIndex}>{renderInline(line.replace(/^\s*[-*]\s+/, ''))}</li>
                            ))}
                        </ul>
                    );
                }

                return (
                    <p key={blockIndex}>
                        {lines.map((line, lineIndex) => (
                            <span key={lineIndex}>
                                {renderInline(line)}
                                {lineIndex < lines.length - 1 && <br />}
                            </span>
                        ))}
                    </p>
                );
            })}
        </div>
    );
}

function renderInline(text: string): ReactNode[] {
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={index}>{part.slice(2, -2)}</strong>;
        }
        return part;
    });
}
