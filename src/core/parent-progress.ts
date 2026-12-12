import { ALPHABET_DATA } from './alphabet';
import {
  deriveLetterContext,
  getLearningOverview,
  getLetterStatus,
  isLetterMastered,
  learningTokenKey,
  type LetterContext,
  type LetterStatus,
} from './learning-progress';
import type {
  LearningProgress,
  LearningSourceProgress,
  LearningTokenKind,
} from './types';

/** Порядок статусов для сводки и фильтров «Родителям». */
export const LETTER_STATUS_ORDER: readonly LetterStatus[] = [
  'не знакомится',
  'знакомится',
  'узнаёт',
  'закрепляет',
  'уверенно знает',
];

/** Источники, которые показываются в карточке буквы. */
export const LETTER_SOURCES = ['alphabet', 'mahjong', 'order', 'dots'] as const;

export type LetterSource = (typeof LETTER_SOURCES)[number];
export type LetterFilter = LetterStatus | 'all';
export type LearnedTokenKind = Exclude<LearningTokenKind, 'letter'>;

export interface LetterProgressCard {
  letter: string;
  status: LetterStatus;
  /** Буква достигла порога и уже принесла +5 звёзд. */
  mastered: boolean;
  /** Успехи прямого узнавания (азбука, режимы 2 и 3). */
  directSuccesses: number;
  directAttempts: number;
  /** Все успехи: прямое узнавание + контекст слогов и слов. */
  successes: number;
  attempts: number;
  lastSeen: string;
  sources: Record<string, LearningSourceProgress>;
  contexts: LetterContext[];
}

export interface LearningTotals {
  directRecognition: number;
  syllables: number;
  words: number;
  wordPicture: number;
  order: number;
  dots: number;
  syllableTokens: number;
  wordTokens: number;
}

export interface LearnedTokenCard {
  token: string;
  kind: LearnedTokenKind;
  successes: number;
  attempts: number;
  readingSuccesses: number;
  wordPicture: boolean;
  lastSeen: string;
}

export type LetterStatusCounts = Record<LetterStatus, number>;

function emptyStatusCounts(): LetterStatusCounts {
  return {
    'не знакомится': 0,
    'знакомится': 0,
    'узнаёт': 0,
    'закрепляет': 0,
    'уверенно знает': 0,
  };
}

function later(previous: string, next: string): string {
  if (!next) return previous;
  if (!previous) return next;
  return next > previous ? next : previous;
}

/**
 * Строит карточки всех 33 букв: статус, прямое узнавание, источники,
 * контекст слогов/слов и последнюю активность. Читает только локальный
 * `LearningProgress`, ничего не пишет.
 */
export function buildLetterCards(progress: LearningProgress): LetterProgressCard[] {
  const overview = getLearningOverview(progress);
  const byKey = new Map(
    overview.tokens.map((token) => [
      learningTokenKey(token.token, token.kind),
      token,
    ]),
  );
  const contexts = new Map<string, LetterContext[]>();
  for (const token of overview.tokens) {
    if (token.kind === 'letter') continue;
    for (const context of deriveLetterContext(progress, token.token, token.kind)) {
      if (context.kind === 'word' && context.readingSuccesses === 0) continue;
      const list = contexts.get(context.letter) ?? [];
      list.push(context);
      contexts.set(context.letter, list);
    }
  }

  return ALPHABET_DATA.map(({ letter }) => {
    const direct = byKey.get(learningTokenKey(letter, 'letter'));
    const letterContexts = (contexts.get(letter) ?? []).sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'syllable' ? -1 : 1;
      return a.token.localeCompare(b.token, 'ru-RU');
    });
    let lastSeen = direct?.lastSeen ?? '';
    let successes = direct?.successes ?? 0;
    let attempts = direct?.attempts ?? 0;
    for (const context of letterContexts) {
      const token = byKey.get(learningTokenKey(context.token, context.kind));
      lastSeen = later(lastSeen, token?.lastSeen ?? '');
      successes +=
        context.kind === 'word' ? context.readingSuccesses : context.successes;
      attempts += context.attempts;
    }
    return {
      letter,
      status: getLetterStatus(progress, letter),
      mastered: isLetterMastered(progress, letter),
      directSuccesses: direct?.directSuccesses ?? 0,
      directAttempts: direct?.bySource.alphabet?.attempts ?? 0,
      successes,
      attempts,
      lastSeen,
      sources: direct?.bySource ?? {},
      contexts: letterContexts,
    };
  });
}

