import type {
  LearningEvidence,
  LearningMastery,
  LearningProgress,
  LearningSourceProgress,
  LearningTokenKind,
  LearningTokenProgress,
  Progress,
} from './types';

/**
 * Порог выученной буквы: 3 прямых узнавания и хотя бы одна сложная игра.
 * Награда начисляется один раз за букву.
 */
export const MASTERY_POLICY = {
  directSuccesses: 3,
  hardSuccesses: 1,
  reward: 5,
  maxRewardedLetters: 33,
} as const;

export const LEARNING_STATUS_POLICY = {
  confidentSuccesses: 5,
  confidentSources: 2,
  reinforcedSources: 2,
} as const;

/**
 * Активности, которые подтверждают чтение слова. `picture-match` (картинка +
 * картинка) сюда не входит: образ без слова чтением не считается.
 */
export const READING_ACTIVITIES = ['word-pair', 'word-picture-match'] as const;

export function isReadingActivity(activity: string): boolean {
  return (READING_ACTIVITIES as readonly string[]).includes(activity);
}

/**
 * Активности прямого узнавания буквы. «Порядок», «Точки» и маджонг дают
 * контекстные подтверждения, а не прямое узнавание.
 */
export const DIRECT_LETTER_ACTIVITIES = [
  'letter-recognition',
  'picture-letter-recognition',
] as const;

export function isDirectLetterActivity(activity: string): boolean {
  return (DIRECT_LETTER_ACTIVITIES as readonly string[]).includes(activity);
}

/**
 * Сложные источники: чтение слова (слово+слово, слово+картинка). «Порядок»
 * уровней 3–4 помечает mastery явно, потому что activity у него общая.
 */
export function isHardTokenActivity(activity: string): boolean {
  return isReadingActivity(activity);
}

/** Вклад события в освоение: явный mastery важнее вывода из activity. */
export function evidenceMastery(evidence: LearningEvidence): LearningMastery {
  if (
    evidence.mastery === 'none' ||
    evidence.mastery === 'direct' ||
    evidence.mastery === 'hard'
  ) {
    return evidence.mastery;
  }
  if (evidence.kind === 'letter' && isDirectLetterActivity(evidence.activity)) {
    return 'direct';
  }
  if (evidence.kind === 'letter' && evidence.activity === 'alphabet-sequence') {
    return 'none';
  }
  if (evidence.kind !== 'letter' && isHardTokenActivity(evidence.activity)) {
    return 'hard';
  }
  return 'none';
}

export const LEARNING_LIMITS = {
  maxTokens: 512,
  maxSourcesPerToken: 32,
  maxWordPictureMatches: 512,
  maxRewardedLetters: MASTERY_POLICY.maxRewardedLetters,
} as const;

export type LetterStatus = 'не знакомится' | 'знакомится' | 'узнаёт' | 'закрепляет' | 'уверенно знает';

export interface LetterContext {
  letter: string;
  token: string;
  kind: LearningTokenKind;
  successes: number;
  attempts: number;
  readingSuccesses: number;
  hardSuccesses: number;
}

export interface LearningOverview {
  tokens: LearningTokenProgress[];
  letters: Array<{ letter: string; status: LetterStatus }>;
  wordPictureMatches: string[];
}

function normalizedToken(token: string): string {
  return token.trim().toLocaleUpperCase('ru-RU');
}

export function learningTokenKey(token: string, kind: LearningTokenKind): string {
  return `${kind}:${normalizedToken(token)}`;
}

