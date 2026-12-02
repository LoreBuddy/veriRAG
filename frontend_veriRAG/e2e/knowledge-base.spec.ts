import { expect, test } from '@playwright/test';

test('admin can upload, inspect, search, and delete a knowledge document', async ({ page }) => {
  const document = {
    filename: 'guide.pdf',
    file_type: 'PDF',
    chunk_count: 7,
    document_id: 'document-1',
    current_version_id: 'version-1',
    pending_version_id: null,
    version_number: 1,
    status: 'ready',
    parent_chunk_count: 2,
    size_bytes: 4096,
    uploaded_at: '2026-11-19T00:00:00Z',
  };
  const uploadSteps = [
    { key: 'upload', label: 'Document upload', percent: 100, status: 'completed', message: 'Upload complete' },
    { key: 'reserve', label: 'Preparing candidate version', percent: 100, status: 'completed', message: 'Reserved' },
    {
      key: 'parse',
      label: 'Parse and version chunks',
      percent: 100,
      status: 'completed',
      message: 'Parsed',
    },
    {
      key: 'parent_store',
      label: 'Writing candidate parent chunks',
      percent: 100,
      status: 'completed',
      message: 'Written',
    },
    {
      key: 'vector_store',
      label: 'Writing candidate embeddings',
      percent: 100,
      status: 'completed',
      message: 'Written',
    },
    {
      key: 'verify',
      label: 'Verifying index consistency',
      percent: 100,
      status: 'completed',
      message: 'Verified',
    },
    {
      key: 'publish',
      label: 'Publish the new version atomically',
      percent: 100,
      status: 'completed',
      message: 'Published',
    },
  ];
  let catalog: (typeof document)[] = [];
  let uploadStarted = false;
  let deleteStarted = false;

  await page.route('**/auth/refresh', async (route) => {
    await route.fulfill({
      json: { access_token: 'knowledge-base-token', username: 'admin-user', role: 'admin' },
    });
  });
  await page.route('**/health/ready', async (route) => {
    await route.fulfill({
      status: 503,
      json: {
        status: 'not_ready',
        indexing_worker: {
          required: true,
          ready: false,
          fresh_workers: 0,
          queue_counts: { index_pending: 1 },
          latest_heartbeat_at: null,
        },
      },
    });
  });
  await page.route('**/v1/capabilities', async (route) => {
    await route.fulfill({
      json: { schema_version: 1, catalog_hash: 'c'.repeat(64), skills: [], tools: [] },
    });
  });
  await page.route('**/v1/threads', async (route) => {
    await route.fulfill({ json: { threads: [] } });
  });
  await page.route('**/documents', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    await route.fulfill({ json: { documents: catalog } });
  });
  await page.route('**/documents/upload/jobs', async (route) => {
    await route.fulfill({ json: [] });
  });
  await page.route('**/documents/upload/jobs/upload-job-1', async (route) => {
    await route.fulfill({
      json: {
        job_id: 'upload-job-1',
        filename: document.filename,
        status: 'completed',
        current_step: 'publish',
        message: 'Document version published successfully',
        document_id: document.document_id,
        document_version_id: document.current_version_id,
        total_chunks: document.chunk_count,
        processed_chunks: document.chunk_count,
        attempts: 1,
        max_attempts: 3,
        execution_fence: 1,
        created_at: '2026-11-19T00:00:00Z',
        updated_at: '2026-11-19T00:00:01Z',
        steps: uploadSteps,
      },
    });
  });
  await page.route('**/documents/upload/async', async (route) => {
    uploadStarted = true;
    catalog = [document];
    await route.fulfill({
      status: 202,
      json: {
        job_id: 'upload-job-1',
        filename: document.filename,
        message: 'File uploaded; candidate version queued for indexing',
        document_id: document.document_id,
        document_version_id: document.current_version_id,
        version_number: document.version_number,
        status: 'pending',
      },
    });
  });
  await page.route('**/documents/delete/jobs', async (route) => {
    await route.fulfill({ json: [] });
  });
  await page.route('**/documents/delete/jobs/delete-job-1', async (route) => {
    await route.fulfill({
      json: {
        job_id: 'delete-job-1',
        filename: document.filename,
        document_id: document.document_id,
        document_version_id: document.current_version_id,
        status: 'completed',
        current_step: 'finalize',
        message: 'Document data has been permanently cleaned up',
        total_chunks: 1,
        processed_chunks: 1,
        attempts: 1,
        max_attempts: 3,
        execution_fence: 1,
        created_at: '2026-11-19T00:00:02Z',
        updated_at: '2026-11-19T00:00:03Z',
        steps: [
          {
            key: 'prepare',
            label: 'Revoke retrieval scope atomically',
            percent: 100,
            status: 'completed',
            message: '',
          },
          { key: 'milvus', label: 'Clean the vector index', percent: 100, status: 'completed', message: '' },
          {
            key: 'parent_store',
            label: 'Clean parent chunks and cache',
            percent: 100,
            status: 'completed',
            message: '',
          },
          {
            key: 'object_store',
            label: 'Clean version objects',
            percent: 100,
            status: 'completed',
            message: '',
          },
          {
            key: 'finalize',
            label: 'Confirm cleanup status',
            percent: 100,
            status: 'completed',
            message: '',
          },
        ],
      },
    });
  });
  await page.route('**/documents/delete/async/guide.pdf', async (route) => {
    deleteStarted = true;
    catalog = [];
    await route.fulfill({
      status: 202,
      json: {
        job_id: 'delete-job-1',
        filename: document.filename,
        message: 'guide.pdf was removed from retrieval and physical cleanup is queued',
      },
    });
  });

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Knowledge Base', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Knowledge Base', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'All documents' })).toBeVisible();
  await expect(page.getByText('Indexing Worker Not ready', { exact: false })).toBeVisible();
  await expect(page.getByText('The Knowledge Base is empty')).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({
    name: document.filename,
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7'),
  });
  await expect(page.locator('.selected-file').getByText('guide.pdf')).toBeVisible();
  await page.getByRole('button', { name: 'Start upload' }).click();

  await expect.poll(() => uploadStarted).toBe(true);
  await expect(page.getByText('Atom-enabled v1')).toBeVisible();
  await expect(page.locator('.document-chunks')).toHaveText('7');
  await page.getByRole('searchbox', { name: 'Search Knowledge Base documents' }).fill('missing');
  await expect(page.getByText('No matching documents')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search Knowledge Base documents' }).fill('guide');
  await expect(page.getByText('guide.pdf')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search Knowledge Base documents' }).fill('');

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete document guide.pdf' }).click();
  await expect.poll(() => deleteStarted).toBe(true);
  await expect(page.getByText('The Knowledge Base is empty')).toBeVisible();
});

