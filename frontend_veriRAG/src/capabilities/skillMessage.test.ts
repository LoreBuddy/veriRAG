import { describe, expect, it } from 'vitest';
import { createSkillMessage } from './skillMessage';

describe('createSkillMessage', () => {
    it('adds the selected skill activation and trims the prompt', () => {
        expect(
            createSkillMessage('  FindPrivateDocument  ', {
                name: 'knowledge-base',
                activation: '/knowledge-base',
                available: true,
            })
        ).toBe('/knowledge-base\nFindPrivateDocument');
    });

    it('falls back to a plain prompt when the skill is unavailable', () => {
        expect(
            createSkillMessage(' FindPrivateDocument ', {
                name: 'knowledge-base',
                activation: '/knowledge-base',
                available: false,
            })
        ).toBe('FindPrivateDocument');
    });
});