function dateValue(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function laterDate(previous: string, next: string): string {
  if (!next) return previous;
  if (!previous) return next;
  return new Date(next).getTime() >= new Date(previous).getTime() ? next : previous;
}

function qualityValue(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 0;
}

function emptySource(): LearningSourceProgress {
  return { attempts: 0, successes: 0, mistakes: 0, bestQuality: 0, lastSeen: '' };
}

function emptyToken(token: string, kind: LearningTokenKind): LearningTokenProgress {
  return { token, kind, attempts: 0, successes: 0, mistakes: 0, bestQuality: 0, lastSeen: '', bySource: {}, readingSuccesses: 0, directSuccesses: 0, hardSuccesses: 0 };
}

function nonNegative(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function validKind(value: unknown): LearningTokenKind {
  return value === 'syllable' || value === 'word' ? value : 'letter';
}

/** Makes persisted/legacy state safe before it is read or extended. */
export function normalizeLearningProgress(input: unknown): LearningProgress {
  const raw = input && typeof input === 'object' ? input as Partial<LearningProgress> : {};
  const tokens: Record<string, LearningTokenProgress> = {};
  const rawTokens = raw.tokens && typeof raw.tokens === 'object' ? raw.tokens : {};
  for (const [rawKey, rawValue] of Object.entries(rawTokens).slice(0, LEARNING_LIMITS.maxTokens)) {
    if (!rawValue || typeof rawValue !== 'object') continue;
    const value = rawValue as Partial<LearningTokenProgress>;
    const kind = validKind(value.kind);
    const legacyToken = rawKey.includes(':') ? rawKey.slice(rawKey.indexOf(':') + 1) : rawKey;
    const token = normalizedToken(typeof value.token === 'string' ? value.token : legacyToken);
    if (!token) continue;
    const bySource: Record<string, LearningSourceProgress> = {};
    const rawSources = value.bySource && typeof value.bySource === 'object' ? value.bySource : {};
    for (const [sourceKey, rawSource] of Object.entries(rawSources).slice(0, LEARNING_LIMITS.maxSourcesPerToken)) {
      if (!rawSource || typeof rawSource !== 'object') continue;
      const source = sourceKey.trim() || 'unknown';
      const sourceValue = rawSource as Partial<LearningSourceProgress>;
      bySource[source] = {
        attempts: nonNegative(sourceValue.attempts), successes: nonNegative(sourceValue.successes),
        mistakes: nonNegative(sourceValue.mistakes), bestQuality: qualityValue(sourceValue.bestQuality),
        lastSeen: dateValue(typeof sourceValue.lastSeen === 'string' ? sourceValue.lastSeen : ''),
      };
    }
    const normalized: LearningTokenProgress = {
      token, kind, attempts: nonNegative(value.attempts), successes: nonNegative(value.successes),
      mistakes: nonNegative(value.mistakes), bestQuality: qualityValue(value.bestQuality),
      lastSeen: dateValue(typeof value.lastSeen === 'string' ? value.lastSeen : ''), bySource,
      readingSuccesses: nonNegative(value.readingSuccesses),
      directSuccesses: nonNegative(value.directSuccesses),
      hardSuccesses: nonNegative(value.hardSuccesses),
    };
    tokens[learningTokenKey(token, kind)] = normalized;
  }
  const matches = Array.isArray(raw.successfulWordPictureMatches)
    ? Array.from(new Set(raw.successfulWordPictureMatches.filter((value): value is string => typeof value === 'string').map(normalizedToken).filter(Boolean))).slice(0, LEARNING_LIMITS.maxWordPictureMatches)
    : [];
  const rewardedLetters = Array.isArray(raw.rewardedLetters)
    ? Array.from(new Set(raw.rewardedLetters.filter((value): value is string => typeof value === 'string').map(normalizedToken).filter((value) => /^[А-ЯЁ]$/u.test(value)))).slice(0, LEARNING_LIMITS.maxRewardedLetters)
    : [];
  return { tokens, successfulWordPictureMatches: matches, rewardedLetters };
}

export function recordLearningEvidence(
  progress: LearningProgress,
  evidence: LearningEvidence,
): LearningProgress {
  const safeProgress = normalizeLearningProgress(progress);
  const token = normalizedToken(evidence.token);
  if (!token) return progress;
  const source = evidence.source.trim() || 'unknown';
  const occurredAt = dateValue(evidence.occurredAt);
  const quality = qualityValue(evidence.quality);
  const mastery = evidenceMastery(evidence);
  const key = learningTokenKey(token, evidence.kind);
  const current = safeProgress.tokens[key] ?? emptyToken(token, evidence.kind);
  const bySource = { ...current.bySource };
  if (!bySource[source] && Object.keys(bySource).length >= LEARNING_LIMITS.maxSourcesPerToken) return safeProgress;
  const sourceProgress = bySource[source] ?? emptySource();
  const nextSource = {
    ...sourceProgress,
    attempts: sourceProgress.attempts + 1,
    successes: sourceProgress.successes + (evidence.outcome === 'success' ? 1 : 0),
    mistakes: sourceProgress.mistakes + (evidence.outcome === 'mistake' ? 1 : 0),
    bestQuality: Math.max(sourceProgress.bestQuality, quality),
    lastSeen: laterDate(sourceProgress.lastSeen, occurredAt),
  };
  bySource[source] = nextSource;
  const next = {
    ...current,
    attempts: current.attempts + 1,
    successes: current.successes + (evidence.outcome === 'success' ? 1 : 0),
    mistakes: current.mistakes + (evidence.outcome === 'mistake' ? 1 : 0),
    bestQuality: Math.max(current.bestQuality, quality),
    lastSeen: laterDate(current.lastSeen, occurredAt),
    bySource,
    readingSuccesses: current.readingSuccesses + (
      evidence.kind === 'word' && isReadingActivity(evidence.activity) && evidence.outcome === 'success' ? 1 : 0
    ),
    directSuccesses: current.directSuccesses + (
      evidence.outcome === 'success' && mastery === 'direct' ? 1 : 0
    ),
    hardSuccesses: current.hardSuccesses + (
      evidence.outcome === 'success' && mastery === 'hard' ? 1 : 0
    ),
  };
  const matches = evidence.activity === 'word-picture-match' && evidence.outcome === 'success' && evidence.kind === 'word'
    ? Array.from(new Set([...safeProgress.successfulWordPictureMatches, token])).slice(0, LEARNING_LIMITS.maxWordPictureMatches)
    : safeProgress.successfulWordPictureMatches;
  const tokenEntries = Object.entries(safeProgress.tokens);
  if (!safeProgress.tokens[key] && tokenEntries.length >= LEARNING_LIMITS.maxTokens) return safeProgress;
  return {
    tokens: { ...safeProgress.tokens, [key]: next },
    successfulWordPictureMatches: matches,
    rewardedLetters: safeProgress.rewardedLetters,
  };
}

export function deriveLetterContext(
  progress: LearningProgress,
  token: string,
  kind: LearningTokenKind,
): LetterContext[] {
  if (kind === 'letter') return [];
  const safeProgress = normalizeLearningProgress(progress);
  const normalized = normalizedToken(token);
  const aggregate = safeProgress.tokens[learningTokenKey(normalized, kind)];
  if (!aggregate) return [];
  return Array.from(new Set(Array.from(normalized).filter((letter) => /[А-ЯЁ]/u.test(letter)))).map((letter) => ({
    letter,
    token: normalized,
    kind,
    successes: aggregate.successes,
    attempts: aggregate.attempts,
    readingSuccesses: aggregate.readingSuccesses,
    hardSuccesses: aggregate.hardSuccesses,
  }));
}

/**
 * Сложные успехи буквы: собственные (Порядок 3–4) плюс успехи слогов и слов,
 * в которых буква встречается. Слог/слово считается один раз.
 */
export function deriveLetterHardSuccesses(
  progress: LearningProgress,
  letter: string,
): number {
  const safeProgress = normalizeLearningProgress(progress);
  const normalized = normalizedToken(letter);
  if (!/^[А-ЯЁ]$/u.test(normalized)) return 0;
  let total =
    safeProgress.tokens[learningTokenKey(normalized, 'letter')]?.hardSuccesses ??
    0;
  for (const token of Object.values(safeProgress.tokens)) {
    if (token.kind === 'letter') continue;
    if (!Array.from(token.token).includes(normalized)) continue;
    total += token.hardSuccesses;
  }
  return total;
}

/** Выучена ли буква: 3 прямых узнавания и хотя бы один сложный успех. */
export function isLetterMastered(
  progress: LearningProgress,
  letter: string,
): boolean {
  const safeProgress = normalizeLearningProgress(progress);
  const normalized = normalizedToken(letter);
  if (!/^[А-ЯЁ]$/u.test(normalized)) return false;
  const direct = safeProgress.tokens[learningTokenKey(normalized, 'letter')]
    ?.directSuccesses ?? 0;
  return (
    direct >= MASTERY_POLICY.directSuccesses &&
    deriveLetterHardSuccesses(safeProgress, normalized) >=
      MASTERY_POLICY.hardSuccesses
  );
}

function lettersOfToken(token: string, kind: LearningTokenKind): string[] {
  if (kind === 'letter') {
    const normalized = normalizedToken(token);
    return /^[А-ЯЁ]$/u.test(normalized) ? [normalized] : [];
  }
  return Array.from(
    new Set(
      Array.from(normalizedToken(token)).filter((letter) =>
        /[А-ЯЁ]/u.test(letter),
      ),
    ),
  );
}

export interface MasteryAwardResult {
  progress: Progress;
  /** Буквы, за которые начислены звёзды именно этим вызовом. */
  awarded: string[];
}

/**
 * Начисляет +5 звёзд в общий кошелёк за каждую новую выученную букву.
 * Повторный вызов для той же буквы ничего не добавляет.
 */
export function awardMasteredLetters(
  progress: Progress,
  token: string,
  kind: LearningTokenKind,
): MasteryAwardResult {
  const learning = normalizeLearningProgress(progress.learning);
  const rewarded = new Set(learning.rewardedLetters);
  const awarded: string[] = [];
  for (const letter of lettersOfToken(token, kind)) {
    if (rewarded.has(letter)) continue;
    if (!isLetterMastered(learning, letter)) continue;
    rewarded.add(letter);
    awarded.push(letter);
  }
  if (awarded.length === 0) return { progress, awarded: [] };
  return {
    progress: {
      ...progress,
      alphabet: {
        ...progress.alphabet,
        points:
          progress.alphabet.points + awarded.length * MASTERY_POLICY.reward,
      },
      learning: {
        ...learning,
        rewardedLetters: [...rewarded].slice(
          0,
          LEARNING_LIMITS.maxRewardedLetters,
        ),
      },
    },
    awarded,
  };
}

export function getLetterStatus(progress: LearningProgress, letter: string): LetterStatus {
  const safeProgress = normalizeLearningProgress(progress);
  const normalized = normalizedToken(letter);
  if (!/^[А-ЯЁ]$/u.test(normalized)) return 'не знакомится';
  const direct = safeProgress.tokens[learningTokenKey(normalized, 'letter')];
  const contexts = Object.values(safeProgress.tokens).filter(
    (token) =>
      token.kind !== 'letter' &&
      Array.from(token.token).includes(normalized) &&
      (token.kind !== 'word' || token.readingSuccesses > 0),
  );
  const attempts = (direct?.attempts ?? 0) + contexts.reduce((sum, token) => sum + token.attempts, 0);
  const directSuccesses = direct?.directSuccesses ?? 0;
  const sources = new Set([
    ...Object.entries(direct?.bySource ?? {}).filter(([, source]) => source.successes > 0).map(([source]) => source),
    ...contexts.flatMap((token) => Object.entries(token.bySource).filter(([, source]) => source.successes > 0).map(([source]) => source)),
  ]);
  if (attempts === 0) return 'не знакомится';
  if (directSuccesses === 0) return 'знакомится';
  if (directSuccesses >= LEARNING_STATUS_POLICY.confidentSuccesses && sources.size >= LEARNING_STATUS_POLICY.confidentSources) return 'уверенно знает';
  if (sources.size >= LEARNING_STATUS_POLICY.reinforcedSources) return 'закрепляет';
  return 'узнаёт';
}

export function getLearningOverview(progress: LearningProgress): LearningOverview {
  const safeProgress = normalizeLearningProgress(progress);
  const tokens = Object.values(safeProgress.tokens);
  return {
    tokens,
    letters: tokens.filter((token) => token.kind === 'letter').map((token) => ({ letter: token.token, status: getLetterStatus(progress, token.token) })),
    wordPictureMatches: [...safeProgress.successfulWordPictureMatches],
  };
}
