<template>
  <div v-if="msg.ragTrace" class="message-meta">
    <details class="reasoning-details">
      <summary>RetrievalProcess</summary>
      <div class="reasoning-content">
        <div class="trace-line">
          Tools：{{ msg.ragTrace.tool_used ? msg.ragTrace.tool_name : 'Unused' }}
        </div>
        <div v-if="msg.ragTrace.retrieval_stage" class="trace-line">
          RetrievalPhase：{{ msg.ragTrace.retrieval_stage }}
        </div>
        <div v-if="msg.ragTrace.retrieval_status" class="trace-line">
          RetrievalStatus：{{ formatRetrievalStatus(msg.ragTrace.retrieval_status) }}
        </div>
        <div v-if="msg.ragTrace.retrieval_outcome" class="trace-line">
          Area results：{{ msg.ragTrace.retrieval_outcome }}
        </div>
        <div v-if="msg.ragTrace.hitl_resumed" class="trace-line">
          HITLContinue: Yes
          <span v-if="msg.ragTrace.hitl_answer">（Supplementary：{{ msg.ragTrace.hitl_answer }}）</span>
        </div>
        <div v-if="msg.ragTrace.hitl_resume_strategy" class="trace-line">
          HITLRerun strategy：{{ formatHitlResumeStrategy(msg.ragTrace.hitl_resume_strategy) }}
        </div>
        <div
          v-if="msg.ragTrace.evidence_relevance || msg.ragTrace.evidence_answerability"
          class="trace-line"
        >
          EvidenceRating： Relevance {{ msg.ragTrace.evidence_relevance || '—' }} / Answerability
          {{ msg.ragTrace.evidence_answerability || '—' }}
          <span
            v-if="
              msg.ragTrace.evidence_confidence !== null &&
              msg.ragTrace.evidence_confidence !== undefined
            "
          >
            / Confidence {{ Number(msg.ragTrace.evidence_confidence).toFixed(2) }}
          </span>
        </div>
        <div
          v-if="msg.ragTrace.evidence_ambiguity && msg.ragTrace.evidence_ambiguity !== 'none'"
          class="trace-line"
        >
          Fugitive type：{{ msg.ragTrace.evidence_ambiguity }}
        </div>
        <div v-if="msg.ragTrace.hitl_prompt" class="trace-line">
          HITLHint：{{ msg.ragTrace.hitl_prompt }}
        </div>
        <div
          v-if="msg.ragTrace.hitl_options && msg.ragTrace.hitl_options.length"
          class="trace-line"
        >
          HITLOptions：{{ msg.ragTrace.hitl_options.join(' / ') }}
        </div>
        <div v-if="msg.ragTrace.route" class="trace-line">Rating decision-making：{{ msg.ragTrace.route }}</div>
        <div v-if="msg.ragTrace.retrieval_pipeline" class="trace-line">
          RetrievalWaterlines：{{ msg.ragTrace.retrieval_pipeline }}
        </div>
        <div v-if="msg.ragTrace.retrieval_mode" class="trace-line">
          RetrievalMode：{{ msg.ragTrace.retrieval_mode }}
        </div>
        <div v-if="msg.ragTrace.retrieval_target_count !== undefined" class="trace-line">
          RetrievalObjective：{{ msg.ragTrace.retrieval_target_count }} individual （Required
          {{ msg.ragTrace.retrieval_required_target_count ?? 0 }}，Optional
          {{ msg.ragTrace.retrieval_optional_target_count ?? 0 }}，Missing
          {{ msg.ragTrace.retrieval_optional_missing_count ?? 0 }}）
        </div>
        <div
          v-for="target in msg.ragTrace.retrieval_target_results || []"
          :key="target.collection_name"
          class="trace-line"
        >
          {{ target.collection_name }} · {{ target.mode }} · {{ target.hit_count }} Article
        </div>
        <div
          v-if="msg.ragTrace.candidate_k !== null && msg.ragTrace.candidate_k !== undefined"
          class="trace-line"
        >
          {{ formatCandidateKLabel(msg.ragTrace) }}
        </div>
        <div v-if="hasRetrievalFunnel(msg.ragTrace)" class="trace-line trace-funnel">
          RetrievalFunnel：Milvus Call back. {{ msg.ragTrace.recall_count ?? '—' }} → Go on, get heavy.
          {{ msg.ragTrace.deduplicated_recall_count ?? msg.ragTrace.recall_count ?? '—' }} → After Merge
          {{ msg.ragTrace.post_merge_candidate_count ?? '—' }} → Precise Input
          {{ msg.ragTrace.rerank_candidate_count ?? msg.ragTrace.candidate_count ?? '—' }} → Output
          top{{ msg.ragTrace.retrieval_top_k ?? (msg.ragTrace.retrieved_chunks || []).length }} （{{
            (msg.ragTrace.retrieved_chunks || []).length
          }}
          Article）
        </div>
        <div v-if="msg.ragTrace.leaf_retrieve_level" class="trace-line">
          Leaf recall level：L{{ msg.ragTrace.leaf_retrieve_level }}
        </div>
        <div
          v-if="
            msg.ragTrace.auto_merge_enabled !== null &&
            msg.ragTrace.auto_merge_enabled !== undefined
          "
          class="trace-line"
        >
          Auto-mergingEnabled：{{ msg.ragTrace.auto_merge_enabled ? 'Yes.' : 'Yes' }}
        </div>
        <div
          v-if="
            msg.ragTrace.auto_merge_applied !== null &&
            msg.ragTrace.auto_merge_applied !== undefined
          "
          class="trace-line"
        >
          Auto-mergingApply：{{ msg.ragTrace.auto_merge_applied ? 'Yes.' : 'Yes' }}
        </div>
        <div v-if="msg.ragTrace.auto_merge_threshold" class="trace-line">
          Merge threshold：{{ msg.ragTrace.auto_merge_threshold }}
        </div>
        <div v-if="msg.ragTrace.auto_merge_replaced_chunks" class="trace-line">
          Merge Replacechunks：{{ msg.ragTrace.auto_merge_replaced_chunks }}
        </div>
        <div v-if="msg.ragTrace.auto_merge_steps" class="trace-line">
          Merge Rounds：{{ msg.ragTrace.auto_merge_steps }}
        </div>
        <div
          v-if="msg.ragTrace.rerank_enabled !== null && msg.ragTrace.rerank_enabled !== undefined"
          class="trace-line"
        >
          RerankConfigured：{{ msg.ragTrace.rerank_enabled ? 'Yes.' : 'Yes' }}
        </div>
        <div
          v-if="msg.ragTrace.rerank_applied !== null && msg.ragTrace.rerank_applied !== undefined"
          class="trace-line"
        >
          RerankImplemented：{{ msg.ragTrace.rerank_applied ? 'Yes.' : 'Yes' }}
        </div>
        <div v-if="msg.ragTrace.rerank_model" class="trace-line">
          RerankModel：{{ msg.ragTrace.rerank_model }}
        </div>
        <div v-if="msg.ragTrace.rerank_skip_reason" class="trace-line">
          RerankSkip：{{ msg.ragTrace.rerank_skip_reason }}
        </div>
        <div
          v-if="
            msg.ragTrace.rerank_candidate_count !== null &&
            msg.ragTrace.rerank_candidate_count !== undefined
          "
          class="trace-line"
        >
          RerankEnter：{{ msg.ragTrace.rerank_candidate_count }} Article
          <span v-if="msg.ragTrace.rerank_candidate_limit_applied">
            （Candidature upper limit {{ msg.ragTrace.rerank_candidate_limit }}）
          </span>
          <span v-if="msg.ragTrace.rerank_truncated_document_count">
            ，Cut {{ msg.ragTrace.rerank_truncated_document_count }} Article
          </span>
        </div>
        <div v-if="msg.ragTrace.rerank_error_code" class="trace-line">
          RerankDowngrade：{{ msg.ragTrace.rerank_error_code }}
          <span v-if="msg.ragTrace.rerank_attempts">
            （Try {{ msg.ragTrace.rerank_attempts }} Times）
          </span>
        </div>
        <div v-if="msg.ragTrace.retrieval_degraded_code" class="trace-line">
          RetrievalDowngrade：{{ msg.ragTrace.retrieval_degraded_code }}
        </div>
        <div
          v-if="msg.ragTrace.coverage_gap_codes && msg.ragTrace.coverage_gap_codes.length"
          class="trace-line"
        >
          Override gap：{{ msg.ragTrace.coverage_gap_codes.join(' / ') }}
        </div>
        <div
          v-if="msg.ragTrace.coverage_gap_questions && msg.ragTrace.coverage_gap_questions.length"
          class="trace-line"
        >
          Uncovered Subissues：{{ msg.ragTrace.coverage_gap_questions.join(' / ') }}
        </div>
        <div v-if="msg.ragTrace.rewrite_method" class="trace-line">
          Query rewrite：{{ formatRewriteMethod(msg.ragTrace.rewrite_method) }}
        </div>
        <div v-if="msg.ragTrace.step_back_question" class="trace-line">
          Retrogression：{{ msg.ragTrace.step_back_question }}
        </div>
        <div v-if="msg.ragTrace.hyde_document" class="trace-line">
          HyDE Assumptions Document：{{ msg.ragTrace.hyde_document }}
        </div>
        <div v-if="msg.ragTrace.rewritten_query" class="trace-line">
          RewriteRetrievalQuery：{{ msg.ragTrace.rewritten_query }}
        </div>

        <!-- Complexity route information -->
        <div v-if="msg.ragTrace.complexity" class="trace-line trace-complexity">
          Complexity of issues：
          <span :class="msg.ragTrace.complexity === 'complex' ? 'tag-complex' : 'tag-simple'">
            {{ msg.ragTrace.complexity === 'complex' ? 'Complex' : 'Simple' }}
          </span>
          <span v-if="msg.ragTrace.complexity_reason" class="trace-detail"
            >（{{ msg.ragTrace.complexity_reason }}）</span
          >
        </div>

        <div
          v-if="msg.ragTrace.sub_questions && msg.ragTrace.sub_questions.length"
          class="trace-line"
        >
          <div class="trace-sub-questions">
            <div class="trace-sub-qs-header">
              Decompose the sub-issue（{{ msg.ragTrace.sub_questions.length }} individual）：
            </div>
            <ul class="trace-sub-qs-list">
              <li
                v-for="(sq, sqIdx) in msg.ragTrace.sub_questions"
                :key="sqIdx"
                class="trace-sub-q-item"
              >
                <span class="trace-sub-q-index">{{ sqIdx + 1 }}.</span> {{ sq }}
              </li>
            </ul>
          </div>
        </div>
        <div v-if="msg.ragTrace.sub_agent_count" class="trace-line">
          Parallel Agent Number：{{ msg.ragTrace.sub_agent_count }}
        </div>
        <div v-if="msg.ragTrace.synthesis_merged_count" class="trace-line">
          Synthetic consolidation of documents：{{ msg.ragTrace.synthesis_merged_count }}
        </div>

        <!-- Son Agent RetrievalDetails（Collapseable） -->
        <div
          v-if="msg.ragTrace.sub_traces && msg.ragTrace.sub_traces.length"
          class="trace-sub-traces"
        >
          <details class="sub-traces-details">
            <summary class="sub-traces-title">
              <i class="fas fa-layer-group"></i> Son Agent RetrievalDetails（{{
                msg.ragTrace.sub_traces.length
              }}
              individual）
            </summary>
            <div
              v-for="(st, stIdx) in msg.ragTrace.sub_traces"
              :key="stIdx"
              class="sub-trace-block"
            >
              <div class="sub-trace-header">
                Sub-issue {{ stIdx + 1 }}：{{ msg.ragTrace.sub_questions?.[stIdx] || st.query || '—' }}
              </div>
              <div v-if="st.retrieval_stage" class="trace-line">
                RetrievalPhase：{{ st.retrieval_stage }}
              </div>
              <div v-if="st.retrieval_mode" class="trace-line">
                RetrievalMode：{{ st.retrieval_mode }}
              </div>
              <div v-if="st.route" class="trace-line">Rating decision-making：{{ st.route }}</div>
              <div
                v-if="st.retrieved_chunks && st.retrieved_chunks.length"
                class="sub-trace-chunks"
              >
                RetrievalPresent. {{ st.retrieved_chunks.length }} individualchunks
              </div>
            </div>
          </details>
        </div>

        <div
          v-if="
            msg.ragTrace.initial_retrieved_chunks && msg.ragTrace.initial_retrieved_chunks.length
          "
          class="sources"
        >
          <div class="sources-title">InitialRetrievalResult</div>
          <ul class="sources-list">
            <li
              v-for="(chunk, sIndex) in msg.ragTrace.initial_retrieved_chunks"
              :key="sIndex"
              class="source-item"
            >
              <div class="source-title-line">
                <span class="source-file">{{ chunk.filename }}</span>
                <span v-if="chunk.page_number" class="source-page"
                  >（Page {{ chunk.page_number }} page）</span
                >
              </div>
              <div class="source-meta-line">
                <span class="source-page">RRFName：#{{ chunk.rrf_rank || sIndex + 1 }}</span>
                <span
                  v-if="chunk.rerank_score !== null && chunk.rerank_score !== undefined"
                  class="source-page"
                >
                  RerankScore：{{ Number(chunk.rerank_score).toFixed(4) }}
                </span>
              </div>
              <div v-if="chunk.text" class="source-excerpt">{{ chunk.text }}</div>
            </li>
          </ul>
        </div>

        <div
          v-if="
            msg.ragTrace.rewrite_retrieved_chunks && msg.ragTrace.rewrite_retrieved_chunks.length
          "
          class="sources"
        >
          <div class="sources-title">After rewriteRetrievalResult</div>
          <ul class="sources-list">
            <li
              v-for="(chunk, sIndex) in msg.ragTrace.rewrite_retrieved_chunks"
              :key="sIndex"
              class="source-item"
            >
              <div class="source-title-line">
                <span class="source-file">{{ chunk.filename }}</span>
                <span v-if="chunk.page_number" class="source-page"
                  >（Page {{ chunk.page_number }} page）</span
                >
              </div>
              <div class="source-meta-line">
                <span class="source-page">RRFName：#{{ chunk.rrf_rank || sIndex + 1 }}</span>
                <span
                  v-if="chunk.rerank_score !== null && chunk.rerank_score !== undefined"
                  class="source-page"
                >
                  RerankScore：{{ Number(chunk.rerank_score).toFixed(4) }}
                </span>
              </div>
              <div v-if="chunk.text" class="source-excerpt">{{ chunk.text }}</div>
            </li>
          </ul>
        </div>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import type { Message, RagTrace } from '@/types/chat';

