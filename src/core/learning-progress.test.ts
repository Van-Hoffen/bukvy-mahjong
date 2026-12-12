import { describe, expect, it } from 'vitest';
import {
  alphabetLearningActivity,
  alphabetLetterStats,
  mahjongPairEvidence,
  recordAlphabetLetterAnswer,
  recordAlphabetOrderPlacement,
  recordDotsLetterDrawing,
} from '../app';
import {
  awardMasteredLetters,
  DIRECT_LETTER_ACTIVITIES,
  deriveLetterContext,
  deriveLetterHardSuccesses,
  getLetterStatus,
  getLearningOverview,
  isDirectLetterActivity,
  isLetterMastered,
  LEARNING_LIMITS,
  MASTERY_POLICY,
  recordLearningEvidence,
  learningTokenKey,
  normalizeLearningProgress,
  type LetterStatus,
} from './learning-progress';
import { createDefaultProgress } from './storage';
import type { LearningEvidence, LearningProgress, Progress } from './types';

const empty: LearningProgress = {
  tokens: {},
  successfulWordPictureMatches: [],
  rewardedLetters: [],
};

function recordWordPair(
  progress: Progress,
  token: string,
  activity: 'word-pair' | 'word-picture-match' | 'picture-match',
): Progress {
  return {
    ...progress,
    learning: recordLearningEvidence(progress.learning, evidence({
      token,
      kind: 'word',
      source: 'mahjong',
      activity,
    })),
  };
}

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

  it('counts direct successes only for direct letter-recognition activities', () => {
    expect(DIRECT_LETTER_ACTIVITIES).toEqual([
      'letter-recognition',
      'picture-letter-recognition',
    ]);
    expect(isDirectLetterActivity('letter-recognition')).toBe(true);
    expect(isDirectLetterActivity('picture-letter-recognition')).toBe(true);
    expect(isDirectLetterActivity('letter-pair')).toBe(false);
    expect(isDirectLetterActivity('alphabet-sequence')).toBe(false);

    let progress = recordLearningEvidence(empty, evidence({ outcome: 'success', activity: 'letter-recognition' }));
    expect(progress.tokens[learningTokenKey('м', 'letter')].directSuccesses).toBe(1);
    progress = recordLearningEvidence(progress, evidence({ outcome: 'mistake', activity: 'picture-letter-recognition' }));
    expect(progress.tokens[learningTokenKey('м', 'letter')].directSuccesses).toBe(1);
    progress = recordLearningEvidence(progress, evidence({ outcome: 'success', activity: 'alphabet-sequence' }));
    expect(progress.tokens[learningTokenKey('м', 'letter')].directSuccesses).toBe(1);
    progress = recordLearningEvidence(progress, evidence({ token: 'ма', kind: 'syllable', activity: 'letter-recognition' }));
    expect(progress.tokens[learningTokenKey('ма', 'syllable')].directSuccesses).toBe(0);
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
    expect(getLetterStatus(progress, 'м')).toBe('знакомится');
    expect(getLearningOverview(progress).letters).toEqual([]);
  });

  it('keeps order-only and dots-only letters at знакомится', () => {
    const order = recordAlphabetOrderPlacement(createDefaultProgress(), ['м'], '2026-02-01T10:00:00Z');
    expect(order.learning.tokens[learningTokenKey('м', 'letter')].directSuccesses).toBe(0);
    expect(getLetterStatus(order.learning, 'м')).toBe('знакомится');

    const dots = recordDotsLetterDrawing(createDefaultProgress(), 'м', 3, '2026-02-01T10:00:00Z');
    expect(dots.learning.tokens[learningTokenKey('м', 'letter')].directSuccesses).toBe(0);
    expect(getLetterStatus(dots.learning, 'м')).toBe('знакомится');
  });

  it('promotes direct alphabet recognition to узнаёт', () => {
    const progress = recordAlphabetLetterAnswer(createDefaultProgress(), 2, 'м', 'success', '2026-02-01T10:00:00Z');
    expect(progress.learning.tokens[learningTokenKey('м', 'letter')].directSuccesses).toBe(1);
    expect(getLetterStatus(progress.learning, 'м')).toBe('узнаёт');
  });

  it('reinforces direct recognition with contextual evidence', () => {
    let progress = recordLearningEvidence(empty, evidence({ source: 'alphabet', activity: 'letter-recognition', outcome: 'success' }));
    progress = recordLearningEvidence(progress, evidence({ token: 'ма', kind: 'syllable', source: 'mahjong', activity: 'syllable-pair', outcome: 'success' }));
    expect(getLetterStatus(progress, 'м')).toBe('закрепляет');
  });

  it('requires enough direct successes and sources for уверенно знает', () => {
    let progress = empty;
    for (let i = 0; i < 4; i += 1) {
      progress = recordLearningEvidence(progress, evidence({ source: 'alphabet', activity: 'letter-recognition', outcome: 'success' }));
    }
    progress = recordLearningEvidence(progress, evidence({ token: 'ма', kind: 'syllable', source: 'mahjong', activity: 'syllable-pair', outcome: 'success' }));
    expect(getLetterStatus(progress, 'м')).toBe('закрепляет');
    progress = recordLearningEvidence(progress, evidence({ source: 'alphabet', activity: 'letter-recognition', outcome: 'success' }));
    expect(getLetterStatus(progress, 'м')).toBe('уверенно знает');
  });

  it('derives only Cyrillic letters, including repeated letters once, for matching kind', () => {
    let progress = recordLearningEvidence(empty, evidence({ token: 'мама-1', kind: 'word' }));
    expect(deriveLetterContext(progress, 'мама-1', 'word').map((item) => item.letter)).toEqual(['М', 'А']);
    expect(deriveLetterContext(progress, 'мама-1', 'syllable')).toEqual([]);
  });

  it('normalizes partial legacy progress and bounds collections', () => {
    const normalized = normalizeLearningProgress({ tokens: { old: { token: ' м ', kind: 'letter', attempts: 2 } } });
    expect(normalized.tokens[learningTokenKey('м', 'letter')]).toMatchObject({ attempts: 2, bySource: {} });
    expect(normalizeLearningProgress(null)).toEqual({
      tokens: {},
      successfulWordPictureMatches: [],
      rewardedLetters: [],
    });
  });

  it('does not derive context for non-Cyrillic or mismatched tokens', () => {
    let progress = recordLearningEvidence(empty, evidence({ token: 'abc-1', kind: 'word' }));
    expect(deriveLetterContext(progress, 'abc-1', 'word')).toEqual([]);
    expect(getLetterStatus(progress, '1')).toBe('не знакомится');
  });

  it('normalizes partial and legacy state at every public read boundary', () => {
    const legacy = { tokens: { м: { attempts: 2, successes: 1, bySource: undefined } } } as unknown as LearningProgress;
    expect(getLetterStatus(legacy, 'м')).toBe('знакомится');
    expect(normalizeLearningProgress(legacy).tokens[learningTokenKey('м', 'letter')].directSuccesses).toBe(0);
    expect(deriveLetterContext(legacy, 'мама', 'word')).toEqual([]);
    expect(getLearningOverview(legacy)).toMatchObject({ wordPictureMatches: [] });
    expect(getLearningOverview(legacy).tokens).toHaveLength(1);
  });

  it('bounds stored tokens when evidence exceeds the token limit', () => {
    let progress = empty;
    for (let i = 0; i < LEARNING_LIMITS.maxTokens + 1; i += 1) {
      progress = recordLearningEvidence(progress, evidence({ token: `м${i}`, kind: 'word' }));
    }
    expect(Object.keys(progress.tokens)).toHaveLength(LEARNING_LIMITS.maxTokens);
  });

  it('bounds sources per token when evidence exceeds the source limit', () => {
    let progress = empty;
    for (let i = 0; i < LEARNING_LIMITS.maxSourcesPerToken + 1; i += 1) {
      progress = recordLearningEvidence(progress, evidence({ source: `source-${i}` }));
    }
    const token = progress.tokens[learningTokenKey('м', 'letter')];
    expect(Object.keys(token.bySource)).toHaveLength(LEARNING_LIMITS.maxSourcesPerToken);
  });

  it('bounds successful word-picture matches when evidence exceeds the match limit', () => {
    let progress = empty;
    for (let i = 0; i < LEARNING_LIMITS.maxWordPictureMatches + 1; i += 1) {
      progress = recordLearningEvidence(progress, evidence({ token: `слово-${i}`, kind: 'word', activity: 'word-picture-match' }));
    }
    expect(progress.successfulWordPictureMatches).toHaveLength(LEARNING_LIMITS.maxWordPictureMatches);
  });
});

