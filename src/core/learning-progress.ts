import type {
  LearningEvidence,
  LearningProgress,
  LearningSourceProgress,
  LearningTokenKind,
  LearningTokenProgress,
} from './types';

export const LEARNING_STATUS_POLICY = {
  confidentSuccesses: 5,
  confidentSources: 2,
  reinforcedSources: 2,
} as const;

export type LetterStatus = 'не знакомится' | 'знакомится' | 'узнаёт' | 'закрепляет' | 'уверенно знает';

export interface LetterContext {
  letter: string;
  token: string;
  kind: LearningTokenKind;
  successes: number;
  attempts: number;
  readingSuccesses: number;
}

export interface LearningOverview {
  tokens: LearningTokenProgress[];
  letters: Array<{ letter: string; status: LetterStatus }>;
  wordPictureMatches: string[];
}

function tokenKey(token: string): string {
  return token.trim().toLocaleUpperCase('ru-RU');
}

function dateValue(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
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
  return { token, kind, attempts: 0, successes: 0, mistakes: 0, bestQuality: 0, lastSeen: '', bySource: {}, readingSuccesses: 0 };
}

export function recordLearningEvidence(
  progress: LearningProgress,
  evidence: LearningEvidence,
): LearningProgress {
  const token = tokenKey(evidence.token);
  if (!token) return progress;
  const source = evidence.source.trim() || 'unknown';
  const occurredAt = dateValue(evidence.occurredAt);
  const quality = qualityValue(evidence.quality);
  const current = progress.tokens[token] ?? emptyToken(token, evidence.kind);
  const bySource = { ...current.bySource };
  const sourceProgress = bySource[source] ?? emptySource();
  const nextSource = {
    ...sourceProgress,
    attempts: sourceProgress.attempts + 1,
    successes: sourceProgress.successes + (evidence.outcome === 'success' ? 1 : 0),
    mistakes: sourceProgress.mistakes + (evidence.outcome === 'mistake' ? 1 : 0),
    bestQuality: Math.max(sourceProgress.bestQuality, quality),
    lastSeen: occurredAt || sourceProgress.lastSeen,
  };
  bySource[source] = nextSource;
  const next = {
    ...current,
    kind: evidence.kind,
    attempts: current.attempts + 1,
    successes: current.successes + (evidence.outcome === 'success' ? 1 : 0),
    mistakes: current.mistakes + (evidence.outcome === 'mistake' ? 1 : 0),
    bestQuality: Math.max(current.bestQuality, quality),
    lastSeen: occurredAt || current.lastSeen,
    bySource,
    readingSuccesses: current.readingSuccesses + (evidence.activity === 'word-picture-match' && evidence.outcome === 'success' ? 1 : 0),
  };
  const matches = evidence.activity === 'word-picture-match' && evidence.outcome === 'success' && evidence.kind === 'word'
    ? Array.from(new Set([...progress.successfulWordPictureMatches, token]))
    : progress.successfulWordPictureMatches;
  return { tokens: { ...progress.tokens, [token]: next }, successfulWordPictureMatches: matches };
}

export function deriveLetterContext(
  progress: LearningProgress,
  token: string,
  kind: LearningTokenKind,
): LetterContext[] {
  if (kind === 'letter') return [];
  const normalized = tokenKey(token);
  const aggregate = progress.tokens[normalized];
  if (!aggregate) return [];
  return Array.from(new Set(Array.from(normalized).filter((letter) => /[А-ЯЁ]/u.test(letter)))).map((letter) => ({
    letter,
    token: normalized,
    kind,
    successes: aggregate.successes,
    attempts: aggregate.attempts,
    readingSuccesses: aggregate.readingSuccesses,
  }));
}

export function getLetterStatus(progress: LearningProgress, letter: string): LetterStatus {
  const aggregate = progress.tokens[tokenKey(letter)];
  if (!aggregate || aggregate.attempts === 0) return 'не знакомится';
  const directSources = Object.values(aggregate.bySource).filter((source) => source.successes > 0).length;
  if (aggregate.successes >= LEARNING_STATUS_POLICY.confidentSuccesses && directSources >= LEARNING_STATUS_POLICY.confidentSources) return 'уверенно знает';
  if (directSources >= LEARNING_STATUS_POLICY.reinforcedSources) return 'закрепляет';
  if (aggregate.successes > 0) return 'узнаёт';
  return 'знакомится';
}

export function getLearningOverview(progress: LearningProgress): LearningOverview {
  const tokens = Object.values(progress.tokens);
  return {
    tokens,
    letters: tokens.filter((token) => token.kind === 'letter').map((token) => ({ letter: token.token, status: getLetterStatus(progress, token.token) })),
    wordPictureMatches: [...progress.successfulWordPictureMatches],
  };
}
