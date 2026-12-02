import type { EvidenceMessage } from '@/components/Chat/LiveEvidencePanel';

export type Theme = 'dark' | 'light';
export type Nav = 'chat' | 'history' | 'settings' | 'models' | 'capabilities' | 'evaluations' | 'learning' | 'support';
export type AdminNav = Exclude<Nav, 'chat' | 'history'>;
export type SelectedMode = 'web-research' | 'knowledge-base' | null;
export type CapabilityStatus = 'idle' | 'Loading ' | 'ready' | 'error';
export type Message = EvidenceMessage;