describe('alphabet mode adapters', () => {
  it('maps only direct-recognition modes to evidence activities', () => {
    expect(alphabetLearningActivity(1)).toBeNull();
    expect(alphabetLearningActivity(2)).toBe('letter-recognition');
    expect(alphabetLearningActivity(3)).toBe('picture-letter-recognition');
    expect(alphabetLearningActivity(4)).toBeNull();
  });

  it('records success and mistake for modes 2 and 3 without touching points', () => {
    let progress = createDefaultProgress();
    progress = recordAlphabetLetterAnswer(progress, 2, 'м', 'success', '2026-01-01T10:00:00Z');
    progress = recordAlphabetLetterAnswer(progress, 2, 'м', 'mistake', '2026-01-02T10:00:00Z');
    progress = recordAlphabetLetterAnswer(progress, 3, 'а', 'success', '2026-01-03T10:00:00Z');
    expect(progress.alphabet.points).toBe(0);
    expect(progress.alphabet.bonusProgress).toBe(0);
    expect(alphabetLetterStats(progress, 'м')).toEqual({
      attempts: 2,
      correct: 1,
      lastSeen: '2026-01-02',
    });
    expect(alphabetLetterStats(progress, 'а')).toEqual({
      attempts: 1,
      correct: 1,
      lastSeen: '2026-01-03',
    });
    expect(progress.learning.tokens[learningTokenKey('м', 'letter')].bySource.alphabet).toMatchObject({
      attempts: 2,
      successes: 1,
      mistakes: 1,
    });
  });

  it('does not record view or picture-match modes as direct recognition', () => {
    const base = createDefaultProgress();
    for (const mode of [1, 4] as const) {
      const progress = recordAlphabetLetterAnswer(base, mode, 'м', 'success', '2026-01-01T00:00:00Z');
      expect(progress).toBe(base);
      expect(progress.learning.tokens).toEqual({});
      expect(alphabetLetterStats(progress, 'м')).toBeNull();
    }
  });
});

