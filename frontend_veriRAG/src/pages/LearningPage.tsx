import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { getPublicError } from '@/utils/api';
import { wikiApi, wikiApiBaseUrl } from '@/utils/wikiApi';
import './css/learning-page.css';

interface WikiNode {
    id: string;
    parentId: string | null;
    level: number;
    name: string;
    icon: string | null;
    content: string | null;
    tag: string | null;
    sortOrder: number;
}

interface LearningArticle {
    id: string;
    title: string;
    content: string;
    tag: string;
}

interface WikiNodeUpdateResponse {
    node?: {
        name?: string;
        content?: string | null;
    };
}

interface CreateWikiNodeInput {
    parentId: string | null;
    name: string;
    content?: string;
    sortOrder: number;
}

type ChildLoadResult = { ok: true; nodes: WikiNode[] } | { ok: false; error: string };

const ROOT_PARENT_KEY = '__root__';
const ARTICLE_PAGE_SIZE = 10;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function normalizeWikiNode(value: unknown): WikiNode {
    if (!isRecord(value)) throw new Error('The knowledge node response is invalid.');
    const { _id, parentId, level, name, icon, content, tag, sortOrder } = value;
    const normalizedParentId = parentId === undefined && level === 1 ? null : parentId;
    const normalizeNullableString = (field: unknown) => {
        if (field == null) return null;
        if (typeof field === 'string') return field;
        throw new Error('The knowledge node response is invalid.');
    };
    if (
        typeof _id !== 'string' ||
        (normalizedParentId !== null && typeof normalizedParentId !== 'string') ||
        typeof level !== 'number' ||
        typeof name !== 'string' ||
        typeof sortOrder !== 'number' ||
        !Number.isFinite(sortOrder) ||
        !Number.isInteger(level) ||
        level < 1 ||
        level > 4
    ) {
        throw new Error('The knowledge node response is invalid.');
    }

    return {
        id: _id,
        parentId: normalizedParentId,
        level,
        name,
        icon: normalizeNullableString(icon),
        content: normalizeNullableString(content),
        tag: normalizeNullableString(tag),
        sortOrder,
    };
}

function normalizeWikiNodes(value: unknown): WikiNode[] {
    if (!Array.isArray(value)) throw new Error('The knowledge nodes response is invalid.');
    return value
        .map(normalizeWikiNode)
        .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id));
}

function wikiNodePath(node: WikiNode, nodesById: ReadonlyMap<string, WikiNode>): string {
    const path = [node.name];
    let parentId = node.parentId;

    while (parentId) {
        const parent = nodesById.get(parentId);
        if (!parent) break;
        path.unshift(parent.name);
        parentId = parent.parentId;
    }

    return path.join(' / ');
}

async function fetchChildren(parentId: string | null): Promise<WikiNode[]> {
    const response =
        parentId === null
            ? await wikiApi.get<unknown>('/nodes', { params: { parentId: 'null' } })
            : await wikiApi.get<unknown>(`/nodes/${encodeURIComponent(parentId)}/children`);
    return normalizeWikiNodes(response.data);
}

function errorMessage(error: unknown): string {
    if (error instanceof Error && !('response' in error)) return error.message;
    return getPublicError(error).message;
}

