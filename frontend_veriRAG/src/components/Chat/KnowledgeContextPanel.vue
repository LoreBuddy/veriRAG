<template>
  <aside class="knowledge-context">
    <div class="context-header">
      <div>
        <span class="panel-eyebrow">Live evidence</span>
        <h2>Knowledge Networks</h2>
      </div>
      <span :class="['context-status', { running: isRunning }]">
        <i :class="isRunning ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-circle-check'"></i>
        {{ statusLabel }}
      </span>
    </div>

    <div v-if="!latestMessage" class="context-empty">
      <img :src="emptyEvidence" class="context-empty-illustration" alt="" />
      <h3>Wait for a question.</h3>
      <p>RetrievalSteps、EvidenceConfidenceAnd referencesSourcesIt will be here in real time.。</p>
    </div>

    <template v-else>
      <section class="context-card run-card">
        <div class="context-card-heading">
          <div>
            <strong>This time. Agent Run</strong>
            <small>{{ shortThreadId }}</small>
          </div>
          <span v-if="totalDuration">{{ totalDuration }}</span>
        </div>

        <ExecutionTimeline :items="timelineItems" />
      </section>

      <ArtifactShelf
        v-if="latestMessage?.artifacts?.length"
        :artifacts="latestMessage.artifacts"
        compact
      />

      <section class="context-card confidence-card">
        <div class="confidence-ring" :style="{ '--confidence': (confidence ?? 0) + '%' }">
          <strong>{{ confidence === null ? '—' : confidence + '%' }}</strong>
        </div>
        <div>
          <strong>EvidenceConfidence</strong>
          <p>{{ confidenceDescription }}</p>
        </div>
      </section>

      <div class="context-section-heading">
        <strong>ReferencesSources</strong>
        <span>{{ sources.length ? sources.length + ' individualchunks' : 'Not quoted at present' }}</span>
      </div>

      <div v-if="sources.length" class="context-sources">
        <button
          v-for="(source, index) in sources.slice(0, 5)"
          :key="source.filename + index"
          type="button"
          class="context-source-card"
          @click="onSourceClick(index)"
        >
          <span class="context-file-icon"><i class="fa-regular fa-file-lines"></i></span>
          <span class="context-source-copy">
            <strong>{{ source.filename }}</strong>
            <small>{{ sourceLocation(source, index) }}</small>
          </span>
          <span class="context-source-score">{{ formatScore(source.rerank_score) }}</span>
        </button>
      </div>

      <div v-else class="context-no-sources">
        <i class="fa-solid fa-route"></i>
        <span>{{
          trace?.tool_used === false ? 'This time it is a direct answer, no call.Knowledge Base。' : 'Waiting for citationEvidence。'
        }}</span>
      </div>
    </template>
  </aside>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useChatStore } from '@/stores/chat';
import ExecutionTimeline from '@/components/Run/ExecutionTimeline.vue';
import ArtifactShelf from '@/components/Artifacts/ArtifactShelf.vue';
import type { RunTimelineItem } from '@/events/runEventReducer';
import type { RetrievedChunk } from '@/types/chat';
import emptyEvidence from '@/assets/images/empty-evidence.webp';

interface RunStepView {
  key: string;
  label: string;
  detail?: string;
  time?: string;
}

const emit = defineEmits<{
  (e: 'cite-click', msgIndex: number, chunkIndex: number): void;
}>();

const chatStore = useChatStore();
const currentTime = ref(Date.now());
let durationTimer: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  durationTimer = setInterval(() => {
    currentTime.value = Date.now();
  }, 250);
});

onUnmounted(() => {
  if (durationTimer !== null) clearInterval(durationTimer);
});

const latestMessageIndex = computed(() => {
  for (let index = chatStore.messages.length - 1; index >= 0; index -= 1) {
    const message = chatStore.messages[index];
    if (!message.isUser && !message.isHitlRequest) return index;
  }
  return -1;
});

const latestMessage = computed(() => {
  const index = latestMessageIndex.value;
  return index >= 0 ? chatStore.messages[index] : null;
});

const trace = computed(() => latestMessage.value?.ragTrace || null);
const sources = computed(() => trace.value?.retrieved_chunks || []);
const isRunning = computed(() =>
  Boolean(latestMessage.value?.isThinking || chatStore.isViewingStreamingThread)
);
const shortThreadId = computed(() => chatStore.threadId.replace('thread_', '').slice(-8));

const statusLabel = computed(() => {
  if (isRunning.value) return 'Running';
  if (latestMessage.value?.isHitlRequest) return 'Waiting for replenishment';
  return latestMessage.value ? 'Completed' : 'Stand by.';
});

