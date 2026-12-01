// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { wikiGet } = vi.hoisted(() => ({ wikiGet: vi.fn() }));

vi.mock('@/utils/wikiApi', () => ({
    wikiApi: { get: wikiGet },
    wikiApiBaseUrl: 'https://wiki.example.test',
}));

import LearningPage from './LearningPage';

function node(
    id: string,
    parentId: string | null,
    level: number,
    name: string,
    content: string | null = null
) {
    return { _id: id, parentId, level, name, icon: null, content, tag: null, sortOrder: 1 };
}

describe('LearningPage lazy hierarchy loading', () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        container = document.createElement('div');
        document.body.append(container);
        root = createRoot(container);
        wikiGet.mockImplementation((url: string) => {
            const dataByUrl: Record<string, unknown> = {
                '/nodes': [node('category-a', null, 1, 'Category A'), node('category-b', null, 1, 'Category B')],
                '/nodes/category-a/children': [node('subcategory-a', 'category-a', 2, 'Subcategory A')],
                '/nodes/subcategory-a/children': [node('topic-a', 'subcategory-a', 3, 'Topic A')],
                '/nodes/topic-a/children': [node('article-a', 'topic-a', 4, 'Article A', 'Article content')],
                '/nodes/category-b/children': [node('subcategory-b', 'category-b', 2, 'Subcategory B')],
                '/nodes/subcategory-b/children': [node('topic-b', 'subcategory-b', 3, 'Topic B')],
                '/nodes/topic-b/children': [node('article-b', 'topic-b', 4, 'Article B', 'Other content')],
            };
            if (!(url in dataByUrl)) throw new Error(`Unexpected request: ${url}`);
            return Promise.resolve({ data: dataByUrl[url] });
        });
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
});
