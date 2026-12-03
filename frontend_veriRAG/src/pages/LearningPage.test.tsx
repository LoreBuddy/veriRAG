// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { wikiGet, wikiPost, wikiPut } = vi.hoisted(() => ({
    wikiGet: vi.fn(),
    wikiPost: vi.fn(),
    wikiPut: vi.fn(),
}));

vi.mock('@/utils/wikiApi', () => ({
    wikiApi: { get: wikiGet, post: wikiPost, put: wikiPut },
    wikiApiBaseUrl: 'https://wiki.example.test',
}));

import LearningPage from './LearningPage';

function node(
    id: string,
    parentId: string | null,
    level: number,
    name: string,
    content: string | null = null,
    sortOrder = 1
) {
    return { _id: id, parentId, level, name, icon: null, content, tag: null, sortOrder };
}

describe('LearningPage lazy hierarchy Loading ', () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        container = document.createElement('div');
        document.body.append(container);
        root = createRoot(container);
        wikiGet.mockImplementation((url: string, config?: { params?: { parentId?: string } }) => {
            const dataByUrl: Record<string, unknown> = {
                '/nodes/category-a/children': [node('subcategory-a', 'category-a', 2, 'Subcategory A')],
                '/nodes/subcategory-a/children': [
                    node('topic-a', 'subcategory-a', 3, 'Topic A'),
                    node('topic-second', 'subcategory-a', 3, 'Topic Second'),
                ],
                '/nodes/topic-a/children': [
                    node(
                        'article-a',
                        'topic-a',
                        4,
                        'Article A',
                        'Article content\n\n[MCP tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)'
                    ),
                ],
                '/nodes/topic-second/children': [
                    node('article-second', 'topic-second', 4, 'Existing article', 'Existing content'),
                ],
                '/nodes/category-b/children': [node('subcategory-b', 'category-b', 2, 'Subcategory B')],
                '/nodes/subcategory-b/children': [node('topic-b', 'subcategory-b', 3, 'Topic B')],
                '/nodes/topic-b/children': [node('article-b', 'topic-b', 4, 'Article B', 'Other content')],
            };
            const rootNodes = [node('category-a', null, 1, 'Category A'), node('category-b', null, 1, 'Category B')];
            const allNodes = [
                ...rootNodes,
                node('subcategory-a', 'category-a', 2, 'Subcategory A'),
                node('topic-a', 'subcategory-a', 3, 'Topic A'),
                node('topic-second', 'subcategory-a', 3, 'Topic Second'),
                node('article-a', 'topic-a', 4, 'Article A', 'Article content'),
                node('article-second', 'topic-second', 4, 'Existing article', 'Existing content'),
                node('subcategory-b', 'category-b', 2, 'Subcategory B'),
                node('topic-b', 'subcategory-b', 3, 'Topic B'),
                node('article-b', 'topic-b', 4, 'Article B', 'Other content'),
            ];
            if (url === '/nodes') {
                return Promise.resolve({
                    data: config?.params?.parentId === 'null' ? rootNodes : allNodes,
                });
            }
            if (!(url in dataByUrl)) throw new Error(`Unexpected request: ${url}`);
            return Promise.resolve({ data: dataByUrl[url] });
        });
        wikiPost.mockImplementation((
            _url: string,
            input: { parentId: string | null; name: string; content?: string }
        ) => {
            const levelByParent: Record<string, number> = {
                'category-a': 1,
                'category-b': 1,
                'subcategory-a': 2,
                'subcategory-b': 2,
                'topic-a': 3,
                'topic-second': 3,
                'topic-b': 3,
            };
            const level = input.parentId === null ? 1 : (levelByParent[input.parentId] ?? 0) + 1;
            return Promise.resolve({
                data: node('article-new', input.parentId, level, input.name, input.content ?? null),
            });
        });
        wikiPut.mockImplementation((
            _url: string,
            input: { name: string; content: string }
        ) => Promise.resolve({ data: node('article-a', 'topic-a', 4, input.name, input.content) }));
    });

    afterEach(async () => {
        await act(async () => root.unmount());
        container.remove();
        vi.clearAllMocks();
    });

    it('loads the initial path, then fetches and caches other branches on demand', async () => {
        await act(async () => {
            root.render(<LearningPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(wikiGet.mock.calls.map(([url]) => url)).toEqual([
            '/nodes',
            '/nodes/category-a/children',
            '/nodes/subcategory-a/children',
            '/nodes/topic-a/children',
        ]);

        const categoryB = Array.from(container.querySelectorAll('button')).find((button) =>
            button.textContent?.includes('Category B')
        );
        expect(categoryB).toBeDefined();
        await act(async () => {
            categoryB?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        const categoryBButton = Array.from(container.querySelectorAll('button')).find((button) =>
            button.textContent?.includes('Category B')
        );
        await act(async () => {
            categoryBButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        await act(async () => {
            categoryBButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        expect(wikiGet.mock.calls.map(([url]) => url)).toContain('/nodes/category-b/children');
        expect(wikiGet.mock.calls.filter(([url]) => url === '/nodes/category-b/children')).toHaveLength(1);

        const subcategoryB = Array.from(container.querySelectorAll('.learning-subcategory')).find((button) =>
            button.textContent?.includes('Subcategory B')
        );
        await act(async () => {
            subcategoryB?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(wikiGet.mock.calls.map(([url]) => url)).toContain('/nodes/subcategory-b/children');
        expect(wikiGet.mock.calls.map(([url]) => url)).toContain('/nodes/topic-b/children');
        expect(container.textContent).toContain('Article B');
    });

    it('renders article source links as safe external links', async () => {
        await act(async () => {
            root.render(<LearningPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        await act(async () => {
            container.querySelector<HTMLButtonElement>('.learning-article-card')?.click();
        });

        const sourceLink = container.querySelector<HTMLAnchorElement>('.learning-article-body a');
        expect(sourceLink?.textContent).toBe('MCP tools');
        expect(sourceLink?.href).toBe('https://modelcontextprotocol.io/specification/2025-11-25/server/tools');
        expect(sourceLink?.target).toBe('_blank');
        expect(sourceLink?.rel).toBe('noopener noreferrer');
    });

    it('paginates articles and resets to the first page when changing topics', async () => {
        const originalGet = wikiGet.getMockImplementation();
        wikiGet.mockImplementation((url: string, config?: { params?: { parentId?: string } }) => {
            if (url === '/nodes/topic-a/children') {
                return Promise.resolve({
                    data: Array.from({ length: 21 }, (_, index) =>
                        node(`article-${index + 1}`, 'topic-a', 4, `Article ${index + 1}`, null, index + 1)
                    ),
                });
            }
            if (!originalGet) throw new Error('Missing wiki GET mock');
            return originalGet(url, config);
        });

        await act(async () => {
            root.render(<LearningPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        const getArticleTitles = () =>
            Array.from(container.querySelectorAll('.learning-article-card strong')).map((title) => title.textContent);
        expect(getArticleTitles()).toHaveLength(10);
        expect(container.textContent).toContain('Page 1 of 3');
        expect(getArticleTitles()).toContain('Article 1');
        expect(getArticleTitles()).toContain('Article 10');

        await act(async () => {
            container.querySelector<HTMLButtonElement>('[aria-label="Next article page"]')?.click();
        });
        expect(container.textContent).toContain('Page 2 of 3');
        expect(getArticleTitles()).toHaveLength(10);
        expect(getArticleTitles()).toContain('Article 11');
        expect(getArticleTitles()).not.toContain('Article 10');

        await act(async () => {
            container.querySelector<HTMLButtonElement>('[aria-label="Next article page"]')?.click();
        });
        expect(container.textContent).toContain('Page 3 of 3');
        expect(getArticleTitles()).toEqual(['Article 21']);
        expect(container.querySelector<HTMLButtonElement>('[aria-label="Next article page"]')?.disabled).toBe(true);

        const secondTopic = Array.from(container.querySelectorAll<HTMLButtonElement>('.learning-topic-tab')).find(
            (button) => button.textContent?.includes('Topic Second')
        );
        await act(async () => {
            secondTopic?.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        expect(container.querySelector('.learning-pagination')).toBeNull();
        expect(getArticleTitles()).toEqual(['Existing article']);
    });

    it('creates an article under the selected topic and adds it to the cached list', async () => {
        await act(async () => {
            root.render(<LearningPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        const createButton = container.querySelector<HTMLButtonElement>(
            '.learning-heading-actions .learning-button.is-primary'
        );
        await act(async () => {
            createButton?.click();
        });

        const titleInput = container.querySelector<HTMLInputElement>('.learning-editor input');
        const contentInput = container.querySelector<HTMLTextAreaElement>('.learning-editor textarea');
        expect(titleInput).toBeTruthy();
        expect(contentInput).toBeTruthy();

        await act(async () => {
            if (titleInput) {
                const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
                setter?.call(titleInput, 'New article');
                titleInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
            if (contentInput) {
                const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
                setter?.call(contentInput, 'New article content');
                contentInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });

        const submitButton = Array.from(container.querySelectorAll('button')).find((button) =>
            button.textContent?.includes('Create article')
        );
        await act(async () => {
            submitButton?.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(wikiPost).toHaveBeenCalledWith('/nodes', {
            parentId: 'topic-a',
            name: 'New article',
            content: 'New article content',
            sortOrder: 2,
        });
        expect(container.textContent).toContain('New article');

        const backButton = Array.from(container.querySelectorAll('button')).find((button) =>
            button.textContent?.includes('Back to articles')
        );
        await act(async () => {
            backButton?.click();
        });
        expect(Array.from(container.querySelectorAll('.learning-article-card')).map((card) => card.textContent)).toEqual([
            expect.stringContaining('Article A'),
            expect.stringContaining('New article'),
        ]);
    });

    it('saves article edits through the nodes API and updates the article view', async () => {
        await act(async () => {
            root.render(<LearningPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        await act(async () => {
            container.querySelector<HTMLButtonElement>('.learning-article-card')?.click();
        });
        await act(async () => {
            container.querySelector<HTMLButtonElement>('.learning-article-actions .learning-button.is-secondary')?.click();
        });

        const titleInput = container.querySelector<HTMLInputElement>('.learning-editor input');
        const contentInput = container.querySelector<HTMLTextAreaElement>('.learning-editor textarea');
        await act(async () => {
            if (titleInput) {
                const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
                setter?.call(titleInput, 'Updated article');
                titleInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
            if (contentInput) {
                const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
                setter?.call(contentInput, 'Updated content');
                contentInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });
        await act(async () => {
            Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
                .find((button) => button.textContent?.trim() === 'Save')
                ?.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(wikiPut).toHaveBeenCalledWith('/nodes/article-a', {
            name: 'Updated article',
            content: 'Updated content',
        });
        expect(container.querySelector('.learning-article-heading h2')?.textContent).toBe('Updated article');
    });

    it('adds an article under the topic whose plus button was clicked', async () => {
        await act(async () => {
            root.render(<LearningPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(container.querySelector('.learning-heading .learning-button')).toBeTruthy();
        const addArticleButton = container.querySelector<HTMLButtonElement>(
            '[aria-label="Add an article under Topic Second"]'
        );
        expect(addArticleButton).toBeTruthy();

        await act(async () => {
            addArticleButton?.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        const titleInput = container.querySelector<HTMLInputElement>('.learning-editor input');
        expect(titleInput).toBeTruthy();
        await act(async () => {
            if (titleInput) {
                const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
                setter?.call(titleInput, 'Second topic article');
                titleInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });

        const submitButton = container.querySelector<HTMLButtonElement>(
            '.learning-action-group .learning-button.is-primary'
        );
        await act(async () => {
            submitButton?.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(wikiPost).toHaveBeenCalledWith('/nodes', {
            parentId: 'topic-second',
            name: 'Second topic article',
            content: '',
            sortOrder: 2,
        });
    });

    it.each([
        { label: 'L1 at the top level', parentValue: '', parentId: null, level: 1, name: 'New category' },
        { label: 'L2 under an L1 parent', parentValue: 'category-a', parentId: 'category-a', level: 2, name: 'New subcategory' },
        { label: 'L3 under an L2 parent', parentValue: 'subcategory-a', parentId: 'subcategory-a', level: 3, name: 'New topic' },
    ])('creates $label from the Add node parent picker', async ({ parentValue, parentId, level, name }) => {
        await act(async () => {
            root.render(<LearningPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        const addNodeButton = Array.from(container.querySelectorAll('button')).find(
            (button) => button.textContent?.trim() === 'Add node'
        );
        await act(async () => {
            addNodeButton?.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        const parentSelect = container.querySelector<HTMLSelectElement>('.learning-node-form select');
        expect(parentSelect).toBeTruthy();
        await act(async () => {
            if (parentSelect) {
                const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
                setter?.call(parentSelect, parentValue);
                parentSelect.dispatchEvent(new Event('change', { bubbles: true }));
            }
        });
        expect(container.textContent).toContain(`This will create a level ${level} node.`);

        const nameInput = container.querySelector<HTMLInputElement>('.learning-node-form input');
        await act(async () => {
            if (nameInput) {
                const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
                setter?.call(nameInput, name);
                nameInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });

        await act(async () => {
            container.querySelector<HTMLButtonElement>('.learning-node-form button[type="submit"]')?.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(wikiPost).toHaveBeenCalledWith('/nodes', {
            parentId,
            name,
            sortOrder: 2,
        });
    });
});