describe('order and dots adapters', () => {
  it('records one alphabet-sequence success per newly placed letter, not direct alphabet stats', () => {
    let progress = recordAlphabetOrderPlacement(
      createDefaultProgress(),
      ['м', 'а'],
      '2026-02-01T10:00:00Z',
    );
    for (const letter of ['м', 'а']) {
      const token = progress.learning.tokens[learningTokenKey(letter, 'letter')];
      expect(token.bySource.order).toMatchObject({
        attempts: 1,
        successes: 1,
        mistakes: 0,
      });
      expect(token.bySource.alphabet).toBeUndefined();
      expect(alphabetLetterStats(progress, letter)).toBeNull();
    }
    expect(progress.alphabet.points).toBe(0);
  });

  it('aggregates repeated order placements without touching rewards', () => {
    let progress = recordAlphabetOrderPlacement(createDefaultProgress(), ['м'], '2026-02-01T10:00:00Z');
    progress = recordAlphabetOrderPlacement(progress, ['м'], '2026-02-02T10:00:00Z');
    const source = progress.learning.tokens[learningTokenKey('м', 'letter')].bySource.order;
    expect(source).toMatchObject({ attempts: 2, successes: 2 });
    expect(source.lastSeen).toBe('2026-02-02T10:00:00.000Z');
    expect(progress.alphabet.points).toBe(0);
    expect(progress.alphabet.bonusProgress).toBe(0);
    expect(progress.order.bestStars).toEqual({});
  });

  it('records dots drawing quality without changing stars or wallet', () => {
    let progress = recordDotsLetterDrawing(createDefaultProgress(), 'а', 2, '2026-02-01T10:00:00Z');
    const source = progress.learning.tokens[learningTokenKey('а', 'letter')].bySource.dots;
    expect(source).toMatchObject({ attempts: 1, successes: 0 });
    expect(source.bestQuality).toBeCloseTo(2 / 3);
    expect(progress.dots).toEqual({});
    expect(progress.alphabet.points).toBe(0);
  });

  it('aggregates repeated dots results and keeps the best quality', () => {
    let progress = recordDotsLetterDrawing(createDefaultProgress(), 'а', 1, '2026-02-01T10:00:00Z');
    progress = recordDotsLetterDrawing(progress, 'а', 3, '2026-02-02T10:00:00Z');
    const token = progress.learning.tokens[learningTokenKey('а', 'letter')];
    expect(token.bySource.dots).toMatchObject({ attempts: 2, successes: 1 });
    expect(token.bestQuality).toBe(1);
    expect(token.lastSeen).toBe('2026-02-02T10:00:00.000Z');
    expect(progress.dots).toEqual({});
    expect(progress.alphabet.points).toBe(0);
  });
});