const runSteps = computed<RunStepView[]>(() => {
  const streamedSteps = latestMessage.value?.ragSteps || [];
  if (streamedSteps.length) {
    return streamedSteps.slice(-6).map((step, index) => ({
      key: step.key || String(index),
      label: step.label,
      detail: step.detail,
      time: step.elapsed_ms != null ? formatMilliseconds(step.elapsed_ms) : '',
    }));
  }

  const currentTrace = trace.value;
  if (!currentTrace) {
    return [
      {
        key: 'answer',
        label: isRunning.value ? 'ConnectingSuperMew Agent' : 'Just answer the question.Completed',
        detail: isRunning.value ? 'Prepare to understand problems and choose tools' : 'Not produced this timeRetrievalTracks',
      },
    ];
  }

  const result: RunStepView[] = [];
  if (currentTrace.complexity) {
    result.push({
      key: 'complexity',
      label: 'Intention and complexity judgements',
      detail: currentTrace.complexity === 'complex' ? 'Complex issues · Multi-step processing' : 'Simple question. · Fast Path',
    });
  }
  if (currentTrace.sub_agent_count) {
    result.push({
      key: 'sub-agents',
      label: 'Sub-issues dealt with in parallel',
      detail: currentTrace.sub_agent_count + ' Road Agent',
    });
  }
  if (currentTrace.tool_used || currentTrace.retrieval_mode) {
    result.push({
      key: 'retrieve',
      label: currentTrace.retrieval_mode || 'Knowledge BaseRetrieval',
      detail: formatRetrievalFunnel(currentTrace),
    });
  }
  if (currentTrace.rerank_applied || currentTrace.rerank_enabled) {
    result.push({
      key: 'rerank',
      label: 'EvidencePrefecture',
      detail: currentTrace.rerank_model || 'Rerank',
    });
  }
  result.push({
    key: 'synthesis',
    label: 'EvidenceSynth',
    detail: sources.value.length ? sources.value.length + ' individualSourcesAlignment' : 'Answer generation complete',
  });
  return result;
});

const timelineItems = computed<RunTimelineItem[]>(() => {
  const durableItems = latestMessage.value?.runTimeline || [];
  if (durableItems.length) return durableItems;
  return runSteps.value.map((step, index) => ({
    id: `legacy-rag:${step.key}:${index}`,
    sequence: index + 1,
    kind: 'retrieval',
    eventType: 'retrieval.progress',
    status: isRunning.value && index === runSteps.value.length - 1 ? 'running' : 'completed',
    title: step.label,
    detail: step.detail || null,
    timestamp: '',
    toolName: null,
    toolCallId: null,
    durationMs: null,
    resultSize: null,
    guardrailDecision: null,
    guardrailReasonCode: null,
    error: null,
  }));
});

const confidence = computed<number | null>(() => {
  const raw = trace.value?.evidence_confidence;
  if (raw === null || raw === undefined || Number.isNaN(Number(raw))) return null;
  const normalized = Number(raw) <= 1 ? Number(raw) * 100 : Number(raw);
  return Math.max(0, Math.min(100, Math.round(normalized)));
});

const confidenceDescription = computed(() => {
  if (confidence.value === null) {
    return sources.value.length ? 'QuotedSources，WaitEvidenceRating。' : 'This answer is not available.EvidenceRating。';
  }
  if (confidence.value >= 85) return 'SourcesHigh relevance，EvidenceNo apparent conflict between them。';
  if (confidence.value >= 60) return 'EvidenceEssentially available, suggest viewing original references at the same time。';
  return 'EvidenceWeak support. Please use it carefully and further verify.。';
});

const totalDuration = computed(() => {
  const recordedDuration = latestMessage.value?.runActiveDurationMs;
  if (recordedDuration !== undefined) {
    const activeStartedAt = latestMessage.value?.runActiveStartedAt;
    const activeStartedTimestamp = activeStartedAt ? Date.parse(activeStartedAt) : Number.NaN;
    const activeElapsed = Number.isFinite(activeStartedTimestamp)
      ? Math.max(currentTime.value - activeStartedTimestamp, 0)
      : 0;
    const total = Math.max(recordedDuration, 0) + activeElapsed;
    return total > 0 ? formatMilliseconds(total) : '';
  }

  const elapsed = (latestMessage.value?.ragSteps || []).reduce((latest, step) => {
    const sample = Number(step.elapsed_ms);
    return Number.isFinite(sample) ? Math.max(latest, sample) : latest;
  }, 0);
  return elapsed > 0 ? formatMilliseconds(elapsed) : '';
});

const formatMilliseconds = (milliseconds: number) => {
  if (milliseconds < 1000) return Math.round(milliseconds) + 'ms';
  return (milliseconds / 1000).toFixed(1) + 's';
};

const formatRetrievalFunnel = (currentTrace: any) => {
  const recall = currentTrace.recall_count;
  const output = currentTrace.retrieved_chunks?.length;
  if (recall != null && output != null) return recall + ' → ' + output + ' individualchunks';
  return currentTrace.retrieval_pipeline || 'Mixed recall';
};

const sourceLocation = (source: RetrievedChunk, index: number) => {
  const parts: string[] = [];
  if (source.page_number) parts.push('Page ' + source.page_number + ' page');
  parts.push('RRF #' + (source.rrf_rank || index + 1));
  return parts.join(' · ');
};

const formatScore = (score?: number | null) => {
  if (score === null || score === undefined) return '—';
  return Number(score).toFixed(2);
};

const onSourceClick = (index: number) => {
  if (latestMessageIndex.value < 0) return;
  emit('cite-click', latestMessageIndex.value, index + 1);
};
</script>
