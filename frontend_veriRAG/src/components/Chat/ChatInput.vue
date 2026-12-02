<template>
  <div class="input-area-wrapper">
    <div v-if="chatStore.currentPendingHitl" class="hitl-panel">
      <div class="hitl-panel-header">
        <span class="hitl-icon"><i class="fa-solid fa-circle-question"></i></span>
        <span>
          <strong>I need you to fill me in.</strong>
          <small>veriRAGIt will follow your choice.RetrievalProcess</small>
        </span>
      </div>
      <div class="hitl-panel-prompt">{{ chatStore.currentPendingHitl.prompt }}</div>
      <div
        v-if="chatStore.currentPendingHitl.options && chatStore.currentPendingHitl.options.length"
        class="hitl-options"
      >
        <button
          v-for="option in chatStore.currentPendingHitl.options"
          :key="option"
          type="button"
          class="hitl-option"
          @click="selectHitlOption(option)"
        >
          {{ option }}
        </button>
      </div>
    </div>

    <template v-if="!chatStore.currentPendingHitl">
      <div class="mode-toolbar">
        <button
          type="button"
          class="mode-trigger"
          :class="{ 'is-selected': capabilityStore.selectedSkill }"
          :disabled="chatStore.isInputLocked"
          aria-label="Choose a run mode"
          @click="capabilityStore.openPalette"
        >
          <span class="mode-trigger-icon"><i :class="modeIcon"></i></span>
          <span class="mode-trigger-copy">
            <strong>{{ modeLabel }}</strong>
            <small>{{ modeSummary }}</small>
          </span>
          <span
            v-if="capabilityStore.selectedSkill?.approval_tools.length"
            class="mode-approval-dot"
          >
            <i class="fa-solid fa-shield-halved"></i>
            Required approval
          </span>
          <kbd>⌘K</kbd>
          <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
        </button>

        <button
          type="button"
          class="mode-center-link"
          :disabled="chatStore.isInputLocked"
          @click="capabilityStore.openCenter"
        >
          View Capability
        </button>
      </div>

      <div
        v-if="capabilityStore.Loading || capabilityStore.error || selectedModeUnavailable"
        :class="['mode-notice', { 'is-error': capabilityStore.error || selectedModeUnavailable }]"
        role="status"
      >
        <i
          :class="
            capabilityStore.Loading 
              ? 'fa-solid fa-spinner fa-spin'
              : 'fa-solid fa-triangle-exclamation'
          "
        ></i>
        <span v-if="capabilityStore.Loading ">Synchronizing Capability Directory…</span>
        <span v-else-if="selectedModeUnavailable">{{ unavailableModeMessage }}</span>
        <span v-else>{{ capabilityStore.error }}</span>
        <button v-if="capabilityStore.error" type="button" @click="retryCapabilities">Retry</button>
        <button v-if="selectedModeUnavailable" type="button" @click="useGeneralMode">
          Cut back generic
        </button>
      </div>

      <section v-if="isSandbox || quickPrompts.length" class="mode-composer-panel">
        <div v-if="isSandbox" class="sandbox-language" aria-label="Code SandboxExecute Language">
          <span>Execute Language</span>
          <button
            v-for="language in sandboxLanguages"
            :key="language.value"
            type="button"
            :class="{ active: capabilityStore.sandboxLanguage === language.value }"
            :disabled="chatStore.isInputLocked"
            @click="capabilityStore.setSandboxLanguage(language.value)"
          >
            {{ language.label }}
          </button>
          <small><i class="fa-solid fa-wifi"></i> No Network · Hostless Mount</small>
        </div>

        <div v-else-if="quickPrompts.length" class="mode-quick-prompts">
          <span>Quick Start</span>
          <button
            v-for="prompt in quickPrompts"
            :key="prompt"
            type="button"
            :disabled="chatStore.isInputLocked"
            @click="applyPrompt(prompt)"
          >
            {{ prompt }}
          </button>
        </div>
      </section>
    </template>

    <div :class="['input-area', { 'hitl-active': chatStore.currentPendingHitl }]">
      <button
        class="attach-btn"
        type="button"
        title="Chat attachments are not supported in this version"
        aria-label="Chat attachments are unavailable"
        disabled
      >
        <i class="fa-solid fa-paperclip"></i>
      </button>

      <textarea
        ref="textareaRef"
        v-model="chatStore.userInput"
        class="chat-input-textarea"
        :class="{ 'is-code-input': isSandbox }"
        :placeholder="chatStore.inputPlaceholder"
        :disabled="chatStore.isInputLocked"
        :spellcheck="!isSandbox"
        rows="1"
        @keydown="handleKeyDown"
        @compositionstart="handleCompositionStart"
        @compositionend="handleCompositionEnd"
        @input="autoResize"
      ></textarea>

      <button
        v-if="chatStore.isViewingStreamingThread"
        type="button"
        class="send-btn stop-btn"
        title="Abort answer."
        aria-label="Abort answer."
        :disabled="chatStore.currentRunStatus === 'cancelling'"
        @click="chatStore.handleStop"
      >
        <i class="fa-solid fa-stop"></i>
      </button>

      <button
        v-else
        type="button"
        class="send-btn"
        :disabled="chatStore.isInputLocked"
        :title="chatStore.isInputLocked ? 'Current dialogue is processing operations' : 'Send'"
        aria-label="Send message"
        @click="onSend"
      >
        <i class="fa-regular fa-paper-plane"></i>
      </button>
    </div>

    <div class="input-footer">
      <span>{{ footerNotice }}</span>
      <span><kbd>Enter</kbd> Send · <kbd>Shift</kbd> + <kbd>Enter</kbd> New line</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import {
  skillDisplayIcon,
  skillDisplayName,
  skillDisplaySummary,
} from '@/capabilities/skillPresentation';
import { useChatStore } from '@/stores/chat';
import { useCapabilityStore } from '@/stores/capabilities';
import type { SandboxLanguage } from '@/types/capabilities';

