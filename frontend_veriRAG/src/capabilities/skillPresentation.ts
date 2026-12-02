import type { CapabilitySkill } from '@/types/capabilities';

interface SkillPresentation {
  label: string;
  compactLabel: string;
  summary: string;
  icon: string;
}

const presentations: Record<string, SkillPresentation> = {
  'knowledge-base': {
    label: 'Knowledge BaseQuestions and answers',
    compactLabel: 'Knowledge Base',
    summary: 'Based on uploaded documents and referencesEvidenceAnswer!',
    icon: 'fa-regular fa-bookmark',
  },
  'web-research': {
    label: 'NetworkpageResearch',
    compactLabel: 'NetworkpageResearch',
    summary: 'RetrievalOpen WebpageAnd provide authentication.Sources',
    icon: 'fa-solid fa-globe',
  },
  'sql-assistant': {
    label: 'Data analysis',
    compactLabel: 'Data analysis',
    summary: 'Secure read-only analysis of authorized data',
    icon: 'fa-solid fa-database',
  },
  sandbox: {
    label: 'Code Sandbox',
    compactLabel: 'Code Sandbox',
    summary: 'Safely enforce code in quarantine.',
    icon: 'fa-solid fa-terminal',
  },
  weather: {
    label: 'Organisation',
    compactLabel: 'Organisation',
    summary: 'Query weather, temperature and future forecasts',
    icon: 'fa-solid fa-cloud-sun',
  },
};

const firstChineseIndex = (value: string) => value.search(/[\u3400-\u9fff]/u);

const shorten = (value: string, maxLength: number) =>
  value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;

const chineseSummary = (description: string) => {
  const normalized = description.replace(/\s+/g, ' ').trim();
  const start = firstChineseIndex(normalized);
  if (start < 0) return '';
  const chinesePart = normalized.slice(start).replace(/^[，,、\s]+/u, '');
  return chinesePart.split(/[；;。.!?\n]/u)[0]?.trim() || '';
};

export const skillDisplayName = (name: string, description = '') => {
  const presentation = presentations[name];
  if (presentation) return presentation.label;
  const summary = chineseSummary(description);
  if (!summary) return 'Customised Capabilities';
  const firstClause = summary.split(/[，,、：:]/u)[0]?.trim() || summary;
  return shorten(firstClause, 10);
};

export const skillCompactName = (name: string, description = '') =>
  presentations[name]?.compactLabel || skillDisplayName(name, description);

export const skillDisplaySummary = (skill: Pick<CapabilitySkill, 'name' | 'description'>) =>
  presentations[skill.name]?.summary ||
  shorten(chineseSummary(skill.description), 32) ||
  'Specialized capacity';

export const skillDisplayIcon = (name: string) =>
  presentations[name]?.icon || 'fa-solid fa-wand-magic-sparkles';
