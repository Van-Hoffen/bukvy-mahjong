import { describe, expect, it } from 'vitest';
import {
  deriveLetterContext,
  getLetterStatus,
  getLearningOverview,
  recordLearningEvidence,
  learningTokenKey,
  normalizeLearningProgress,
  type LetterStatus,
} from './learning-progress';
import type { LearningEvidence, LearningProgress } from './types';

const empty: LearningProgress = { tokens: {}, successfulWordPictureMatches: [] };

function evidence(overrides: Partial<LearningEvidence>): LearningEvidence {
  return {
    token: 'м', kind: 'letter', source: 'alphabet',
    activity: 'letter-recognition', outcome: 'success', occurredAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('learning progress contract', () => {
  it('updates direct letter and source counters for successes and mistakes', () => {
    let progress = recordLearningEvidence(empty, evidence({ outcome: 'success', quality: 0.8 }));
    progress = recordLearningEvidence(progress, evidence({ outcome: 'mistake', occurredAt: '2026-01-02T00:00:00Z' }));
    const token = progress.tokens[learningTokenKey('м', 'letter')];
    expect(token).toMatchObject({ attempts: 2, successes: 1, mistakes: 1, bestQuality: 0.8 });
    expect(token.bySource.alphabet).toMatchObject({ attempts: 2, successes: 1, mistakes: 1 });
  });

  it('aggregates syllables and derives contextual letters', () => {
    const progress = recordLearningEvidence(empty, evidence({ token: 'ма', kind: 'syllable', source: 'mahjong', activity: 'syllable-pair' }));
    expect(progress.tokens[learningTokenKey('ма', 'syllable')]).toMatchObject({ kind: 'syllable', successes: 1 });
    expect(deriveLetterContext(progress, 'ма', 'syllable')).toEqual([
      expect.objectContaining({ letter: 'М', token: 'МА', kind: 'syllable' }),
      expect.objectContaining({ letter: 'А', token: 'МА', kind: 'syllable' }),
    ]);
  });

  it('aggregates words and derives context for every letter', () => {
    const progress = recordLearningEvidence(empty, evidence({ token: 'мак', kind: 'word', source: 'mahjong', activity: 'word-pair' }));
    expect(progress.tokens[learningTokenKey('мак', 'word')]).toMatchObject({ kind: 'word', successes: 1 });
    expect(deriveLetterContext(progress, 'мак', 'word')).toHaveLength(3);
  });

  it('marks word-picture as reading but not picture-picture', () => {
    const reading = recordLearningEvidence(empty, evidence({ token: 'мак', kind: 'word', activity: 'word-picture-match' }));
    const picture = recordLearningEvidence(empty, evidence({ token: 'мак', kind: 'word', activity: 'picture-match' }));
    expect(reading.tokens[learningTokenKey('мак', 'word')].readingSuccesses).toBe(1);
    expect(reading.successfulWordPictureMatches).toEqual(['МАК']);
    expect(picture.tokens[learningTokenKey('мак', 'word')].readingSuccesses).toBe(0);
    expect(picture.successfulWordPictureMatches).toEqual([]);
  });

  it('accepts unknown source and activity and clamps quality', () => {
    const progress = recordLearningEvidence(empty, evidence({ source: 'future-game', activity: 'new-exercise', quality: 4 }));
    expect(progress.tokens[learningTokenKey('м', 'letter')].bySource['future-game']).toBeDefined();
    expect(progress.tokens[learningTokenKey('м', 'letter')].bestQuality).toBe(1);
  });

  it('exposes provisional statuses and overview without raw events', () => {
    let progress = empty;
    for (let i = 0; i < 3; i += 1) progress = recordLearningEvidence(progress, evidence({ occurredAt: `2026-01-0${i + 1}T00:00:00Z` }));
    expect(getLetterStatus(progress, 'м')).toBe('узнаёт' satisfies LetterStatus);
    expect(getLearningOverview(progress).tokens).toHaveLength(1);
    expect('events' in progress).toBe(false);
  });

  it('keeps syllable and word identities separate', () => {
    let progress = recordLearningEvidence(empty, evidence({ token: 'ма', kind: 'syllable' }));
    progress = recordLearningEvidence(progress, evidence({ token: 'ма', kind: 'word' }));
    expect(progress.tokens[learningTokenKey('ма', 'syllable')].attempts).toBe(1);
    expect(progress.tokens[learningTokenKey('ма', 'word')].attempts).toBe(1);
  });

  it('keeps token and source lastSeen monotonic', () => {
    let progress = recordLearningEvidence(empty, evidence({ occurredAt: '2026-01-03T00:00:00Z' }));
    progress = recordLearningEvidence(progress, evidence({ occurredAt: '2026-01-01T00:00:00Z' }));
    const token = progress.tokens[learningTokenKey('м', 'letter')];
    expect(token.lastSeen).toBe('2026-01-03T00:00:00.000Z');
    expect(token.bySource.alphabet.lastSeen).toBe(token.lastSeen);
  });

  it('counts contextual successes in letter status but never directly recognizes them', () => {
    let progress = empty;
    for (let i = 0; i < 5; i += 1) progress = recordLearningEvidence(progress, evidence({ token: 'ма', kind: 'syllable', source: i < 2 ? `s${i}` : 's2', activity: 'syllable-pair' }));
    expect(getLetterStatus(progress, 'м')).toBe('уверенно знает');
    expect(getLearningOverview(progress).letters).toEqual([]);
  });

  it('derives only Cyrillic letters, including repeated letters once, for matching kind', () => {
    let progress = recordLearningEvidence(empty, evidence({ token: 'мама-1', kind: 'word' }));
    expect(deriveLetterContext(progress, 'мама-1', 'word').map((item) => item.letter)).toEqual(['М', 'А']);
    expect(deriveLetterContext(progress, 'мама-1', 'syllable')).toEqual([]);
  });

  it('normalizes partial legacy progress and bounds collections', () => {
    const normalized = normalizeLearningProgress({ tokens: { old: { token: ' м ', kind: 'letter', attempts: 2 } } });
    expect(normalized.tokens[learningTokenKey('м', 'letter')]).toMatchObject({ attempts: 2, bySource: {} });
    expect(normalizeLearningProgress(null)).toEqual({ tokens: {}, successfulWordPictureMatches: [] });
  });

  it('does not derive context for non-Cyrillic or mismatched tokens', () => {
    let progress = recordLearningEvidence(empty, evidence({ token: 'abc-1', kind: 'word' }));
    expect(deriveLetterContext(progress, 'abc-1', 'word')).toEqual([]);
    expect(getLetterStatus(progress, '1')).toBe('не знакомится');
  });
});
