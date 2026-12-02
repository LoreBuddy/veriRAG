import { createPinia, setActivePinia } from 'pinia';
import { readFileSync } from 'node:fs';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { useDocumentStore } from './documents';
import api from '@/utils/api';
import type { DeleteJob, UploadJob } from '@/types/document';

vi.mock('@/utils/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

const flushPromises = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

const createUploadJob = (overrides: Partial<UploadJob> = {}): UploadJob => ({
  job_id: 'job_upload_1',
  status: 'running',
  message: 'Writing candidate vector：450 / 770',
  steps: [
    {
      key: 'upload',
      label: 'Document upload',
      percent: 100,
      status: 'completed',
      message: 'Document uploadCompleted',
    },
    {
      key: 'reserve',
      label: 'Preparing candidate version',
      percent: 100,
      status: 'completed',
      message: 'Can not open message',
    },
    {
      key: 'parse',
      label: 'Parse and version chunks',
      percent: 100,
      status: 'completed',
      message: 'Parsing complete',
    },
    {
      key: 'parent_store',
      label: 'Writing candidate parent chunks',
      percent: 100,
      status: 'completed',
      message: 'Writing candidate parent chunksCompleted',
    },
    {
      key: 'vector_store',
      label: 'Writing candidate embeddings',
      percent: 58,
      status: 'running',
      message: '450 / 770',
    },
    { key: 'verify', label: 'Verifying index consistency', percent: 0, status: 'pending', message: '' },
    { key: 'publish', label: 'Publish the new version atomically', percent: 0, status: 'pending', message: '' },
  ],
  ...overrides,
});

const createDeleteJob = (overrides: Partial<DeleteJob> = {}): DeleteJob => ({
  job_id: 'delete-job-1',
  filename: 'guide.pdf',
  document_id: 'doc-1',
  document_version_id: 'version-1',
  status: 'running',
  message: 'Document is no longer availableRetrieval，Persistence worker Cleaning up physical data',
  created_at: '2026-07-16T01:00:00Z',
  updated_at: '2026-07-16T01:01:00Z',
  steps: [
    { key: 'prepare', label: 'Revoke retrieval scope atomically', percent: 100, status: 'completed', message: '' },
    { key: 'milvus', label: 'Clean the vector index', percent: 20, status: 'running', message: 'Cleaning up' },
    {
      key: 'parent_store',
      label: 'Clean parent chunks and cache',
      percent: 0,
      status: 'pending',
      message: '',
    },
    { key: 'object_store', label: 'Clean version objects', percent: 0, status: 'pending', message: '' },
    { key: 'finalize', label: 'Confirm cleanup status', percent: 0, status: 'pending', message: '' },
  ],
  ...overrides,
});

describe('document upload polling', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    const store = useDocumentStore();
    store.stopUploadJobPolling();
    store.stopAllDeleteJobPolling();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does not stop upload polling when the settings view unmounts', () => {
    const source = readFileSync(
      new URL('../components/Documents/DocumentSettings.vue', import.meta.url),
      'utf8'
    );
    const unmountedBlock = source.match(/onUnmounted\(\(\) => \{([\s\S]*?)\}\);/);

    expect(unmountedBlock?.[1]).not.toContain('stopUploadJobPolling');
    expect(unmountedBlock?.[1]).toContain('stopAllDeleteJobPolling');
  });

  it('uses the candidate publication pipeline', () => {
    const store = useDocumentStore();

    expect(store.createUploadSteps().map(({ key, label }) => ({ key, label }))).toEqual([
      { key: 'upload', label: 'Document upload' },
      { key: 'reserve', label: 'Preparing candidate version' },
      { key: 'parse', label: 'Parse and version chunks' },
      { key: 'parent_store', label: 'Writing candidate parent chunks' },
      { key: 'vector_store', label: 'Writing candidate embeddings' },
      { key: 'verify', label: 'Verifying index consistency' },
      { key: 'publish', label: 'Publish the new version atomically' },
    ]);
  });

  it('initializes the settings view through document and durable job recovery', () => {
    const source = readFileSync(
      new URL('../components/Documents/DocumentSettings.vue', import.meta.url),
      'utf8'
    );

    expect(source).toContain('initializeDocumentWorkspace()');
  });

  it('loads documents and both durable job feeds during workspace initialization', async () => {
    const store = useDocumentStore();
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/documents') {
        return Promise.resolve({ data: { documents: [] } });
      }
      if (url === '/documents/upload/jobs' || url === '/documents/delete/jobs') {
        return Promise.resolve({ data: [] });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    await store.initializeDocumentWorkspace();

    expect(api.get).toHaveBeenCalledWith('/documents');
    expect(api.get).toHaveBeenCalledWith('/documents/upload/jobs');
    expect(api.get).toHaveBeenCalledWith('/documents/delete/jobs');
  });

  it('restores the newest durable active upload job and resumes polling', async () => {
    const store = useDocumentStore();
    const older = createUploadJob({
      job_id: 'job-upload-old',
      filename: 'guide.pdf',
      status: 'running',
      created_at: '2026-07-16T00:01:00Z',
      updated_at: '2026-07-16T00:05:00Z',
    });
    const newest = createUploadJob({
      job_id: 'job-upload-new',
      filename: 'guide.pdf',
      status: 'retry_wait',
      message: 'Waiting for a long time worker Retry',
      created_at: '2026-07-16T00:02:00Z',
      updated_at: '2026-07-16T00:02:00Z',
    });

    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/documents/upload/jobs') {
        return Promise.resolve({ data: [older, newest] });
      }
      if (url === '/documents/upload/jobs/job-upload-new') {
        return Promise.resolve({ data: newest });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    await store.restoreDurableUploadJob();
    await flushPromises();

    expect(store.activeUploadJobId).toBe('job-upload-new');
    expect(store.isUpLoading ).toBe(true);
    expect(store.selectedFile).toBeNull();
    expect(store.uploadProgress).toBe('Waiting for a long time worker Retry');
    expect(store.uploadPollTimer).not.toBeNull();
    expect(api.get).toHaveBeenCalledWith('/documents/upload/jobs');
    expect(api.get).toHaveBeenCalledWith('/documents/upload/jobs/job-upload-new');
  });

  it('lets a newer terminal upload job fence an older active job for the same document', async () => {
    const store = useDocumentStore();
    vi.mocked(api.get).mockResolvedValue({
      data: [
        createUploadJob({
          job_id: 'job-upload-completed',
          filename: 'guide.pdf',
          status: 'completed',
          updated_at: '2026-07-16T00:03:00Z',
        }),
        createUploadJob({
          job_id: 'job-upload-stale',
          filename: 'guide.pdf',
          status: 'running',
          updated_at: '2026-07-16T00:02:00Z',
        }),
      ],
    });

    await store.restoreDurableUploadJob();

    expect(store.activeUploadJobId).toBe('');
    expect(store.isUpLoading ).toBe(false);
    expect(store.uploadPollTimer).toBeNull();
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('restores a running retirement job with a placeholder and resumes polling', async () => {
    const store = useDocumentStore();
    const running = createDeleteJob();
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/documents/delete/jobs') {
        return Promise.resolve({ data: [running] });
      }
      if (url === '/documents/delete/jobs/delete-job-1') {
        return Promise.resolve({ data: running });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    await store.restoreDurableDeleteJobs();
    await flushPromises();

    expect(store.deleteJobs['guide.pdf']).toMatchObject({
      jobId: 'delete-job-1',
      documentId: 'doc-1',
      status: 'running',
    });
    expect(store.documents).toContainEqual(
      expect.objectContaining({
        filename: 'guide.pdf',
        document_id: 'doc-1',
        status: 'deleted',
      })
    );
    expect(store.deletePollTimers['guide.pdf']).toBeDefined();
    expect(api.get).toHaveBeenCalledWith('/documents/delete/jobs/delete-job-1');
  });

  it('restores physical cleanup failure metadata without polling', async () => {
    const store = useDocumentStore();
    const cleanupPending = createDeleteJob({
      status: 'cleanup_failed',
      message: 'Document is no longer availableRetrieval，But physical clean-up.Failed，Yes.AdministratorControlledRetry',
      dead_letter_job_ids: ['cleanup-1', 'cleanup-2'],
    });
    vi.mocked(api.get).mockResolvedValue({ data: [cleanupPending] });

    await store.restoreDurableDeleteJobs();

    expect(store.deleteJobs['guide.pdf']).toMatchObject({
      status: 'cleanup_failed',
      deadLetterJobIds: ['cleanup-1', 'cleanup-2'],
    });
    expect(store.deletePollTimers['guide.pdf']).toBeUndefined();
    expect(store.documents.some((document) => document.filename === 'guide.pdf')).toBe(true);
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('locks duplicate document deletion as soon as the first request starts', async () => {
    const store = useDocumentStore();
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmSpy);
    let resolveDelete: ((value: any) => void) | undefined;
    vi.mocked(api.delete).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDelete = resolve;
        })
    );

    const first = store.deleteDocument('guide.pdf');
    const duplicate = store.deleteDocument('guide.pdf');

    expect(store.deleteJobs['guide.pdf']).toMatchObject({
      status: 'running',
      message: 'PresentingDeleteTasks...',
    });
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(api.delete).toHaveBeenCalledTimes(1);

    resolveDelete?.({
      data: {
        job_id: 'delete-job-1',
        message: 'Document fromRetrievalThe directory is disabled. Physical clean-up is in the line of durability.',
      },
    });
    await first;
    await duplicate;
    expect(api.delete).toHaveBeenCalledTimes(1);
  });

  it('does not restore an old retirement over a newer reupload', async () => {
    const store = useDocumentStore();
    store.documents = [
      {
        filename: 'guide.pdf',
        file_type: 'PDF',
        chunk_count: 1,
        uploaded_at: '2026-07-16T02:00:00Z',
      },
    ];
    vi.mocked(api.get).mockResolvedValue({
      data: [createDeleteJob({ created_at: '2026-07-16T01:00:00Z' })],
    });

    await store.restoreDurableDeleteJobs();

    expect(store.deleteJobs['guide.pdf']).toBeUndefined();
    expect(store.deletePollTimers['guide.pdf']).toBeUndefined();
    expect(store.documents).toHaveLength(1);
  });

  it('does not let a completed old retirement remove a newer reupload', async () => {
    const store = useDocumentStore();
    store.documents = [
      {
        filename: 'guide.pdf',
        file_type: 'PDF',
        chunk_count: 1,
        uploaded_at: '2026-07-16T02:00:00Z',
      },
    ];
    store.setDeleteJob('guide.pdf', {
      jobId: 'delete-job-1',
      status: 'running',
      message: 'OldDeleteTasks',
      collapsed: false,
      steps: store.createDeleteSteps(),
    });
    vi.mocked(api.get).mockResolvedValue({
      data: [
        createDeleteJob({
          status: 'completed',
          created_at: '2026-07-16T01:00:00Z',
          updated_at: '2026-07-16T03:00:00Z',
        }),
      ],
    });

    await store.restoreDurableDeleteJobs();
    await flushPromises();

    expect(store.deleteJobs['guide.pdf']).toBeUndefined();
    expect(store.documents).toHaveLength(1);
    expect(store.documents[0].uploaded_at).toBe('2026-07-16T02:00:00Z');
  });

  it('continues polling upload progress until the active job completes', async () => {
    const store = useDocumentStore();
    const runningJob = createUploadJob();
    const completedJob = createUploadJob({
      status: 'completed',
      message: 'Document processing complete',
      steps: [
        ...runningJob.steps.slice(0, 4),
        {
          key: 'vector_store',
          label: 'Writing candidate embeddings',
          percent: 100,
          status: 'completed',
          message: '770 / 770',
        },
        {
          key: 'verify',
          label: 'Verifying index consistency',
          percent: 100,
          status: 'completed',
          message: 'The contents of the storage are consistent',
        },
        {
          key: 'publish',
          label: 'Publish the new version atomically',
          percent: 100,
          status: 'completed',
          message: 'New VersionPublished',
        },
      ],
    });
    const jobResponses = [runningJob, completedJob];

    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/documents') {
        return Promise.resolve({
          data: {
            documents: [{ filename: 'wuthering-waves.pdf', file_type: 'PDF', chunk_count: 770 }],
          },
        });
      }
      if (url === '/documents/upload/jobs/job_upload_1') {
        return Promise.resolve({ data: jobResponses.shift() || completedJob });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    store.isUpLoading = true;
    store.selectedFile = { name: 'wuthering-waves.pdf' } as File;

    store.startUploadJobPolling('job_upload_1');
    await flushPromises();

    expect(store.activeUploadJobId).toBe('job_upload_1');
    expect(store.uploadProgress).toBe('Writing candidate vector：450 / 770');
    expect(store.uploadSteps.find((step) => step.key === 'vector_store')).toMatchObject({
      percent: 58,
      status: 'running',
    });
    expect(store.uploadPollTimer).not.toBeNull();

    await vi.advanceTimersByTimeAsync(1000);
    await flushPromises();

    expect(store.uploadProgress).toBe('Document processing complete');
    expect(store.uploadSteps.find((step) => step.key === 'vector_store')).toMatchObject({
      percent: 100,
      status: 'completed',
    });
    expect(store.isUpLoading ).toBe(false);
    expect(store.selectedFile).toBeNull();
    expect(store.uploadPollTimer).toBeNull();
    expect(store.documents).toEqual([
      { filename: 'wuthering-waves.pdf', file_type: 'PDF', chunk_count: 770 },
    ]);
  });

  it('keeps polling while a durable job waits to retry', async () => {
    const store = useDocumentStore();
    const retryingJob = createUploadJob({
      status: 'retry_wait',
      message: 'Writing candidate embeddingsFor now.Failed，WaitRetry',
      next_retry_at: '2026-07-17T10:30:00Z',
    });
    const stagedJob = createUploadJob({
      status: 'staged',
      message: 'Candidate IndexVerified，Waiting for atom release',
    });
    const responses = [retryingJob, stagedJob];

    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/documents/upload/jobs/job_upload_1') {
        return Promise.resolve({ data: responses.shift() || stagedJob });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    store.isUpLoading = true;
    store.startUploadJobPolling('job_upload_1');
    await flushPromises();

    expect(store.uploadProgress).toContain('Writing candidate embeddingsFor now.Failed，WaitRetry');
    expect(store.uploadProgress).toContain('Next time.Retry');
    expect(store.uploadPollTimer).not.toBeNull();
    expect(store.isUpLoading ).toBe(true);

    await vi.advanceTimersByTimeAsync(1000);
    await flushPromises();

    expect(store.uploadProgress).toBe('Candidate IndexVerified，Waiting for atom release');
    expect(store.uploadPollTimer).not.toBeNull();
    expect(store.isUpLoading ).toBe(true);
  });

  it('keeps tracking an upload when only progress transport fails', async () => {
    const store = useDocumentStore();
    vi.mocked(api.get).mockRejectedValue(new TypeError('offline'));

    store.isUpLoading = true;
    store.startUploadJobPolling('job_upload_1');
    await flushPromises();

    expect(store.isUpLoading ).toBe(true);
    expect(store.uploadPollTimer).not.toBeNull();
    expect(store.uploadProgress).toContain('Backstage work is continuing.');
    expect(store.uploadProgress).toContain('AutomaticRetry');
  });

  it('keeps tracking a deletion when only progress transport fails', async () => {
    const store = useDocumentStore();
    store.setDeleteJob('guide.pdf', {
      jobId: 'delete-job-1',
      status: 'running',
      message: 'Cleaning up',
      collapsed: false,
      steps: store.createDeleteSteps(),
    });
    vi.mocked(api.get).mockRejectedValue(new TypeError('offline'));

    store.startDeleteJobPolling('guide.pdf', 'delete-job-1');
    await flushPromises();

    expect(store.deleteJobs['guide.pdf']).toMatchObject({ status: 'running' });
    expect(store.deleteJobs['guide.pdf'].message).toContain('Backstage cleanup continues.');
    expect(store.deleteJobs['guide.pdf'].message).toContain('AutomaticRetry');
    expect(store.deletePollTimers['guide.pdf']).toBeDefined();
  });

  it.each(['failed', 'cancelled', 'dead_letter'] as const)(
    'stops polling when a durable job reaches %s',
    async (status) => {
      const store = useDocumentStore();
      vi.mocked(api.get).mockResolvedValue({
        data: createUploadJob({ status, message: `Task Status：${status}` }),
      });

      store.isUpLoading = true;
      store.selectedFile = { name: 'wuthering-waves.pdf' } as File;
      store.startUploadJobPolling('job_upload_1');
      await flushPromises();

      expect(store.uploadProgress).toBe(`Task Status：${status}`);
      expect(store.uploadPollTimer).toBeNull();
      expect(store.isUpLoading ).toBe(false);
      expect(store.selectedFile).not.toBeNull();

      await vi.advanceTimersByTimeAsync(1000);
      expect(api.get).toHaveBeenCalledTimes(1);
    }
  );

  it('keeps the completed upload terminal state when document refresh fails', async () => {
    const store = useDocumentStore();
    const completedJob = createUploadJob({
      status: 'completed',
      message: 'Document VersionPublished',
    });
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url === '/documents/upload/jobs/job_upload_1') {
        return Promise.resolve({ data: completedJob });
      }
      if (url === '/documents') {
        return Promise.reject(new Error('catalog temporarily unavailable'));
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    store.isUpLoading = true;
    store.selectedFile = { name: 'guide.pdf' } as File;
    store.startUploadJobPolling('job_upload_1');
    await flushPromises();
    await flushPromises();
    await vi.runAllTimersAsync();
    await flushPromises();

    expect(store.isUpLoading ).toBe(false);
    expect(store.selectedFile).toBeNull();
    expect(store.uploadPollTimer).toBeNull();
    expect(store.uploadProgress).toContain('Document VersionPublished');
    expect(store.uploadProgress).toContain('ContentsRefreshFailed');
    expect(store.uploadProgress).not.toContain('Progress QueryFailed');
  });

  it('shows a physical cleanup failure immediately and stops polling', async () => {
    const store = useDocumentStore();
    store.setDeleteJob('guide.pdf', {
      jobId: 'delete-job-1',
      status: 'running',
      message: 'OngoingDelete',
      collapsed: false,
      steps: store.createDeleteSteps(),
    });
    vi.mocked(api.get).mockResolvedValue({
      data: {
        job_id: 'delete-job-1',
        status: 'cleanup_failed',
        message: 'Document canceled, but physical index clearedFailed，Yes.AdministratorControlledRetry',
        steps: store.createDeleteSteps(),
      },
    });

    store.startDeleteJobPolling('guide.pdf', 'delete-job-1');
    await flushPromises();

    expect(store.deleteJobs['guide.pdf'].status).toBe('cleanup_failed');
    expect(store.deletePollTimers['guide.pdf']).toBeUndefined();
    expect(store.isDeleteActionLocked('guide.pdf')).toBe(true);
  });

  it('serializes delete polls and ignores an older job response', async () => {
    const store = useDocumentStore();
    let resolveFirst: ((value: any) => void) | undefined;
    vi.mocked(api.get).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
    );
    store.setDeleteJob('guide.pdf', {
      jobId: 'delete-job-1',
      status: 'running',
      message: 'Old Task',
      collapsed: false,
      steps: store.createDeleteSteps(),
    });

    store.startDeleteJobPolling('guide.pdf', 'delete-job-1');
    await vi.advanceTimersByTimeAsync(1000);
    expect(api.get).toHaveBeenCalledTimes(1);

    store.setDeleteJob('guide.pdf', {
      jobId: 'delete-job-2',
      status: 'running',
      message: 'New Task',
    });
    resolveFirst?.({
      data: {
        job_id: 'delete-job-1',
        status: 'completed',
        message: 'The old job is done.',
        steps: store.createDeleteSteps(),
      },
    });
    await flushPromises();

    expect(store.deleteJobs['guide.pdf'].jobId).toBe('delete-job-2');
    expect(store.deleteJobs['guide.pdf'].message).toBe('New Task');
  });
});
