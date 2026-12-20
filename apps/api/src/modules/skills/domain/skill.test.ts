import { describe, expect, it } from 'vitest';
import { matchesQuery, normalizeTags } from './skill.js';

describe('skill listings', () => {
  it('normalizes tags', () => {
    expect(normalizeTags([' English ', 'english', 'x', 'Spoken'])).toEqual(['english', 'spoken']);
  });
  it('matches every search word anywhere', () => {
    const l = { title: 'Spoken English for interviews', description: null, tags: ['tutor'] };
    expect(matchesQuery(l, 'english tutor')).toBe(true);
    expect(matchesQuery(l, 'guitar')).toBe(false);
  });
});
