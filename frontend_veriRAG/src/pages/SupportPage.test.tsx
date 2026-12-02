// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { apiGet, apiPatch } = vi.hoisted(() => ({ apiGet: vi.fn(), apiPatch: vi.fn() }));

vi.mock('@/utils/wikiApi', () => ({
    wikiApi: { get: apiGet, patch: apiPatch },
}));

import SupportPage from './SupportPage';

function ticket(id: string, status: 'open' | 'in_progress' | 'resolved' = 'open') {
    const issueNumber = id.split('-').at(-1);
    return {
        id,
        title: `Issue ${id}`,
        description: 'Public issue; see the linked source for the original report.',
        sourceRepository: 'modelcontextprotocol/typescript-sdk',
        sourceUrl: `https://github.com/modelcontextprotocol/typescript-sdk/issues/${issueNumber}`,
        sourceState: 'open' as const,
        status,
        priority: null,
        labels: [],
        sourceCreatedAt: '2026-11-30T12:00:00.000Z',
        createdAt: '2026-12-01T12:00:00.000Z',
        updatedAt: '2026-12-01T12:00:00.000Z',
    };
}

describe('SupportPage', () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        container = document.createElement('div');
        document.body.append(container);
        root = createRoot(container);
        apiGet.mockImplementation((url: string, config?: { params?: { page?: number } }) => {
            if (url === '/support/queue-summary') {
                return Promise.resolve({
                    data: { total: 60, open: 35, in_progress: 0, resolved: 25, high_priority: 0 },
                });
            }
            if (url === '/support/tickets') {
                const page = config?.params?.page ?? 1;
                return Promise.resolve({
                    data: {
                        tickets: Array.from({ length: 10 }, (_, index) => ticket(`sdk-${page}-${index + 1}`)),
                        total: 60,
                        page,
                        pageSize: 10,
                        pageCount: 6,
                    },
                });
            }
            throw new Error(`Unexpected request: ${url}`);
        });
    });

    afterEach(async () => {
        await act(async () => root.unmount());
        container.remove();
        vi.clearAllMocks();
    });

    it('updates local ticket fields through the Support API', async () => {
        apiPatch.mockResolvedValue({
            data: { ...ticket('sdk-1-1'), title: 'Updated title', status: 'resolved' },
        });
        await act(async () => {
            root.render(<SupportPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        const tokenInput = container.querySelector<HTMLInputElement>(
            '[aria-label="Support API write token"]'
        );
        expect(tokenInput).not.toBeNull();
        const valueSetter = Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            'value'
        )?.set;
        await act(async () => {
            if (tokenInput) {
                valueSetter?.call(tokenInput, 'write-token');
                tokenInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });
        await act(async () => {
            container.querySelector<HTMLButtonElement>('[aria-label="Edit ticket"]')?.click();
        });
        await act(async () => {
            const saveButton = Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
                .find((button) => button.textContent?.includes('Save changes'));
            saveButton?.click();
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(apiPatch).toHaveBeenCalledWith(
            '/support/tickets/sdk-1-1',
            expect.objectContaining({ title: 'Issue sdk-1-1', status: 'open' }),
            { headers: { Authorization: 'Bearer write-token' } }
        );
    });

    it('shows six pages of ten tickets and navigates to the requested page', async () => {
        await act(async () => {
            root.render(<SupportPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(container.textContent).toContain('Page 1 of 6');
        expect(container.textContent).toContain('Total tickets');
        expect(container.textContent).toContain('Issue sdk-1-1');
        expect(container.querySelectorAll('.support-ticket-item')).toHaveLength(10);

        for (let page = 2; page <= 6; page += 1) {
            await act(async () => {
                container.querySelector<HTMLButtonElement>('[aria-label="Next support ticket page"]')?.click();
                await new Promise((resolve) => setTimeout(resolve, 0));
            });
            expect(container.textContent).toContain(`Page ${page} of 6`);
        }
        expect(container.textContent).toContain('Issue sdk-6-1');
        expect(container.querySelectorAll('.support-ticket-item')).toHaveLength(10);
        expect(container.querySelector<HTMLButtonElement>('[aria-label="Next support ticket page"]')?.disabled).toBe(true);
    });

    it('links ticket details to the original public issue', async () => {
        await act(async () => {
            root.render(<SupportPage />);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        const sourceLink = container.querySelector<HTMLAnchorElement>('.support-source-link');
        expect(sourceLink?.href).toBe('https://github.com/modelcontextprotocol/typescript-sdk/issues/1');
        expect(sourceLink?.target).toBe('_blank');
        expect(sourceLink?.rel).toBe('noopener noreferrer');
        expect(container.textContent).toContain('update_ticket');
    });
});
