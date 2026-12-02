import { describe, expect, it } from 'vitest';
import {
  skillCompactName,
  skillDisplayIcon,
  skillDisplayName,
  skillDisplaySummary,
} from './skillPresentation';

describe('skill presentation', () => {
  it('uses concise English copy for registered skills', () => {
    expect(skillDisplayName('web-research')).toBe('NetworkpageResearch');
    expect(skillCompactName('sandbox')).toBe('Code Sandbox');
    expect(
      skillDisplaySummary({ name: 'sql-assistant', description: 'Analyze authorized data.' })
    ).toBe('Secure read-only analysis of authorized data');
    expect(skillDisplayIcon('weather')).toBe('fa-solid fa-cloud-sun');
  });

  it('extracts the English portion of custom skill metadata', () => {
    const skill = {
      name: 'city-guide',
      description: 'Find useful city information，Queries on urban transport, attractions and open hours; noConfirmDescription of time。',
    };

    expect(skillDisplayName(skill.name, skill.description)).toBe('Query urban transport');
    expect(skillDisplaySummary(skill)).toBe('Query urban transport, attractions and opening hours');
  });

  it('does not expose an English-only custom description to users', () => {
    const skill = { name: 'internal-helper', description: 'Run an internal workflow.' };

    expect(skillDisplayName(skill.name, skill.description)).toBe('Customised Capabilities');
    expect(skillDisplaySummary(skill)).toBe('Specialized capacity');
  });
});