const chatStore = useChatStore();
const capabilityStore = useCapabilityStore();
const textareaRef = ref<HTMLTextAreaElement | null>(null);
const isComposing = ref(false);

const sandboxLanguages: Array<{ value: SandboxLanguage; label: string }> = [
  { value: 'python', label: 'Python' },
  { value: 'sh', label: 'Shell' },
];

const isSandbox = computed(() => capabilityStore.selectedSkillName === 'sandbox');
const selectedModeUnavailable = computed(() => capabilityStore.selectedModeUnavailableReason);

const modeLabel = computed(() => {
  const name = capabilityStore.selectedSkillName;
  if (!name) return 'Smart Chat';
  return skillDisplayName(name, capabilityStore.selectedSkill?.description);
});

const modeIcon = computed(() => {
  const name = capabilityStore.selectedSkillName;
  return name ? skillDisplayIcon(name) : 'fa-regular fa-message';
});

const modeSummary = computed(() => {
  if (capabilityStore.Loading ) return 'Synchronization of Capability Directory';
  if (selectedModeUnavailable.value === 'permission_required') return 'Your account does not have permission';
  if (selectedModeUnavailable.value === 'not_configured') return 'Run Configuration Not Ready';
  if (!capabilityStore.selectedSkill) return 'Automatically select the right tool answer';
  return skillDisplaySummary(capabilityStore.selectedSkill);
});

const quickPrompts = computed(() => {
  const name = capabilityStore.selectedSkillName;
  if (name === 'web-research') {
    return ['Recent research 7 The changes in the industry in the day', 'Compare three.public sourcesThe story.', 'Check if one of the reports is accurate.'];
  }
  if (name === 'sql-assistant') {
    return ['Analysis of recent 30 Trends in day-to-day core indicators', 'Comparison of business performance by dimension', 'Check for abnormal fluctuations and indicate the conditions for the screening.'];
  }
  if (name === 'knowledge-base') {
    return ['Summarize key conclusions of uploaded documents', 'Compare the difference between two documents', 'Find OriginalEvidence, and quote'];
  }
  return [];
});

const unavailableModeMessage = computed(() =>
  selectedModeUnavailable.value === 'permission_required'
    ? 'The current account does not have the role required to use this mode to start the task。'
    : 'The operational configuration required for this mode is not ready to start the task。'
);

const footerNotice = computed(() => {
  if (isSandbox.value) return 'Codes will be executed in isolation; do not submit keys orPrivateDocument Body。';
  if (capabilityStore.selectedSkillName === 'sql-assistant') {
    return 'Data analysis allows restricted read-only access and results still need to be reviewed in the context of operational calibre。';
  }
  if (capabilityStore.selectedSkillName === 'web-research') {
    return 'NetworkpageThe information is time-sensitive, please combineSourcesTime and coverage review。';
  }
  return 'AI Possible error in generating content. Important findings to be reviewed in conjunction with reference。';
});

const handleCompositionStart = () => {
  isComposing.value = true;
};

const handleCompositionEnd = () => {
  isComposing.value = false;
};

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key === 'Enter' && !event.shiftKey && !isComposing.value) {
    event.preventDefault();
    onSend();
  }
};

const autoResize = () => {
  if (!textareaRef.value) return;
  textareaRef.value.style.height = 'auto';
  textareaRef.value.style.height = Math.min(textareaRef.value.scrollHeight, 140) + 'px';
};