describe('mahjong pair adapters', () => {
  it('classifies token pairs by the actual token length', () => {
    expect(mahjongPairEvidence('м', 'token', 'token')).toEqual({
      token: 'М',
      kind: 'letter',
      activity: 'letter-pair',
      outcome: 'success',
      mastery: 'none',
    });
    expect(mahjongPairEvidence('ма', 'token', 'token')).toEqual({
      token: 'МА',
      kind: 'syllable',
      activity: 'syllable-pair',
      outcome: 'success',
      mastery: 'none',
    });
    expect(mahjongPairEvidence('мак', 'token', 'token')).toEqual({
      token: 'МАК',
      kind: 'word',
      activity: 'word-pair',
      outcome: 'success',
      mastery: 'hard',
    });
  });

  it('keeps word-picture reading and picture-picture non-learning', () => {
    expect(mahjongPairEvidence('мак', 'token', 'picture')).toEqual({
      token: 'МАК',
      kind: 'word',
      activity: 'word-picture-match',
      outcome: 'success',
      mastery: 'hard',
    });
    expect(mahjongPairEvidence('мак', 'picture', 'token')).toMatchObject({
      kind: 'word',
      activity: 'word-picture-match',
    });
    expect(mahjongPairEvidence('мак', 'picture', 'picture')).toEqual({
      token: 'МАК',
      kind: 'word',
      activity: 'picture-match',
      outcome: 'success',
      mastery: 'none',
    });
  });

  it('normalizes the token and rejects empty tokens', () => {
    expect(mahjongPairEvidence('  мак ', 'token', 'picture')?.token).toBe('МАК');
    expect(mahjongPairEvidence('   ', 'token', 'token')).toBeNull();
  });

  it('uses faces, not the level mode, for mixed levels', () => {
    // В mixed первая половина пар — слово+картинка, вторая — картинка+картинка.
    expect(mahjongPairEvidence('мак', 'token', 'picture')?.activity).toBe('word-picture-match');
    expect(mahjongPairEvidence('мак', 'picture', 'picture')).toEqual({
      token: 'МАК',
      kind: 'word',
      activity: 'picture-match',
      outcome: 'success',
      mastery: 'none',
    });
  });

  it('counts word-pair and word-picture-match as reading successes', () => {
    const wordPair = recordLearningEvidence(empty, evidence({ token: 'мак', kind: 'word', source: 'mahjong', activity: 'word-pair' }));
    const wordPicture = recordLearningEvidence(empty, evidence({ token: 'мак', kind: 'word', source: 'mahjong', activity: 'word-picture-match' }));
    const picturePair = recordLearningEvidence(empty, evidence({ token: 'мак', kind: 'word', source: 'mahjong', activity: 'picture-match' }));
    expect(wordPair.tokens[learningTokenKey('мак', 'word')].readingSuccesses).toBe(1);
    expect(wordPair.successfulWordPictureMatches).toEqual([]);
    expect(wordPicture.tokens[learningTokenKey('мак', 'word')].readingSuccesses).toBe(1);
    expect(picturePair.tokens[learningTokenKey('мак', 'word')].readingSuccesses).toBe(0);
  });

  it('does not count word-pair activity on syllables or letters as reading', () => {
    const syllable = recordLearningEvidence(empty, evidence({ token: 'ма', kind: 'syllable', source: 'mahjong', activity: 'word-pair' }));
    const letter = recordLearningEvidence(empty, evidence({ token: 'м', kind: 'letter', source: 'mahjong', activity: 'word-picture-match' }));
    expect(syllable.tokens[learningTokenKey('ма', 'syllable')].readingSuccesses).toBe(0);
    expect(letter.tokens[learningTokenKey('м', 'letter')].readingSuccesses).toBe(0);
    expect(syllable.successfulWordPictureMatches).toEqual([]);
    expect(letter.successfulWordPictureMatches).toEqual([]);
  });
});