test('knowledge base content scrolls within the page viewport', async ({ page }) => {
  const documents = Array.from({ length: 24 }, (_, index) => ({
    filename: `guide-${index}.pdf`,
    file_type: 'PDF',
    chunk_count: 7,
    document_id: `document-${index}`,
    current_version_id: `version-${index}`,
    pending_version_id: null,
    version_number: 1,
    status: 'ready',
    parent_chunk_count: 2,
    size_bytes: 4096,
    uploaded_at: '2026-11-19T00:00:00Z',
  }));

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route('**/auth/refresh', async (route) => {
    await route.fulfill({
      json: { access_token: 'knowledge-base-token', username: 'admin-user', role: 'admin' },
    });
  });
  await page.route('**/health/ready', async (route) => {
    await route.fulfill({
      json: {
        status: 'ready',
        indexing_worker: {
          required: true,
          ready: true,
          fresh_workers: 1,
          queue_counts: { index_pending: 0 },
          latest_heartbeat_at: '2026-11-19T00:00:00Z',
        },
      },
    });
  });
  await page.route('**/v1/capabilities', async (route) => {
    await route.fulfill({
      json: { schema_version: 1, catalog_hash: 'c'.repeat(64), skills: [], tools: [] },
    });
  });
  await page.route('**/v1/threads', async (route) => {
    await route.fulfill({ json: { threads: [] } });
  });
  await page.route('**/documents', async (route) => {
    await route.fulfill({ json: { documents } });
  });
  await page.route('**/documents/upload/jobs', async (route) => {
    await route.fulfill({ json: [] });
  });
  await page.route('**/documents/delete/jobs', async (route) => {
    await route.fulfill({ json: [] });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Knowledge Base', exact: true }).click();
  const panel = page.locator('.settings-panel');
  await expect(page.getByText('guide-23.pdf')).toBeVisible();
  await expect.poll(() => panel.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
    true
  );
  await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
});