/** Четыре известных источника, затем любые будущие ключи по алфавиту. */
export function orderedLetterSources(card: LetterProgressCard): string[] {
  const extra = Object.keys(card.sources)
    .filter((source) => !(LETTER_SOURCES as readonly string[]).includes(source))
    .sort((a, b) => a.localeCompare(b, 'ru-RU'));
  return [...LETTER_SOURCES, ...extra];
}

/** Считает буквы по статусам; все пять ключей всегда присутствуют. */
export function countLetterStatuses(
  cards: readonly LetterProgressCard[],
): LetterStatusCounts {
  const counts = emptyStatusCounts();
  for (const card of cards) counts[card.status] += 1;
  return counts;
}

/** Фильтр карточек по статусу; `all` возвращает все буквы. */
export function filterLetterCards(
  cards: readonly LetterProgressCard[],
  filter: LetterFilter,
): LetterProgressCard[] {
  if (filter === 'all') return [...cards];
  return cards.filter((card) => card.status === filter);
}

/** Сводные счётчики для верхнего блока «Родителям». */
export function learningTotals(progress: LearningProgress): LearningTotals {
  const overview = getLearningOverview(progress);
  const sumSuccesses = (kind: LearningTokenKind): number =>
    overview.tokens
      .filter((token) => token.kind === kind)
      .reduce((sum, token) => sum + token.successes, 0);
  const sumSource = (source: LetterSource): number =>
    overview.tokens.reduce(
      (sum, token) => sum + (token.bySource[source]?.successes ?? 0),
      0,
    );
  return {
    directRecognition: overview.tokens
      .filter((token) => token.kind === 'letter')
      .reduce((sum, token) => sum + token.directSuccesses, 0),
    syllables: sumSuccesses('syllable'),
    words: overview.tokens
      .filter((token) => token.kind === 'word')
      .reduce((sum, token) => sum + token.readingSuccesses, 0),
    wordPicture: overview.wordPictureMatches.length,
    order: sumSource('order'),
    dots: sumSource('dots'),
    syllableTokens: overview.tokens.filter(
      (token) => token.kind === 'syllable' && token.successes > 0,
    ).length,
    wordTokens: overview.tokens.filter(
      (token) => token.kind === 'word' && token.readingSuccesses > 0,
    ).length,
  };
}

/**
 * Освоенные слоги и слова: только токены с хотя бы одним успехом.
 * `wordPicture` отмечает слова, прочитанные в паре с картинкой.
 */
export function learnedTokens(progress: LearningProgress): LearnedTokenCard[] {
  const overview = getLearningOverview(progress);
  const matches = new Set(overview.wordPictureMatches);
  const learned: LearnedTokenCard[] = [];
  for (const token of overview.tokens) {
    if (token.kind === 'letter') continue;
    if (token.kind === 'word' && token.readingSuccesses === 0) continue;
    if (token.successes <= 0) continue;
    learned.push({
      token: token.token,
      kind: token.kind,
      successes:
        token.kind === 'word' ? token.readingSuccesses : token.successes,
      attempts: token.attempts,
      readingSuccesses: token.readingSuccesses,
      wordPicture: token.kind === 'word' && matches.has(token.token),
      lastSeen: token.lastSeen,
    });
  }
  return learned.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'syllable' ? -1 : 1;
    return a.token.localeCompare(b.token, 'ru-RU');
  });
}
