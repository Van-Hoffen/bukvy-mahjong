import { describe, expect, it } from 'vitest';
import {
  buildLetterCards,
  countLetterStatuses,
  filterLetterCards,
  learnedTokens,
  learningTotals,
  LETTER_STATUS_ORDER,
  orderedLetterSources,
  type LetterProgressCard,
} from './parent-progress';
import { recordLearningEvidence } from './learning-progress';
import type { LearningEvidence, LearningProgress } from './types';

const empty: LearningProgress = {
  tokens: {},
  successfulWordPictureMatches: [],
  rewardedLetters: [],
};

function evidence(overrides: Partial<LearningEvidence>): LearningEvidence {
  return {
    token: 'м',
    kind: 'letter',
    source: 'alphabet',
    activity: 'letter-recognition',
    outcome: 'success',
    occurredAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function card(letter: string, status: LetterProgressCard['status']): LetterProgressCard {
  return {
    letter,
    status,
    mastered: false,
    directSuccesses: 0,
    directAttempts: 0,
    successes: 0,
    attempts: 0,
    lastSeen: '',
    sources: {},
    contexts: [],
  };
}

describe('parent progress letter cards', () => {
  it('lists all 33 letters with не знакомится by default', () => {
    const cards = buildLetterCards(empty);
    expect(cards).toHaveLength(33);
    expect(cards[0]?.letter).toBe('А');
    expect(cards.at(-1)?.letter).toBe('Я');
    expect(cards.every((item) => item.status === 'не знакомится')).toBe(true);
    expect(countLetterStatuses(cards)).toEqual({
      'не знакомится': 33,
      'знакомится': 0,
      'узнаёт': 0,
      'закрепляет': 0,
      'уверенно знает': 0,
    });
  });

  it('derives per-letter statuses from direct and contextual evidence', () => {
    let progress = recordLearningEvidence(
      empty,
      evidence({ token: 'м', source: 'alphabet', occurredAt: '2026-01-05T00:00:00Z' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({
        token: 'но',
        kind: 'syllable',
        source: 'mahjong',
        activity: 'syllable-pair',
        occurredAt: '2026-01-03T00:00:00Z',
      }),
    );
    const cards = buildLetterCards(progress);
    const byLetter = new Map(cards.map((item) => [item.letter, item]));

    expect(byLetter.get('М')).toMatchObject({
      status: 'узнаёт',
      directSuccesses: 1,
      directAttempts: 1,
      successes: 1,
      lastSeen: '2026-01-05T00:00:00.000Z',
    });
    expect(byLetter.get('М')?.sources.alphabet).toMatchObject({
      attempts: 1,
      successes: 1,
    });
    expect(byLetter.get('Н')).toMatchObject({
      status: 'знакомится',
      directSuccesses: 0,
      successes: 1,
      lastSeen: '2026-01-03T00:00:00.000Z',
    });
    expect(byLetter.get('Н')?.contexts).toEqual([
      expect.objectContaining({ token: 'НО', kind: 'syllable', successes: 1 }),
    ]);
    expect(byLetter.get('О')).toMatchObject({ status: 'знакомится' });
  });

  it('promotes a letter with enough direct successes and sources to уверенно знает', () => {
    let progress = empty;
    for (let i = 0; i < 5; i += 1) {
      progress = recordLearningEvidence(
        progress,
        evidence({ token: 'а', source: 'alphabet' }),
      );
    }
    for (const source of ['mahjong', 's1']) {
      progress = recordLearningEvidence(
        progress,
        evidence({
          token: 'ма',
          kind: 'syllable',
          source,
          activity: 'syllable-pair',
        }),
      );
    }
    const cards = buildLetterCards(progress);
    expect(cards.find((item) => item.letter === 'А')?.status).toBe('уверенно знает');
  });

  it('includes future sources after the four known sources', () => {
    let progress = recordLearningEvidence(
      empty,
      evidence({ token: 'м', source: 'future' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'м', source: 'zeta' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'м', source: 'alpha' }),
    );
    const card = buildLetterCards(progress).find(
      (item) => item.letter === 'М',
    ) as LetterProgressCard;
    expect(orderedLetterSources(card)).toEqual([
      'alphabet',
      'mahjong',
      'order',
      'dots',
      'alpha',
      'future',
      'zeta',
    ]);
    expect(card.sources.future).toBeDefined();
  });

  it('counts statuses and filters cards', () => {
    const cards = [
      card('А', 'не знакомится'),
      card('Б', 'знакомится'),
      card('В', 'узнаёт'),
      card('Г', 'узнаёт'),
      card('Д', 'закрепляет'),
      card('Е', 'уверенно знает'),
    ];
    expect(countLetterStatuses(cards)).toEqual({
      'не знакомится': 1,
      'знакомится': 1,
      'узнаёт': 2,
      'закрепляет': 1,
      'уверенно знает': 1,
    });
    expect(filterLetterCards(cards, 'all')).toHaveLength(6);
    expect(filterLetterCards(cards, 'узнаёт').map((item) => item.letter)).toEqual([
      'В',
      'Г',
    ]);
    expect(filterLetterCards(cards, 'закрепляет')).toHaveLength(1);
    expect(LETTER_STATUS_ORDER).toHaveLength(5);
  });
});

describe('parent progress totals and learned tokens', () => {
  it('totals direct recognition, syllables, words, reading, order and dots', () => {
    let progress = recordLearningEvidence(empty, evidence({ token: 'м' }));
    progress = recordLearningEvidence(
      progress,
      evidence({
        token: 'ма',
        kind: 'syllable',
        source: 'mahjong',
        activity: 'syllable-pair',
      }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({
        token: 'мак',
        kind: 'word',
        source: 'mahjong',
        activity: 'word-pair',
      }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({
        token: 'мак',
        kind: 'word',
        source: 'mahjong',
        activity: 'word-picture-match',
      }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'м', source: 'order', activity: 'alphabet-sequence' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'м', source: 'dots', activity: 'letter-drawing' }),
    );

    expect(learningTotals(progress)).toEqual({
      directRecognition: 1,
      syllables: 1,
      words: 2,
      wordPicture: 1,
      order: 1,
      dots: 1,
      syllableTokens: 1,
      wordTokens: 1,
    });
  });

  it('lists only learned syllable and word tokens with successes and reading flag', () => {
    let progress = recordLearningEvidence(
      empty,
      evidence({ token: 'ма', kind: 'syllable', activity: 'syllable-pair' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'мак', kind: 'word', activity: 'word-pair' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'мак', kind: 'word', activity: 'word-picture-match' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'луна', kind: 'word', activity: 'word-pair' }),
    );
    // Ошибочный слог без успехов в список не попадает.
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'бо', kind: 'syllable', outcome: 'mistake' }),
    );
    // Буква в списке слогов и слов не участвует.
    progress = recordLearningEvidence(progress, evidence({ token: 'м' }));

    const tokens = learnedTokens(progress);
    expect(tokens.map((item) => `${item.kind}:${item.token}`)).toEqual([
      'syllable:МА',
      'word:ЛУНА',
      'word:МАК',
    ]);
    expect(tokens[0]).toMatchObject({ successes: 1, attempts: 1, wordPicture: false });
    expect(tokens[1]).toMatchObject({ successes: 1, wordPicture: false });
    expect(tokens[2]).toMatchObject({
      successes: 2,
      readingSuccesses: 2,
      wordPicture: true,
    });
  });

  it('ignores malformed learning progress at the read boundary', () => {
    const malformed = {
      tokens: {
        м: { attempts: 2, successes: 1, kind: 'letter', bySource: undefined },
        ма: { attempts: 1, successes: 1, kind: 'syllable', bySource: undefined },
      },
      successfulWordPictureMatches: null,
    } as unknown as LearningProgress;
    const cards = buildLetterCards(malformed);
    expect(cards).toHaveLength(33);
    expect(cards.find((item) => item.letter === 'М')?.successes).toBeGreaterThan(0);
    expect(learningTotals(malformed).syllables).toBe(1);
    expect(learnedTokens(malformed)).toEqual([
      expect.objectContaining({ token: 'МА', kind: 'syllable' }),
    ]);
  });
});

describe('picture-match is not reading', () => {
  it('does not count picture-picture as words or learned reading tokens', () => {
    let progress = recordLearningEvidence(
      empty,
      evidence({
        token: 'мак',
        kind: 'word',
        source: 'mahjong',
        activity: 'picture-match',
      }),
    );
    expect(learningTotals(progress).words).toBe(0);
    expect(learnedTokens(progress)).toEqual([]);
    const card = buildLetterCards(progress).find((item) => item.letter === 'М');
    expect(card?.contexts).toEqual([]);
  });
});

describe('parent direct attempts', () => {
  it('counts only alphabet attempts as direct, not order or dots', () => {
    let progress = recordLearningEvidence(
      empty,
      evidence({ token: 'м', source: 'order', activity: 'alphabet-sequence' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'м', source: 'dots', activity: 'letter-drawing' }),
    );
    progress = recordLearningEvidence(
      progress,
      evidence({ token: 'м', source: 'alphabet' }),
    );
    const card = buildLetterCards(progress).find((item) => item.letter === 'М');
    expect(card).toMatchObject({ directSuccesses: 1, directAttempts: 1 });
  });
});