const resetTextareaHeight = () => {
  if (textareaRef.value) textareaRef.value.style.height = 'auto';
};

const focusTextarea = async () => {
  await nextTick();
  textareaRef.value?.focus();
  autoResize();
};

const applyPrompt = async (prompt: string) => {
  chatStore.userInput = prompt;
  await focusTextarea();
};

const retryCapabilities = () => void capabilityStore.retryCatalog().catch(() => undefined);

const useGeneralMode = async () => {
  capabilityStore.selectSkill(null);
  await focusTextarea();
};

const selectHitlOption = async (option: string) => {
  chatStore.selectHitlOption(option);
  await focusTextarea();
};

const onSend = async () => {
  const text = chatStore.userInput.trim();
  if (!text || chatStore.isInputLocked || isComposing.value) return;
  await chatStore.handleSend();
  await nextTick();
  resetTextareaHeight();
};

onMounted(() => window.addEventListener('capability-selected', focusTextarea));
onUnmounted(() => window.removeEventListener('capability-selected', focusTextarea));
</script>

<style scoped>
.mode-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 7px;
}

.mode-trigger {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border: 1px solid var(--line);
  border-radius: 12px;
  color: var(--muted);
  background: var(--surface-soft);
  cursor: pointer;
  text-align: left;
}

.mode-trigger:hover:not(:disabled),
.mode-trigger.is-selected {
  border-color: var(--line-strong);
  color: var(--text-soft);
  background: var(--surface);
}

.mode-trigger-icon {
  display: grid;
  width: 28px;
  height: 28px;
  flex: none;
  place-items: center;
  border-radius: 9px;
  color: var(--mint);
  background: rgba(168, 246, 209, 0.07);
  font-size: var(--font-small);
}

.mode-trigger-copy {
  min-width: 0;
  flex: 1;
}

.mode-trigger-copy strong,
.mode-trigger-copy small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mode-trigger-copy strong {
  color: var(--text-soft);
  font-size: var(--font-small);
}

.mode-trigger-copy small {
  margin-top: 2px;
  color: var(--muted);
  font-size: var(--font-micro);
}

.mode-trigger kbd {
  padding: 3px 5px;
  border: 1px solid var(--line);
  border-radius: 5px;
  color: var(--muted);
  font-size: var(--font-micro);
}

.mode-trigger > .fa-chevron-down {
  font-size: var(--font-micro);
}

.mode-approval-dot {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 3px;
  padding: 3px 6px;
  border-radius: 999px;
  color: var(--warning);
  background: var(--warning-soft);
  font-size: var(--font-micro);
}

.mode-center-link {
  flex: none;
  padding: 7px 9px;
  border-radius: 9px;
  color: var(--muted);
  background: transparent;
  cursor: pointer;
  font-size: var(--font-caption);
}

.mode-center-link:hover:not(:disabled) {
  color: var(--mint);
  background: var(--surface);
}

.mode-notice {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 7px;
  padding: 8px 10px;
  border: 1px solid rgba(168, 246, 209, 0.16);
  border-radius: 10px;
  color: var(--muted);
  background: rgba(168, 246, 209, 0.04);
  font-size: var(--font-caption);
}

.mode-notice.is-error {
  border-color: rgba(255, 137, 151, 0.18);
  color: var(--danger);
  background: var(--danger-soft);
}

.mode-notice button {
  margin-left: auto;
  padding: 4px 7px;
  border-radius: 7px;
  color: inherit;
  background: var(--surface);
  cursor: pointer;
}

.mode-composer-panel {
  margin-bottom: 7px;
  padding: 9px 10px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface-soft);
}

.mode-quick-prompts,
.sandbox-language {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.mode-quick-prompts > span,
.sandbox-language > span {
  margin-right: 3px;
  color: var(--muted);
  font-size: var(--font-micro);
}

.mode-quick-prompts button,
.sandbox-language button {
  padding: 4px 7px;
  border: 1px solid var(--line);
  border-radius: 7px;
  color: var(--text-soft);
  background: var(--surface);
  cursor: pointer;
  font-size: var(--font-micro);
}

.sandbox-language button.active {
  border-color: rgba(168, 246, 209, 0.3);
  color: var(--mint);
  background: rgba(168, 246, 209, 0.06);
}

.sandbox-language small {
  margin-left: auto;
  color: var(--muted);
  font-size: var(--font-micro);
}

.chat-input-textarea.is-code-input {
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  tab-size: 2;
}

@media (max-width: 620px) {
  .mode-trigger kbd,
  .mode-center-link,
  .sandbox-language small {
    display: none;
  }

  .mode-trigger-copy small {
    max-width: 190px;
  }
}
</style>
