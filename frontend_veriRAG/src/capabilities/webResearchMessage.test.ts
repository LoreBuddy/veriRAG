import { describe, expect, it } from 'vitest';
import { createWebResearchMessage } from './webResearchMessage';

describe('createWebResearchMessage', () => {
  it('uses the explicit web-research skill activation and trims the user prompt', () => {
    expect(createWebResearchMessage('  Findpublic sources  ', '/web-research')).toBe(
      '/web-research\nFindpublic sources'
    );
  });
});