defineProps<{
  msg: Message;
}>();

const formatCandidateKLabel = (trace: RagTrace) => {
  if (!trace || trace.candidate_k === null || trace.candidate_k === undefined) {
    return '';
  }
  const k = trace.candidate_k;
  if (trace.candidate_k_config_error) {
    return `Milvus Candidate pool：${k}（${trace.candidate_k_config_error}，Reverted multiple calculation）`;
  }
  if (trace.candidate_k_source === 'env') {
    return `Milvus Candidate pool：${k}（Environmental variables RETRIEVAL_CANDIDATE_K）`;
  }
  const multiplier = trace.retrieval_candidate_multiplier;
  if (multiplier !== null && multiplier !== undefined) {
    return `Milvus Candidate pool：${k}（top_k × ${multiplier}）`;
  }
  return `Milvus Candidate pool：${k}`;
};

const hasRetrievalFunnel = (trace: RagTrace) => {
  if (!trace) {
    return false;
  }
  return (
    (trace.recall_count !== null && trace.recall_count !== undefined) ||
    (trace.post_merge_candidate_count !== null && trace.post_merge_candidate_count !== undefined) ||
    (trace.candidate_count !== null && trace.candidate_count !== undefined)
  );
};

const formatRetrievalStatus = (status: string) => {
  const labels: Record<string, string> = {
    answerable: 'Answerable',
    partial: 'ComponentEvidence',
    needs_rewrite: 'Rewrite required',
    needs_clarification: 'Need additional conditions.',
    needs_scope_selection: 'You need to choose the direction.',
    no_knowledge: 'No available knowledge',
  };
  return labels[status] || status;
};

const formatHitlResumeStrategy = (strategy: string) => {
  const labels: Record<string, string> = {
    targeted_retrieval: 'User-based targetingRetrieval',
  };
  return labels[strategy] || strategy;
};

const formatRewriteMethod = (method: string) => {
  const labels: Record<string, string> = {
    step_back: 'Step-back',
    hyde: 'HyDE',
  };
  return labels[method] || method;
};
</script>
