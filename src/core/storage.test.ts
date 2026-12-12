import { describe, expect, it } from 'vitest';
import { learningTokenKey } from './learning-progress';
import {
  createDefaultProgress,
  DEFAULT_PROGRESS,
  normalizeProgress,
} from './storage';

const emptyLearning = {
  tokens: {},
  successfulWordPictureMatches: [],
  rewardedLetters: [],
};

describe('storage learning progress normalization', () => {
  it('adds an empty learning state when it is missing', () => {
    expect(normalizeProgress({}).learning).toEqual(emptyLearning);
    expect(normalizeProgress({ alphabet: { points: 3 } }).learning).toEqual(
      emptyLearning,
    );
  });

  it('defaults partial learning state without inventing matches', () => {
    expect(normalizeProgress({ learning: { tokens: {} } }).learning).toEqual(
      emptyLearning,
    );
  });

  it('sanitizes malformed learning token and source records', () => {
    const progress = normalizeProgress({
      learning: {
        tokens: {
          'letter:М': {
            token: ' м ',
            kind: 'nonsense',
            attempts: -2,
            successes: 'many',
            mistakes: 1.7,
            bestQuality: 5,
            readingSuccesses: -1,
            directSuccesses: -3,
            bySource: {
              '': { attempts: 3, successes: 1, mistakes: 2, bestQuality: 2, lastSeen: 'not-a-date' },
            },
          },
          broken: null,
        },
        successfulWordPictureMatches: ['мак', 42, ' мак ', ''],
      },
    });
    const token = progress.learning.tokens[learningTokenKey('М', 'letter')];
    expect(token).toMatchObject({
      token: 'М',
      kind: 'letter',
      attempts: 0,
      successes: 0,
      mistakes: 1,
      bestQuality: 1,
      readingSuccesses: 0,
      directSuccesses: 0,
      lastSeen: '',
    });
    expect(token.bySource.unknown).toMatchObject({
      attempts: 3,
      successes: 1,
      mistakes: 2,
      bestQuality: 1,
      lastSeen: '',
    });
    expect(Object.keys(progress.learning.tokens)).toHaveLength(1);
    expect(progress.learning.successfulWordPictureMatches).toEqual(['МАК']);
  });

  it('migrates legacy alphabet stats into direct letter-recognition aggregates only', () => {
    const progress = normalizeProgress({
      alphabet: {
        points: 12,
        bonusProgress: 2,
        bonusesEarned: 1,
        stats: {
          М: { attempts: 5, correct: 3, lastSeen: '2026-01-02T00:00:00Z' },
          а: { attempts: 2, correct: 2, lastSeen: '2026-01-03T00:00:00Z' },
          Я: { attempts: 2, correct: 5, lastSeen: '' },
          Ё: { attempts: 0, correct: 0, lastSeen: '' },
        },
      },
    });

    expect(
      progress.learning.tokens[learningTokenKey('М', 'letter')],
    ).toMatchObject({
      kind: 'letter',
      attempts: 5,
      successes: 3,
      mistakes: 2,
      directSuccesses: 3,
      lastSeen: '2026-01-02T00:00:00.000Z',
      bySource: {
        alphabet: {
          attempts: 5,
          successes: 3,
          mistakes: 2,
          lastSeen: '2026-01-02T00:00:00.000Z',
        },
      },
    });
    expect(
      progress.learning.tokens[learningTokenKey('А', 'letter')],
    ).toMatchObject({ attempts: 2, successes: 2, mistakes: 0, directSuccesses: 2 });
    expect(
      progress.learning.tokens[learningTokenKey('Я', 'letter')],
    ).toMatchObject({ attempts: 2, successes: 2, mistakes: 0, directSuccesses: 2 });
    expect(
      progress.learning.tokens[learningTokenKey('Ё', 'letter')],
    ).toBeUndefined();
    expect(
      Object.values(progress.learning.tokens).every(
        (token) => token.kind === 'letter',
      ),
    ).toBe(true);
    expect(progress.learning.successfulWordPictureMatches).toEqual([]);
    expect(progress.alphabet.stats.М).toEqual({
      attempts: 5,
      correct: 3,
      lastSeen: '2026-01-02T00:00:00Z',
    });
  });

  it('keeps matches-only state and seeds legacy letter tokens', () => {
    const progress = normalizeProgress({
      alphabet: {
        stats: { М: { attempts: 4, correct: 2, lastSeen: '' } },
      },
      learning: {
        tokens: {},
        successfulWordPictureMatches: ['мак', ' мак ', ''],
      },
    });

    expect(progress.learning.successfulWordPictureMatches).toEqual(['МАК']);
    expect(
      progress.learning.tokens[learningTokenKey('М', 'letter')],
    ).toMatchObject({
      kind: 'letter',
      attempts: 4,
      successes: 2,
      directSuccesses: 2,
    });
    expect(
      Object.values(progress.learning.tokens).every(
        (token) => token.kind === 'letter',
      ),
    ).toBe(true);
  });

  it('keeps matches when malformed tokens normalize away', () => {
    const progress = normalizeProgress({
      learning: {
        tokens: {
          broken: null,
          'letter:': { token: '   ', kind: 'letter' },
          'letter:М': 'not-an-object',
        },
        successfulWordPictureMatches: ['мак'],
      },
    });

    expect(progress.learning.successfulWordPictureMatches).toEqual(['МАК']);
    expect(progress.learning.tokens).toEqual({});
  });

  it('does not remigrate legacy stats when learning aggregates already exist', () => {
    const progress = normalizeProgress({
      alphabet: {
        stats: { М: { attempts: 5, correct: 3, lastSeen: '' } },
      },
      learning: {
        tokens: {
          [learningTokenKey('МА', 'syllable')]: {
            token: 'МА',
            kind: 'syllable',
            attempts: 1,
            successes: 1,
            mistakes: 0,
            bestQuality: 0,
            lastSeen: '2026-02-01T00:00:00Z',
            bySource: {},
            readingSuccesses: 0,
          },
        },
        successfulWordPictureMatches: [],
      },
    });

    expect(progress.learning.tokens[learningTokenKey('МА', 'syllable')]).toBeDefined();
    expect(progress.learning.tokens[learningTokenKey('М', 'letter')]).toBeUndefined();
  });

  it('round-trips aggregates with future sources and keeps no raw event history', () => {
    const initial = normalizeProgress({
      learning: {
        tokens: {
          [learningTokenKey('МА', 'syllable')]: {
            token: 'МА',
            kind: 'syllable',
            attempts: 4,
            successes: 3,
            mistakes: 1,
            bestQuality: 0.75,
            lastSeen: '2026-02-01T00:00:00Z',
            bySource: {
              'future-game': {
                attempts: 4,
                successes: 3,
                mistakes: 1,
                bestQuality: 0.75,
                lastSeen: '2026-02-01T00:00:00Z',
              },
            },
            readingSuccesses: 0,
          },
        },
        successfulWordPictureMatches: ['МАК'],
      },
    });
    const reloaded = normalizeProgress(JSON.parse(JSON.stringify(initial)));

    expect(reloaded).toEqual(initial);
    const token = reloaded.learning.tokens[learningTokenKey('МА', 'syllable')];
    expect(token.bySource['future-game']).toMatchObject({
      attempts: 4,
      successes: 3,
      mistakes: 1,
    });
    expect('events' in reloaded.learning).toBe(false);
    expect(JSON.stringify(reloaded.learning)).not.toMatch(/occurredAt/);
  });

  it('keeps default learning state independent between progress instances', () => {
    const first = createDefaultProgress();
    const second = createDefaultProgress();
    first.learning.successfulWordPictureMatches.push('МАК');
    expect(second.learning.successfulWordPictureMatches).toEqual([]);
    expect(DEFAULT_PROGRESS.learning).toEqual(emptyLearning);
  });
});