describe('picture-match does not confirm letter status', () => {
  it('does not promote a direct letter with picture-pair context', () => {
    let progress = recordLearningEvidence(
      empty,
      evidence({ token: 'м', source: 'alphabet', activity: 'letter-recognition' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({
        token: 'мак',
        kind: 'word',
        source: 'mahjong',
        activity: 'picture-match',
      }),
    );
    expect(getLetterStatus(progress, 'м')).toBe('узнаёт');
  });
});

describe('mastery thresholds and one-time star award', () => {
  function threeDirect(progress: Progress = createDefaultProgress()): Progress {
    let next = progress;
    for (const mode of [2, 2, 3] as const) {
      next = recordAlphabetLetterAnswer(
        next,
        mode,
        'м',
        'success',
        '2026-03-01T10:00:00Z',
      );
    }
    return next;
  }

  it('learns a letter only after three direct and one hard success', () => {
    expect(MASTERY_POLICY).toMatchObject({
      directSuccesses: 3,
      hardSuccesses: 1,
      reward: 5,
    });
    let progress = threeDirect();
    expect(isLetterMastered(progress.learning, 'м')).toBe(false);
    expect(awardMasteredLetters(progress, 'м', 'letter')).toMatchObject({
      awarded: [],
    });

    progress = recordWordPair(progress, 'мак', 'word-pair');
    expect(deriveLetterHardSuccesses(progress.learning, 'м')).toBe(1);
    expect(isLetterMastered(progress.learning, 'м')).toBe(true);

    const result = awardMasteredLetters(progress, 'мак', 'word');
    expect(result.awarded).toEqual(['М']);
    expect(result.progress.alphabet.points).toBe(5);
    expect(result.progress.learning.rewardedLetters).toEqual(['М']);
  });

  it('awards a learned letter exactly once', () => {
    let progress = recordWordPair(threeDirect(), 'мак', 'word-pair');
    const first = awardMasteredLetters(progress, 'м', 'letter');
    const second = awardMasteredLetters(first.progress, 'м', 'letter');
    const third = awardMasteredLetters(second.progress, 'мак', 'word');
    expect(first.awarded).toEqual(['М']);
    expect(second.awarded).toEqual([]);
    expect(third.awarded).toEqual([]);
    expect(third.progress.alphabet.points).toBe(5);
    expect(third.progress.learning.rewardedLetters).toEqual(['М']);
  });

  it('does not award a direct-only letter', () => {
    const result = awardMasteredLetters(threeDirect(), 'м', 'letter');
    expect(result.awarded).toEqual([]);
    expect(result.progress.alphabet.points).toBe(0);
  });

  it('does not award a hard-only letter without direct recognition', () => {
    const progress = recordWordPair(createDefaultProgress(), 'мак', 'word-pair');
    const result = awardMasteredLetters(progress, 'мак', 'word');
    expect(result.awarded).toEqual([]);
    expect(result.progress.alphabet.points).toBe(0);
  });

  it('does not award from picture-match or word-picture alone for a letter', () => {
    const picture = recordWordPair(threeDirect(), 'мак', 'picture-match');
    expect(awardMasteredLetters(picture, 'мак', 'word').awarded).toEqual([]);

    const wordPicture = recordWordPair(createDefaultProgress(), 'мак', 'word-picture-match');
    expect(awardMasteredLetters(wordPicture, 'мак', 'word').awarded).toEqual([]);
  });

  it('counts order hard only on levels 3 and 4', () => {
    const early = recordAlphabetOrderPlacement(
      threeDirect(),
      ['м'],
      '2026-03-02T10:00:00Z',
      1,
    );
    expect(
      awardMasteredLetters(early, 'м', 'letter').awarded,
    ).toEqual([]);

    for (const levelIndex of [2, 3]) {
      const late = recordAlphabetOrderPlacement(
        threeDirect(),
        ['м'],
        '2026-03-02T10:00:00Z',
        levelIndex,
      );
      const result = awardMasteredLetters(late, 'м', 'letter');
      expect(result.awarded).toEqual(['М']);
      expect(result.progress.alphabet.points).toBe(5);
    }
  });

  it('does not count dots as hard evidence', () => {
    const progress = recordDotsLetterDrawing(
      threeDirect(),
      'м',
      3,
      '2026-03-02T10:00:00Z',
    );
    expect(awardMasteredLetters(progress, 'м', 'letter').awarded).toEqual([]);
  });

  it('derives hard success from word letters and ignores unrelated tokens', () => {
    const progress = recordWordPair(threeDirect(), 'мак', 'word-pair');
    expect(deriveLetterHardSuccesses(progress.learning, 'м')).toBe(1);
    expect(deriveLetterHardSuccesses(progress.learning, 'а')).toBe(1);
    expect(deriveLetterHardSuccesses(progress.learning, 'к')).toBe(1);
    expect(deriveLetterHardSuccesses(progress.learning, 'я')).toBe(0);
    expect(isLetterMastered(progress.learning, 'а')).toBe(false);
  });

  it('keeps old per-answer wallet awards removed', () => {
    const answered = recordAlphabetLetterAnswer(
      createDefaultProgress(),
      2,
      'м',
      'success',
      '2026-03-01T10:00:00Z',
    );
    const ordered = recordAlphabetOrderPlacement(
      answered,
      ['м'],
      '2026-03-01T10:00:00Z',
      3,
    );
    const drawn = recordDotsLetterDrawing(
      ordered,
      'м',
      3,
      '2026-03-01T10:00:00Z',
    );
    // Only a complete mastery award may grow the common wallet.
    expect(answered.alphabet.points).toBe(0);
    expect(ordered.alphabet.points).toBe(0);
    expect(drawn.alphabet.points).toBe(0);
    expect(drawn.alphabet.bonusProgress).toBe(0);
  });

  it('accepts an explicit future mastery source', () => {
    let progress: LearningProgress = threeDirect().learning;
    progress = recordLearningEvidence(
      progress,
      evidence({
        source: 'future-game',
        activity: 'new-hard-exercise',
        mastery: 'hard',
      }),
    );
    const withFuture: Progress = { ...createDefaultProgress(), learning: progress };
    const result = awardMasteredLetters(withFuture, 'м', 'letter');
    expect(result.awarded).toEqual(['М']);
    expect(result.progress.alphabet.points).toBe(5);
  });

  it('normalizes and bounds rewarded letters without retroactive awards', () => {
    const normalized = normalizeLearningProgress({
      rewardedLetters: ['м', ' М ', 'я', 42, 'м'],
    });
    expect(normalized.rewardedLetters).toEqual(['М', 'Я']);
    expect(normalizeLearningProgress({ tokens: {} }).rewardedLetters).toEqual([]);

    const many = [
      ...Array.from({ length: 32 }, (_, index) =>
        String.fromCharCode(0x410 + index),
      ),
      'Ё',
      'А',
    ];
    expect(
      normalizeLearningProgress({ rewardedLetters: many }).rewardedLetters.length,
    ).toBe(MASTERY_POLICY.maxRewardedLetters);
  });
});