export default function LearningPage() {
    const [childrenByParent, setChildrenByParent] = useState<Map<string, WikiNode[]>>(new Map());
    const [nodeCatalog, setNodeCatalog] = useState<WikiNode[]>([]);
    const [nodeParentId, setNodeParentId] = useState('');
    const [nodeNameDraft, setNodeNameDraft] = useState('');
    const [nodeDialogOpen, setNodeDialogOpen] = useState(false);
    const [nodeCatalogLoading, setNodeCatalogLoading] = useState(false);
    const [nodeCatalogLoaded, setNodeCatalogLoaded] = useState(false);
    const [nodeSaving, setNodeSaving] = useState(false);
    const [nodeDialogError, setNodeDialogError] = useState('');
    const [loadingParents, setLoadingParents] = useState<Set<string>>(new Set());
    const [parentLoadErrors, setParentLoadErrors] = useState<Map<string, string>>(new Map());
    const [selectedCategoryId, setSelectedCategoryId] = useState('');
    const [selectedSubcategoryId, setSelectedSubcategoryId] = useState('');
    const [selectedTopicId, setSelectedTopicId] = useState('');
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [selectedArticle, setSelectedArticle] = useState<LearningArticle | null>(null);
    const [articlePage, setArticlePage] = useState(1);
    const [creatingArticle, setCreatingArticle] = useState(false);
    const [titleDraft, setTitleDraft] = useState('');
    const [contentDraft, setContentDraft] = useState('');
    const [editing, setEditing] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [saveError, setSaveError] = useState('');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const childrenCache = useRef(new Map<string, WikiNode[]>());
    const pendingChildren = useRef(new Map<string, Promise<ChildLoadResult>>());
    const selectionAttempt = useRef(0);
    const learningScrollAreaRef = useRef<HTMLDivElement>(null);

    const loadChildren = useCallback(async (parentId: string | null, force = false): Promise<ChildLoadResult> => {
        const key = parentId ?? ROOT_PARENT_KEY;
        const cached = childrenCache.current.get(key);
        if (!force && cached) return { ok: true, nodes: cached };

        const pending = pendingChildren.current.get(key);
        if (pending) return pending;

        setLoadingParents((current) => new Set(current).add(key));
        setParentLoadErrors((current) => {
            const next = new Map(current);
            next.delete(key);
            return next;
        });

        const request = (async (): Promise<ChildLoadResult> => {
            try {
                const nodes = await fetchChildren(parentId);
                childrenCache.current.set(key, nodes);
                setChildrenByParent((current) => new Map(current).set(key, nodes));
                return { ok: true, nodes };
            } catch (reason: unknown) {
                const message = errorMessage(reason);
                setParentLoadErrors((current) => new Map(current).set(key, message));
                return { ok: false, error: message };
            } finally {
                pendingChildren.current.delete(key);
                setLoadingParents((current) => {
                    const next = new Set(current);
                    next.delete(key);
                    return next;
                });
            }
        })();
        pendingChildren.current.set(key, request);
        return request;
    }, []);

    useEffect(() => {
        let stale = false;

        const loadInitialBranch = async () => {
            setLoading(true);
            setError('');
            try {
                if (loadAttempt > 0) {
                    childrenCache.current.clear();
                    setChildrenByParent(new Map());
                    setParentLoadErrors(new Map());
                }

                const roots = await loadChildren(null, loadAttempt > 0);
                if (stale) return;
                if (!roots.ok) throw new Error(roots.error);

                const firstCategory = roots.nodes[0];
                setSelectedCategoryId(firstCategory?.id ?? '');
                if (!firstCategory) return;

                setExpandedCategories(new Set([firstCategory.id]));
                const subcategories = await loadChildren(firstCategory.id, loadAttempt > 0);
                if (stale) return;
                if (!subcategories.ok) throw new Error(subcategories.error);

                const firstSubcategory = subcategories.nodes[0];
                setSelectedSubcategoryId(firstSubcategory?.id ?? '');
                if (!firstSubcategory) return;

                const topics = await loadChildren(firstSubcategory.id, loadAttempt > 0);
                if (stale) return;
                if (!topics.ok) throw new Error(topics.error);

                const firstTopic = topics.nodes[0];
                setSelectedTopicId(firstTopic?.id ?? '');
                if (firstTopic) {
                    const articles = await loadChildren(firstTopic.id, loadAttempt > 0);
                    if (stale) return;
                    if (!articles.ok) throw new Error(articles.error);
                }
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

        void loadInitialBranch();
        return () => {
            stale = true;
        };
    }, [loadAttempt, loadChildren]);

    const rootNodes = childrenByParent.get(ROOT_PARENT_KEY) ?? [];
    const selectedCategory = rootNodes.find((category) => category.id === selectedCategoryId);
    const subcategories = selectedCategory ? childrenByParent.get(selectedCategory.id) ?? [] : [];
    const selectedSubcategory = subcategories.find((subcategory) => subcategory.id === selectedSubcategoryId);
    const topics = selectedSubcategory ? childrenByParent.get(selectedSubcategory.id) ?? [] : [];
    const selectedTopic = topics.find((topic) => topic.id === selectedTopicId);
    const articles = selectedTopic ? childrenByParent.get(selectedTopic.id) ?? [] : [];
    const articlePageCount = Math.max(1, Math.ceil(articles.length / ARTICLE_PAGE_SIZE));
    const currentArticlePage = Math.min(articlePage, articlePageCount);
    const visibleArticles = articles.slice(
        (currentArticlePage - 1) * ARTICLE_PAGE_SIZE,
        currentArticlePage * ARTICLE_PAGE_SIZE
    );
    const nodeCatalogById = new Map<string, WikiNode>(
        nodeCatalog.map((node): [string, WikiNode] => [node.id, node])
    );
    const nodeParentOptions = nodeCatalog
        .filter((node) => node.level < 3)
        .sort((left, right) => left.level - right.level || left.sortOrder - right.sortOrder || left.name.localeCompare(right.name));
    const selectedNodeParent = nodeParentId ? nodeCatalogById.get(nodeParentId) : undefined;
    const loadedArticleCount = useMemo(
        () =>
            Array.from(childrenByParent.values()).reduce(
                (total, nodes) => total + nodes.filter((node) => node.level === 4).length,
                0
            ),
        [childrenByParent]
    );

    const selectSubcategory = async (categoryId: string, subcategoryId: string, force = false) => {
        const attempt = ++selectionAttempt.current;
        setSelectedCategoryId(categoryId);
        setSelectedSubcategoryId(subcategoryId);
        setSelectedTopicId('');
        setArticlePage(1);
        setExpandedCategories((current) => new Set(current).add(categoryId));
        setSelectedArticle(null);
        setCreatingArticle(false);
        setEditing(false);
        setSaveError('');

        const result = await loadChildren(subcategoryId, force);
        if (!result.ok || selectionAttempt.current !== attempt) return;

        const firstTopic = result.nodes[0];
        setSelectedTopicId(firstTopic?.id ?? '');
        if (firstTopic) await loadChildren(firstTopic.id, force);
    };

    const selectTopic = (topicId: string) => {
        selectionAttempt.current += 1;
        setSelectedTopicId(topicId);
        setArticlePage(1);
        setSelectedArticle(null);
        setCreatingArticle(false);
        setEditing(false);
        setSaveError('');
        void loadChildren(topicId);
    };

    const openArticle = (article: LearningArticle) => {
        setSelectedArticle(article);
        setCreatingArticle(false);
        setTitleDraft(article.title);
        setContentDraft(article.content);
        setEditing(false);
        setSaveError('');
    };

    const closeArticle = () => {
        setSelectedArticle(null);
        setCreatingArticle(false);
        setEditing(false);
        setSaveError('');
    };

    const navigateArticlePage = (page: number) => {
        setArticlePage(page);
        if (learningScrollAreaRef.current) learningScrollAreaRef.current.scrollTop = 0;
    };

    const startNewArticle = async (topicId = selectedTopicId) => {
        const topic = topics.find((item) => item.id === topicId);
        if (!topic) return;

        const attempt = ++selectionAttempt.current;
        setSelectedTopicId(topicId);
        setSelectedArticle(null);
        setCreatingArticle(false);
        setEditing(false);
        setSaveError('');

        const result = await loadChildren(topicId);
        if (!result.ok || selectionAttempt.current !== attempt) return;

        setCreatingArticle(true);
        setTitleDraft('');
        setContentDraft('');
        setEditing(true);
    };

    const openNodeDialog = async () => {
        setNodeDialogOpen(true);
        setNodeCatalogLoading(true);
        setNodeCatalogLoaded(false);
        setNodeDialogError('');
        setNodeParentId('');
        setNodeNameDraft('');

        try {
            const response = await wikiApi.get<unknown>('/nodes');
            setNodeCatalog(normalizeWikiNodes(response.data));
            setNodeCatalogLoaded(true);
        } catch (reason: unknown) {
            setNodeDialogError(errorMessage(reason));
        } finally {
            setNodeCatalogLoading(false);
        }
    };

    const addNode = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const name = nodeNameDraft.trim();
        if (!name || nodeSaving || !nodeCatalogLoaded) return;

        const parent = nodeParentId ? nodeCatalogById.get(nodeParentId) : undefined;
        if (nodeParentId && !parent) {
            setNodeDialogError('Select a valid parent node.');
            return;
        }
        if (parent && parent.level >= 3) {
            setNodeDialogError('Level 4 articles must be added from their level 3 topic.');
            return;
        }

        const parentId = parent?.id ?? null;
        const level = parent ? parent.level + 1 : 1;
        const sortOrder =
            nodeCatalog.reduce(
                (nextOrder, node) =>
                    node.parentId === parentId ? Math.max(nextOrder, node.sortOrder + 1) : nextOrder,
                1
            );
        setNodeSaving(true);
        setNodeDialogError('');

        try {
            const response = await wikiApi.post<unknown>('/nodes', { parentId, name, sortOrder });
            const createdNode = normalizeWikiNode(response.data);
            if (createdNode.parentId !== parentId || createdNode.level !== level) {
                throw new Error('The server returned an invalid knowledge node.');
            }

            setNodeCatalog((current) => [...current, createdNode]);
            const parentKey = parentId ?? ROOT_PARENT_KEY;
            setChildrenByParent((current) => {
                if (!current.has(parentKey)) return current;
                const updatedNodes = [...(current.get(parentKey) ?? []), createdNode].sort(
                    (left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id)
                );
                childrenCache.current.set(parentKey, updatedNodes);
                return new Map(current).set(parentKey, updatedNodes);
            });
            setNodeDialogOpen(false);
        } catch (reason: unknown) {
            setNodeDialogError(errorMessage(reason));
        } finally {
            setNodeSaving(false);
        }
    };

    const saveArticle = async () => {
        if (!titleDraft.trim()) return;

        setSaving(true);
        setSaveError('');
        try {
            if (creatingArticle) {
                if (!selectedTopic) throw new Error('Select a topic before creating an article.');
                const input: CreateWikiNodeInput = {
                    parentId: selectedTopic.id,
                    name: titleDraft.trim(),
                    content: contentDraft,
                    sortOrder: articles.reduce((nextOrder, article) => Math.max(nextOrder, article.sortOrder + 1), 1),
                };
                const response = await wikiApi.post<unknown>('/nodes', input);
                const createdNode = normalizeWikiNode(response.data);
                if (createdNode.parentId !== selectedTopic.id || createdNode.level !== 4) {
                    throw new Error('The server returned an invalid article.');
                }

                const createdArticle: LearningArticle = {
                    id: createdNode.id,
                    title: createdNode.name,
                    content: createdNode.content ?? '',
                    tag: createdNode.tag ?? '',
                };
                setArticlePage(Math.floor(articles.length / ARTICLE_PAGE_SIZE) + 1);
                setChildrenByParent((current) => {
                    const next = new Map(current);
                    const updatedNodes = [...(current.get(selectedTopic.id) ?? []), createdNode].sort(
                        (left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id)
                    );
                    next.set(selectedTopic.id, updatedNodes);
                    childrenCache.current.set(selectedTopic.id, updatedNodes);
                    return next;
                });
                setSelectedArticle(createdArticle);
                setCreatingArticle(false);
                setTitleDraft(createdArticle.title);
                setContentDraft(createdArticle.content);
                setEditing(false);
                return;
            }

            if (!selectedArticle) return;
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
            setChildrenByParent((current) => {
                const next = new Map(current);
                for (const [parentKey, nodes] of current) {
                    const articleIndex = nodes.findIndex((node) => node.id === savedArticle.id);
                    if (articleIndex === -1) continue;

                    const updatedNodes = [...nodes];
                    updatedNodes[articleIndex] = {
                        ...updatedNodes[articleIndex],
                        name: savedArticle.title,
                        content: savedArticle.content,
                    };
                    next.set(parentKey, updatedNodes);
                    childrenCache.current.set(parentKey, updatedNodes);
                }
                return next;
            });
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
                <span>Loading Level of knowledge…</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="learning-state">
                <div className="learning-state-card" role="alert">
                    <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                    <h1>Unable to load learning content</h1>
                    <p>{error}</p>
                    <button
                        type="button"
                        className="learning-button is-primary"
                        onClick={() => setLoadAttempt((attempt) => attempt + 1)}
                    >
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="learning-page">
            <aside
                className={`learning-tree-sidebar${sidebarCollapsed ? ' is-collapsed' : ''}`}
                aria-label="Learning content level"
            >
                <div className="learning-tree-header">
                    <div className="learning-tree-brand">
                        <span className="learning-tree-brand-icon">
                            <i className="fa-solid fa-book-open" aria-hidden="true" />
                        </span>
                        {!sidebarCollapsed && (
                            <span>
                                <strong>Learning</strong>
                                <small>{loadedArticleCount} Loaded article</small>
                            </span>
                        )}
                    </div>
                    <button
                        type="button"
                        className="learning-collapse-button"
                        aria-label={sidebarCollapsed ? 'Expand Layerbar' : 'Collapse Level Sidebar'}
                        title={sidebarCollapsed ? 'Expand Layerbar' : 'Collapse Level Sidebar'}
                        onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
                    >
                        <i
                            className={`fa-solid ${sidebarCollapsed ? 'fa-angles-right' : 'fa-angles-left'}`}
                            aria-hidden="true"
                        />
                    </button>
                </div>

                <nav className="learning-tree" aria-label="Classification of knowledge">
                    {rootNodes.map((category) => {
                        const expanded = expandedCategories.has(category.id);
                        const activeCategory = category.id === selectedCategoryId;
                        const categorySubcategories = childrenByParent.get(category.id) ?? [];
                        const categoryLoadError = parentLoadErrors.get(category.id);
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
                                            void loadChildren(category.id);
                                            return;
                                        }
                                        const willExpand = !expandedCategories.has(category.id);
                                        setExpandedCategories((current) => {
                                            const next = new Set(current);
                                            if (willExpand) next.add(category.id);
                                            else next.delete(category.id);
                                            return next;
                                        });
                                        if (willExpand) void loadChildren(category.id);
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
                                        {loadingParents.has(category.id) && (
                                            <p className="learning-tree-empty" role="status">Loading …</p>
                                        )}
                                        {categoryLoadError && (
                                            <p className="learning-tree-empty" role="alert">
                                                {categoryLoadError}{' '}
                                                <button type="button" onClick={() => void loadChildren(category.id, true)}>
                                                    Retry
                                                </button>
                                            </p>
                                        )}
                                        {categorySubcategories.map((subcategory) => {
                                            const active = subcategory.id === selectedSubcategoryId;
                                            return (
                                                <button
                                                    type="button"
                                                    className={`learning-subcategory${active ? ' is-active' : ''}`}
                                                    key={subcategory.id}
                                                    aria-current={active ? 'page' : undefined}
                                                    onClick={() => void selectSubcategory(category.id, subcategory.id)}
                                                >
                                                    <i className="fa-regular fa-folder-open" aria-hidden="true" />
                                                    <span>{subcategory.name}</span>
                                                </button>
                                            );
                                        })}
                                        {childrenByParent.has(category.id) &&
                                            categorySubcategories.length === 0 &&
                                            !categoryLoadError && (
                                            <p className="learning-tree-empty">No child classification for now</p>
                                        )}
                                    </div>
                                )}
                            </section>
                        );
                    })}
                    {rootNodes.length === 0 && (
                        <p className="learning-tree-empty">There is no demonstrated level of knowledge for the moment</p>
                    )}
                </nav>
            </aside>

            <main className="learning-content">
                <header className="learning-heading">
                    <div className="learning-heading-copy">
                        <span className="learning-eyebrow">KNOWLEDGE LIBRARY</span>
                        <h1>{selectedSubcategory?.name ?? 'Learning'}</h1>
                        <p>
                            {selectedSubcategory
                                ? `${selectedCategory?.name ?? 'Knowledge base'} · ${topics.length} A theme.`
                                : 'Browse the knowledge hierarchy or add a node.'}
                        </p>
                    </div>
                    <div className="learning-heading-actions">
                        {selectedTopic && (
                            <button
                                type="button"
                                className="learning-button is-primary"
                                disabled={saving || editing}
                                onClick={() => void startNewArticle()}
                            >
                                <i className="fa-solid fa-plus" aria-hidden="true" />
                                Add article
                            </button>
                        )}
                        <button
                            type="button"
                            className="learning-button is-secondary"
                            disabled={nodeSaving}
                            onClick={() => void openNodeDialog()}
                        >
                            <i className="fa-solid fa-folder-plus" aria-hidden="true" />
                            Add node
                        </button>
                    </div>
                </header>
                {selectedSubcategory ? (
                    <>
                        {topics.length > 0 && (
                            <nav className="learning-topic-tabs" aria-label="Theme">
                                {topics.map((topic) => {
                                    const active = topic.id === selectedTopicId;
                                    return (
                                        <div className="learning-topic-item" key={topic.id}>
                                            <button
                                                type="button"
                                                className={`learning-topic-tab${active ? ' is-active' : ''}`}
                                                aria-current={active ? 'page' : undefined}
                                                disabled={saving || editing}
                                                onClick={() => selectTopic(topic.id)}
                                            >
                                                <i className="fa-regular fa-bookmark" aria-hidden="true" />
                                                {topic.name}
                                            </button>
                                            <button
                                                type="button"
                                                className="learning-topic-add"
                                                aria-label={`Add an article under ${topic.name}`}
                                                title={`Add an article under ${topic.name}`}
                                                disabled={saving || editing}
                                                onClick={() => void startNewArticle(topic.id)}
                                            >
                                                <i className="fa-solid fa-plus" aria-hidden="true" />
                                            </button>
                                        </div>
                                    );
                                })}
                            </nav>
                        )}

                        <div className="learning-scroll-area" ref={learningScrollAreaRef}>
                            {selectedArticle || creatingArticle ? (
                                <article className="learning-article">
                                    <div className="learning-article-actions">
                                        <button
                                            type="button"
                                            className="learning-text-button"
                                            disabled={saving}
                                            onClick={closeArticle}
                                        >
                                            <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                                            Back to articles
                                        </button>
                                        {editing ? (
                                            <div className="learning-action-group">
                                                <button
                                                    type="button"
                                                    className="learning-button is-secondary"
                                                    disabled={saving}
                                                    onClick={() => {
                                                        if (creatingArticle) {
                                                            closeArticle();
                                                        } else if (selectedArticle) {
                                                            setEditing(false);
                                                            setTitleDraft(selectedArticle.title);
                                                            setContentDraft(selectedArticle.content);
                                                            setSaveError('');
                                                        }
                                                    }}
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="button"
                                                    className="learning-button is-primary"
                                                    disabled={saving || !titleDraft.trim()}
                                                    onClick={() => void saveArticle()}
                                                >
                                                    {saving ? (creatingArticle ? 'Creating…' : 'Saving…') : creatingArticle ? 'Create article' : 'Save'}
                                                </button>
                                            </div>
                                        ) : selectedArticle ? (
                                            <button
                                                type="button"
                                                className="learning-button is-secondary"
                                                onClick={() => setEditing(true)}
                                            >
                                                <i className="fa-solid fa-pen" aria-hidden="true" />
                                                Edit article
                                            </button>
                                        ) : null}
                                    </div>

                                    {editing ? (
                                        <div className="learning-editor">
                                            <label>
                                                Article Title
                                                <input
                                                    value={titleDraft}
                                                    maxLength={200}
                                                    onChange={(event) => setTitleDraft(event.target.value)}
                                                />
                                            </label>
                                            <label>
                                                Articles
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
                                                {selectedArticle?.tag && <span>{selectedArticle.tag}</span>}
                                                <h2>{selectedArticle?.title}</h2>
                                                <small>
                                                    <i className="fa-regular fa-file-lines" aria-hidden="true" />
                                                    Knowledge-base articles
                                                </small>
                                            </header>
                                            <ArticleBody content={selectedArticle?.content || 'This article is not yet available.'} />
                                        </>
                                    )}
                                    {saveError && (
                                        <p className="learning-save-error" role="alert">
                                            {saveError}
                                        </p>
                                    )}
                                </article>
                            ) : selectedTopic && loadingParents.has(selectedTopic.id) ? (
                                <div className="learning-state" role="status">
                                    <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                                    <span>Loading Articles…</span>
                                </div>
                            ) : selectedTopic && parentLoadErrors.has(selectedTopic.id) ? (
                                <div className="learning-empty" role="alert">
                                    <p>{parentLoadErrors.get(selectedTopic.id)}</p>
                                    <button
                                        type="button"
                                        className="learning-button is-secondary"
                                        onClick={() => void loadChildren(selectedTopic.id, true)}
                                    >
                                        Retry
                                    </button>
                                </div>
                            ) : selectedTopic && childrenByParent.has(selectedTopic.id) ? (
                                <>
                                    <div className="learning-article-grid">
                                        {visibleArticles.map((article) => (
                                            <button
                                                type="button"
                                                className="learning-article-card"
                                                key={article.id}
                                                onClick={() =>
                                                    openArticle({
                                                        id: article.id,
                                                        title: article.name,
                                                        content: article.content ?? '',
                                                        tag: article.tag ?? '',
                                                    })
                                                }
                                            >
                                                <span className="learning-card-title">
                                                    <i className="fa-regular fa-file-lines" aria-hidden="true" />
                                                    <strong>{article.name}</strong>
                                                </span>
                                                <span className="learning-card-excerpt">
                                                    {article.content || 'No summary article available'}
                                                </span>
                                                {article.tag && <span className="learning-card-tag">{article.tag}</span>}
                                            </button>
                                        ))}
                                        {articles.length === 0 && (
                                            <div className="learning-empty">
                                                <i className="fa-regular fa-folder-open" aria-hidden="true" />
                                                <p>There is no article on this subject.</p>
                                            </div>
                                        )}
                                    </div>
                                    {articlePageCount > 1 && (
                                        <nav className="learning-pagination" aria-label="Article pagination">
                                            <button
                                                type="button"
                                                className="learning-button is-secondary"
                                                aria-label="Previous article page"
                                                disabled={currentArticlePage === 1}
                                                onClick={() => navigateArticlePage(currentArticlePage - 1)}
                                            >
                                                <i className="fa-solid fa-chevron-left" aria-hidden="true" />
                                                Previous
                                            </button>
                                            <span aria-live="polite">
                                                Page {currentArticlePage} of {articlePageCount}
                                            </span>
                                            <button
                                                type="button"
                                                className="learning-button is-secondary"
                                                aria-label="Next article page"
                                                disabled={currentArticlePage === articlePageCount}
                                                onClick={() => navigateArticlePage(currentArticlePage + 1)}
                                            >
                                                Next
                                                <i className="fa-solid fa-chevron-right" aria-hidden="true" />
                                            </button>
                                        </nav>
                                    )}
                                    <div className="learning-topic-summary">
                                        <span>
                                            <i className="fa-regular fa-file-lines" aria-hidden="true" />
                                            {articles.length} Articles
                                        </span>
                                        <span>
                                            <i className="fa-regular fa-bookmark" aria-hidden="true" />
                                            {topics.length} A theme.
                                        </span>
                                    </div>
                                </>
                            ) : loadingParents.has(selectedSubcategory.id) ? (
                                <div className="learning-state" role="status">
                                    <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                                    <span>Loading Theme…</span>
                                </div>
                            ) : parentLoadErrors.has(selectedSubcategory.id) ? (
                                <div className="learning-empty" role="alert">
                                    <p>{parentLoadErrors.get(selectedSubcategory.id)}</p>
                                    <button
                                        type="button"
                                        className="learning-button is-secondary"
                                        onClick={() => void selectSubcategory(selectedCategory?.id ?? '', selectedSubcategory.id, true)}
                                    >
                                        Retry
                                    </button>
                                </div>
                            ) : childrenByParent.has(selectedSubcategory.id) && topics.length === 0 ? (
                                <div className="learning-empty">
                                    <i className="fa-solid fa-book-open" aria-hidden="true" />
                                    <p>There is no subject in this category.</p>
                                </div>
                            ) : (
                                <div className="learning-empty">
                                    <i className="fa-solid fa-book-open" aria-hidden="true" />
                                    <p>Select a theme to view articles</p>
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="learning-empty">
                        <i className="fa-solid fa-folder-tree" aria-hidden="true" />
                        <p>Select a knowledge classification from the left</p>
                    </div>
                )}
            </main>
            {nodeDialogOpen && (
                <div
                    className="learning-node-overlay"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !nodeSaving) setNodeDialogOpen(false);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape' && !nodeSaving) setNodeDialogOpen(false);
                    }}
                >
                    <section
                        className="learning-node-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="learning-node-dialog-title"
                    >
                        <div className="learning-node-dialog-header">
                            <div>
                                <h2 id="learning-node-dialog-title">Add node</h2>
                                <p>Choose a parent to create a level 1, 2, or 3 node.</p>
                            </div>
                            <button
                                type="button"
                                className="learning-node-close"
                                aria-label="Close add node dialog"
                                disabled={nodeSaving}
                                onClick={() => setNodeDialogOpen(false)}
                            >
                                <i className="fa-solid fa-xmark" aria-hidden="true" />
                            </button>
                        </div>
                        {nodeCatalogLoading ? (
                            <div className="learning-state" role="status">
                                <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                                <span>Loading available parents…</span>
                            </div>
                        ) : !nodeCatalogLoaded ? (
                            <div className="learning-empty" role="alert">
                                <p>{nodeDialogError || 'Unable to load parent nodes.'}</p>
                                <div className="learning-node-dialog-actions">
                                    <button
                                        type="button"
                                        className="learning-button is-secondary"
                                        onClick={() => void openNodeDialog()}
                                    >
                                        Retry
                                    </button>
                                    <button
                                        type="button"
                                        className="learning-button is-secondary"
                                        onClick={() => setNodeDialogOpen(false)}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form className="learning-node-form" onSubmit={(event) => void addNode(event)}>
                                <label>
                                    Parent node
                                    <select
                                        value={nodeParentId}
                                        disabled={nodeSaving}
                                        onChange={(event) => setNodeParentId(event.target.value)}
                                    >
                                        <option value="">Top level (creates L1)</option>
                                        {nodeParentOptions.map((parent) => (
                                            <option key={parent.id} value={parent.id}>
                                                {`L${parent.level}: ${wikiNodePath(parent, nodeCatalogById)} (creates L${parent.level + 1})`}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <p className="learning-node-level">
                                    This will create a level {selectedNodeParent ? selectedNodeParent.level + 1 : 1} node.
                                </p>
                                <label>
                                    Node name
                                    <input
                                        autoFocus
                                        value={nodeNameDraft}
                                        maxLength={200}
                                        disabled={nodeSaving}
                                        onChange={(event) => setNodeNameDraft(event.target.value)}
                                    />
                                </label>
                                {nodeDialogError && (
                                    <p className="learning-save-error" role="alert">
                                        {nodeDialogError}
                                    </p>
                                )}
                                <div className="learning-node-dialog-actions">
                                    <button
                                        type="button"
                                        className="learning-button is-secondary"
                                        disabled={nodeSaving}
                                        onClick={() => setNodeDialogOpen(false)}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="learning-button is-primary"
                                        disabled={nodeSaving || !nodeNameDraft.trim()}
                                    >
                                        {nodeSaving ? 'Adding…' : 'Add node'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </section>
                </div>
            )}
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
    return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s]+)/g).map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={index}>{part.slice(2, -2)}</strong>;
        }
        const markdownLink = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
        const href = markdownLink?.[2] ?? (/^https?:\/\/[^\s]+$/.test(part) ? part : null);
        if (href) {
            return (
                <a key={index} href={href} target="_blank" rel="noopener noreferrer">
                    {markdownLink?.[1] ?? part}
                </a>
            );
        }
        return part;
    });
}
