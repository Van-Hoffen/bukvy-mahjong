import { Sfx } from './core/audio';
import {
  ALPHABET_BY_LETTER,
  ALPHABET_DATA,
  alphabetHint,
  pickAlphabetWord,
  type AlphabetWord,
} from './core/alphabet';
import { Game } from './core/game';
import { RedBallGame, type RedBallHud } from './games/redball/game';
import { RED_BALL_COINS, type RedBallLevel } from './games/redball/level';
import {
  RED_BALL_LEVELS,
  RED_BALL_LEVEL_COUNT,
} from './games/redball/levels';
import { addEconStars, COIN_STARS, starsToNextCoin } from './core/coins';
import { letterAccent, letterKind } from './core/letters';
import {
  DIFFICULTIES,
  DIFFICULTY_LIST,
  createEndlessRun,
  endlessFieldScore,
  endlessFieldStars,
  generateEndlessLevel,
  type Difficulty,
  type EndlessRun,
} from './core/endless';
import { LEVEL_GROUPS, levelsFor, type Mode } from './core/levels';
import {
  defaultHomeOpen,
  resolveMahjongTarget,
  resolveOrderTarget,
  resolveRedBallTarget,
  toggleHomeRow,
  type HomeOpenState,
  type HomeRowId,
} from './core/home';
import {
  activeProfile,
  addProfile,
  spendCoins,
  deleteProfile,
  loadProfiles,
  MAX_PROFILES,
  PROFILE_AVATARS,
  renameProfile,
  saveProfiles,
  setActiveProfile,
  type ChildProfile,
  type ProfilesState,
} from './core/profiles';
import { LAYOUTS, floorsOf } from './core/layouts';
import {
  orderNextIndex,
  orderPlacedCount,
  swapOrderAt,
} from './core/alphabet-order';
import {
  DOTS_COLS,
  DOTS_DEMOS,
  DOTS_GATE_ANSWER,
  DOTS_ROWS,
  dotsStarsForMistakes,
  dotsDrawingQuality,
  edgeKey,
  loadDotsTemplates,
  mergeDotsTemplates,
  parseDotsTemplates,
  countCleanDotsLetters,
  recordDotsWin,
  resolveDotsTap,
  saveDotsTemplates,
  serializeDotsTemplates,
  splitDotsEdges,
  validateDotsLetter,
  type DotsImport,
  type DotsLetter,
  type DotsTemplates,
} from './core/dots';
import {
  ORDER_LEVELS,
  ORDER_LEVEL_COUNT,
  createOrderBoard,
  isOrderResumeValid,
  orderStarsForMistakes,
  type OrderLevelConfig,
} from './core/order';
import {
  learningTokenKey,
  recordLearningEvidence,
} from './core/learning-progress';
import {
  buildLetterCards,
  countLetterStatuses,
  filterLetterCards,
  learnedTokens,
  learningTotals,
  LETTER_STATUS_ORDER,
  orderedLetterSources,
  type LetterFilter,
  type LetterProgressCard,
} from './core/parent-progress';
import {
  addHints,
  firstUnfinishedIndex,
  hintReward,
  isLevelUnlocked,
  MAX_HINTS,
  recordOrderWin,
  recordRedBallWin,
  saveOrderResume,
  recordWin,
  redBallUnlocked,
  resetProgress,
  totalRedBallStars,
  totalStars,
} from './core/storage';
import type { AlphabetLetterStats, LearningEvidence, LevelDef, Progress, Tile } from './core/types';
import { Voice } from './core/voice';
import { pickWordHint, type WordHint } from './core/words';
import { BoardView } from './ui/board';
import { icon, type IconName } from './ui/icons';
import { makeWordGameTask, shuffleBag, wordGameEntries, type ShuffleBag, type WordGameTask } from './core/word-game';

type Screen =
  | 'home'
  | 'levels'
  | 'game'
  | 'settings'
  | 'parent-child'
  | 'rules'
  | 'run'
  | 'alphabet'
  | 'mahjong'
  | 'dots'
  | 'dots-game'
  | 'dots-editor'
  | 'order'
  | 'order-game'
  | 'profiles'
  | 'redball'
  | 'redball-levels'
  | 'words';
type SoundName =
  | 'select'
  | 'click'
  | 'match'
  | 'blocked'
  | 'shuffle'
  | 'knock'
  | 'shatter'
  | 'win';
type SpeechKind = 'letter' | 'syllable' | 'word';
type AlphabetMode = 1 | 2 | 3 | 4;

/** Режим «Найди картинку» временно скрыт: слишком простой заработок очков. */
const ALPHABET_FIND_PICTURE_ENABLED = false;

type AlphabetLearningActivity =
  | 'letter-recognition'
  | 'picture-letter-recognition';

/**
 * Режим 1 — просмотр, режим 4 — подбор картинки: прямое узнавание буквы не
 * подтверждают. Только режимы 2 и 3 дают evidence прямого узнавания.
 */
export function alphabetLearningActivity(
  mode: AlphabetMode,
): AlphabetLearningActivity | null {
  if (mode === 2) return 'letter-recognition';
  if (mode === 3) return 'picture-letter-recognition';
  return null;
}

/**
 * Записывает ответ азбуки в центральный агрегатор. Очки, бонусы и звёзды
 * остаются в `alphabet` и меняются вызывающим кодом как раньше.
 */
export function recordAlphabetLetterAnswer(
  progress: Progress,
  mode: AlphabetMode,
  letter: string,
  outcome: 'success' | 'mistake',
  occurredAt = new Date().toISOString(),
): Progress {
  const activity = alphabetLearningActivity(mode);
  if (!activity) return progress;
  return {
    ...progress,
    learning: recordLearningEvidence(progress.learning, {
      token: letter,
      kind: 'letter',
      source: 'alphabet',
      activity,
      outcome,
      mastery: 'direct',
      occurredAt,
    }),
  };
}

/**
 * Старая таблица `alphabet.stats` выводится только из источника `alphabet`,
 * чтобы будущие игры не искажали статистику упражнений азбуки.
 */
export function alphabetLetterStats(
  progress: Progress,
  letter: string,
): AlphabetLetterStats | null {
  const token = progress.learning?.tokens[learningTokenKey(letter, 'letter')];
  const source = token?.bySource.alphabet;
  if (!source) return null;
  return {
    attempts: source.attempts,
    correct: source.successes,
    lastSeen: source.lastSeen ? source.lastSeen.slice(0, 10) : '',
  };
}

/**
 * Записывает успешное размещение букв в «Порядке». Уровни 3–4 (индекс 2–3)
 * дают сложный успех; уровни 1–2 — только контекст. Очки и звёзды игры
 * здесь не меняются.
 */
export function recordAlphabetOrderPlacement(
  progress: Progress,
  letters: readonly string[],
  occurredAt = new Date().toISOString(),
  levelIndex = 0,
): Progress {
  let learning = progress.learning;
  const mastery = levelIndex >= 2 ? 'hard' : 'none';
  for (const letter of letters) {
    const token = letter.trim();
    if (!token) continue;
    learning = recordLearningEvidence(learning, {
      token,
      kind: 'letter',
      source: 'order',
      activity: 'alphabet-sequence',
      outcome: 'success',
      mastery,
      occurredAt,
    });
  }
  return learning === progress.learning ? progress : { ...progress, learning };
}

/**
 * Записывает завершённое начертание в «Точках». Качество — звёзды / 3.
 * Кошелёк звёзд и рекорды букв меняет только `recordDotsWin`.
 */
export function recordDotsLetterDrawing(
  progress: Progress,
  letter: string,
  stars: number,
  occurredAt = new Date().toISOString(),
): Progress {
  return {
    ...progress,
    learning: recordLearningEvidence(progress.learning, {
      token: letter,
      kind: 'letter',
      source: 'dots',
      activity: 'letter-drawing',
      outcome: stars >= 3 ? 'success' : 'attempt',
      mastery: 'none',
      quality: dotsDrawingQuality(stars),
      occurredAt,
    }),
  };
}

/**
 * Классифицирует фактическую пару маджонга по лицам кубиков, а не по режиму
 * уровня: в `mixed` соседствуют слово+картинка и картинка+картинка.
 * Картинка+картинка не даёт учебного события; всё остальное — успех чтения
 * или игровое подтверждение буквы/слога.
 */
export function mahjongPairEvidence(
  token: string,
  faceA: Tile['face'],
  faceB: Tile['face'],
): Pick<
  LearningEvidence,
  'token' | 'kind' | 'activity' | 'outcome' | 'mastery'
> | null {
  const normalized = token.trim().toLocaleUpperCase('ru-RU');
  if (!normalized) return null;
  if (faceA === 'picture' && faceB === 'picture') {
    return {
      token: normalized,
      kind: 'word',
      activity: 'picture-match',
      outcome: 'success',
      mastery: 'none',
    };
  }
  if (faceA === 'picture' || faceB === 'picture') {
    return {
      token: normalized,
      kind: 'word',
      activity: 'word-picture-match',
      outcome: 'success',
      mastery: 'hard',
    };
  }
  if (normalized.length === 1) {
    return {
      token: normalized,
      kind: 'letter',
      activity: 'letter-pair',
      outcome: 'success',
      mastery: 'none',
    };
  }
  if (normalized.length === 2) {
    return {
      token: normalized,
      kind: 'syllable',
      activity: 'syllable-pair',
      outcome: 'success',
      mastery: 'none',
    };
  }
  return {
    token: normalized,
    kind: 'word',
    activity: 'word-pair',
    outcome: 'success',
    mastery: 'hard',
  };
}

const ALPHABET_ORDINALS = new Map(
  ALPHABET_DATA.map((item, index) => [item.letter, index + 1]),
);

/** CSS-тон для статуса буквы в родительском экране. */
const PARENT_STATUS_TONE: Record<LetterProgressCard['status'], string> = {
  'не знакомится': 'new',
  'знакомится': 'intro',
  'узнаёт': 'recognizes',
  'закрепляет': 'reinforces',
  'уверенно знает': 'confident',
};

const PARENT_SOURCE_LABELS: Record<string, string> = {
  alphabet: 'Азбука',
  mahjong: 'Маджонг',
  order: 'Порядок',
  dots: 'Точки',
};

const APP_VERSION = '0.21.0';

const MINI_LETTERS = ['А', 'О', 'М', 'У', 'С', 'К', 'П', 'Н', 'Т', 'Р', 'И', 'Л'];

type MiniGameId = 'bubbles' | 'memory' | 'path' | 'odd' | 'sort';

const MINI_GAMES: MiniGameId[] = ['bubbles', 'memory', 'path', 'odd', 'sort'];

const MINI_TITLES: Record<MiniGameId, string> = {
  bubbles: 'Лопай пузыри',
  memory: 'Найди пару',
  path: 'Прыгай по кочкам',
  odd: 'Кто лишний?',
  sort: 'Разложи по корзинкам',
};

const MINI_HINTS: Record<MiniGameId, string> = {
  bubbles: 'Лопни все пузыри с нужной буквой',
  memory: 'Открой две одинаковые карточки',
  path: 'Нажимай буквы по порядку',
  odd: 'Найди карточку, которая отличается',
  sort: 'Выбери: гласная или согласная',
};

const SORT_VOWELS = ['А', 'О', 'У', 'И', 'Ы', 'Э', 'Ю', 'Я', 'Е', 'Ё'];
const SORT_CONSONANTS = [
  'М', 'П', 'К', 'Т', 'Р', 'С', 'Н', 'Л', 'Б', 'В',
  'Г', 'Д', 'Ж', 'З', 'Ш', 'Х', 'Ц', 'Ч', 'Щ', 'Ф',
];

function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let state = seed * 2654435761 + 1013904223;
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(next() * (index + 1));
    [out[index], out[swap]] = [out[swap], out[index]];
  }
  return out;
}



export class App {
  private profiles: ProfilesState;
  private activeChild: ChildProfile;
  private progress: Progress;
  private newChildName = '';
  private newChildAvatar = PROFILE_AVATARS[0];
  private renameChildId: string | null = null;
  private renameChildName = '';
  private deleteChildId: string | null = null;
  private deleteChildTimer = 0;
  private readonly sfx: Sfx;
  private readonly voice: Voice;
  /** Настройки устройства/родителя, общие для всех детей. */
  private settings: Progress['settings'];

  private game: Game | null = null;
  private board: BoardView | null = null;
  private redBall: RedBallGame | null = null;
  private redBallLevelIndex = 0;
  private redBallPhase: 'ready' | 'playing' | 'paused' | 'done' | 'over' =
    'ready';
  private redBallResult: { stars: number; total: number; time: number } | null = null;
  private redBallHud: RedBallHud = {
    hearts: 3,
    stars: 0,
    totalStars: 6,
    paused: false,
    time: 0,
  };
  private screen: Screen = 'home';
  private mode: Mode = 'letters';
  private currentLevelIndex = 0;
  private livesLost = 0;

  private run: EndlessRun | null = null;
  private runLevel: LevelDef | null = null;
  private runLast: { score: number; stars: number; bonus?: string } | null = null;

  private alphabetPictures = new Map<string, AlphabetWord>();
  private alphabetCurrent: { letter: string; word: AlphabetWord } | null = null;
  private alphabetMode: AlphabetMode = 1;
  private alphabetTarget: { letter: string; word: AlphabetWord } | null = null;
  private alphabetOptions: AlphabetWord[] = [];
  private alphabetLocked = false;
  private alphabetTimer1 = 0;
  private alphabetTimer2 = 0;
  private orderLevelIndex = 0;
  private orderLevel: OrderLevelConfig = ORDER_LEVELS[0]!;
  private orderTarget: string[] = [];
  private orderAnchorIndex = 0;
  private orderResult: { stars: number; added: number; moves: number } | null =
    null;
  private homeOpen: HomeOpenState | null = null;
  private dotsTemplates: DotsTemplates = {};
  private dotsLetter: string | null = null;
  private dotsPlay: DotsLetter | null = null;
  private dotsQueue: string[] = [];
  private dotsLastLetter: string | null = null;
  private dotsDrawn = new Set<string>();
  private dotsSelected: number | null = null;
  private dotsMistakes = 0;
  private dotsWrongEdge: string | null = null;
  private dotsWrongTimer = 0;
  private dotsHints = true;
  private dotsResult: {
    stars: number;
    improvement: number;
    cleanCount: number;
    cleanToNextStar: number;
  } | null = null;
  private dotsGateOpen = false;
  private dotsImport: DotsImport | null = null;
  private dotsEditorLetter = 'А';
  private dotsDraft: DotsLetter = { points: [], edges: [] };
  private dotsTool: 'point' | 'line' | 'erase' = 'point';
  private dotsEditorSelected: number | null = null;
  private dotsDirty = false;
  private wordEntries = wordGameEntries(
    ALPHABET_DATA.flatMap((item) => item.words),
  );
  private wordTask: WordGameTask | null = null;
  private wordTaskIndex = 0;
  private wordLevel = 1;
  private wordSuccesses = 0;
  private wordBag: ShuffleBag<(typeof this.wordEntries)[number]> | null = null;
  private wordLocked = false;
  private wordWrong = 0;
  private wordResult: 'correct' | 'wrong' | null = null;
  private alphabetOrder: string[] = [];
  private alphabetOrderSelected: number | null = null;
  private alphabetOrderMoves = 0;
  private alphabetOrderMistakes = 0;
  private alphabetOrderDone = false;
  private alphabetOrderFailed = false;
  private alphabetOrderHintTimer = 0;

  private sayResolve: (() => void) | null = null;
  private sayToken: string | null = null;
  private sayHint: WordHint | null = null;

  private resetArmed = false;
  private resetTimer = 0;

  /** Экран «Родителям»: выбранный фильтр и открытая буква. */
  private parentFilter: LetterFilter = 'all';
  private parentLetter: string | null = null;
  private parentPane: 'children' | 'sound' | 'praise' | 'games' | 'app' =
    'children';

  private miniTimer = 0;
  private miniBag: MiniGameId[] = [];
  private miniRecent: MiniGameId[] = [];
  private miniGame: MiniGameId = 'bubbles';
  private miniTarget = 'А';
  private miniCollected = 0;
  private miniDone = false;
  private miniBusy = false;
  private memoryDeck: string[] = [];
  private memoryOpen: number[] = [];
  private memoryMatched = new Set<number>();
  private pathSequence: string[] = [];
  private pathStep = 0;
  private pathStones: string[] = [];
  private oddRound = 0;
  private oddBase = 'А';
  private oddOther = 'О';
  private sortQueue: string[] = [];
  private sortIndex = 0;
  private pendingWin: {
    level: LevelDef;
    stars: number;
    hints: number;
    points: number;
  } | null = null;

  private mediaRecorder: MediaRecorder | null = null;
  private recordStream: MediaStream | null = null;
  private recordChunks: Blob[] = [];
  private recordTimer = 0;
  private recording = false;

  constructor(private readonly root: HTMLElement) {
    this.profiles = loadProfiles();
    this.activeChild = activeProfile(this.profiles);
    this.progress = this.activeChild.progress;
    this.settings = this.profiles.settings ?? this.progress.settings;
    this.dotsTemplates = loadDotsTemplates();
    this.sfx = new Sfx(this.settings.sound);
    this.voice = new Voice(
      this.settings.sound && this.settings.voice,
      this.settings.voiceRate,
    );

    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('change', this.onChange);
    this.root.addEventListener('input', this.onInput);
    this.root.addEventListener('dragstart', this.onWordDragStart);
    this.root.addEventListener('dragover', this.onWordDragOver);
    this.root.addEventListener('drop', this.onWordDrop);
    window.addEventListener('pointerdown', () => this.sfx.unlock(), { once: true });
    this.root.addEventListener('pointerdown', this.onRedBallPointerDown);
    window.addEventListener('pointerup', this.releaseRedBallTouch);
    window.addEventListener('pointercancel', this.releaseRedBallTouch);
    window.addEventListener('blur', this.releaseRedBallTouch);
    document.addEventListener('fullscreenchange', this.syncFullscreenButtons);
    document.addEventListener('webkitfullscreenchange', this.syncFullscreenButtons);

    this.screen = this.profiles.children.length > 1 ? 'profiles' : 'home';
    this.render();
  }

  private get levels(): LevelDef[] {
    return levelsFor(this.mode);
  }

  private clearRun(): void {
    this.run = null;
    this.runLevel = null;
    this.runLast = null;
  }

  private persistProgress(): void {
    this.progress.settings = this.settings;
    this.activeChild.progress = this.progress;
    this.profiles = {
      ...this.profiles,
      settings: this.settings,
      activeChildId: this.activeChild.id,
      children: this.profiles.children.map((child) =>
        child.id === this.activeChild.id ? this.activeChild : child,
      ),
    };
    saveProfiles(this.profiles);
  }

  private openParentChild(id: string): void {
    const child = this.profiles.children.find((item) => item.id === id);
    if (!child) return;
    this.renameChildId = null;
    this.renameChildName = '';
    this.activeChild = child;
    this.progress = child.progress;
    this.progress.settings = this.settings;
    this.profiles = setActiveProfile(this.profiles, id);
    saveProfiles(this.profiles);
    this.resetParentProgressState();
    this.sfx.select();
    this.screen = 'parent-child';
    window.scrollTo(0, 0);
    this.render();
  }

  private switchProfile(id: string): void {
    this.renameChildId = null;
    this.renameChildName = '';
    const child = this.profiles.children.find((item) => item.id === id);
    if (!child) return;
    this.activeChild = child;
    this.progress = child.progress;
    this.profiles = setActiveProfile(this.profiles, id);
    saveProfiles(this.profiles);
    this.sfx.select();
    this.homeOpen = null;
    this.screen = 'home';
    window.scrollTo(0, 0);
    this.render();
  }

  private addChild(): void {
    if (this.profiles.children.length >= MAX_PROFILES) {
      this.showToast(`Максимум ${MAX_PROFILES} профилей`);
      return;
    }
    const name = this.newChildName.trim();
    if (!name) {
      this.showToast('Введи имя ребёнка');
      return;
    }
    const next = addProfile(this.profiles, name, this.newChildAvatar);
    if (next.children.length === this.profiles.children.length) return;
    this.profiles = next;
    this.activeChild = activeProfile(this.profiles);
    this.progress = this.activeChild.progress;
    this.progress.settings = this.settings;
    this.newChildName = '';
    saveProfiles(this.profiles);
    this.sfx.select();
    this.render();
    this.showToast(`Добавлен профиль: ${this.activeChild.name}`);
  }

  private startRenameChild(id: string): void {
    const child = this.profiles.children.find((item) => item.id === id);
    if (!child) return;
    this.renameChildId = id;
    this.renameChildName = child.name;
    this.render();
    window.setTimeout(() => {
      const input = this.root.querySelector<HTMLInputElement>(
        '[data-setting="renameChildName"]',
      );
      input?.focus();
      input?.select();
    }, 40);
  }

  private cancelRenameChild(): void {
    this.renameChildId = null;
    this.renameChildName = '';
    this.render();
  }

  private saveChildName(): void {
    if (!this.renameChildId) return;
    const name = this.renameChildName.trim();
    if (!name) {
      this.showToast('Введи имя ребёнка');
      return;
    }
    const id = this.renameChildId;
    this.profiles = renameProfile(this.profiles, id, name);
    this.activeChild = activeProfile(this.profiles);
    if (this.activeChild.id === id) this.progress = this.activeChild.progress;
    this.renameChildId = null;
    this.renameChildName = '';
    saveProfiles(this.profiles);
    this.sfx.select();
    this.render();
    this.showToast('Имя сохранено');
  }

  private deleteChild(id: string): void {
    if (this.profiles.children.length <= 1) {
      this.showToast('Должен остаться хотя бы один профиль');
      return;
    }
    if (this.deleteChildId !== id) {
      this.deleteChildId = id;
      window.clearTimeout(this.deleteChildTimer);
      this.deleteChildTimer = window.setTimeout(() => {
        this.deleteChildId = null;
        if (this.screen === 'settings' || this.screen === 'parent-child') this.render();
      }, 4000);
      this.render();
      this.showToast('Нажми «Удалить» ещё раз');
      return;
    }
    this.deleteChildId = null;
    window.clearTimeout(this.deleteChildTimer);
    if (this.renameChildId === id) {
      this.renameChildId = null;
      this.renameChildName = '';
    }
    this.profiles = deleteProfile(this.profiles, id);
    this.activeChild = activeProfile(this.profiles);
    this.progress = this.activeChild.progress;
    this.progress.settings = this.settings;
    saveProfiles(this.profiles);
    this.sfx.click();
    if (this.screen === 'parent-child') this.screen = 'settings';
    this.render();
    this.showToast('Профиль удалён');
  }

  private prepareAlphabet(): void {
    this.alphabetPictures.clear();
    const used = new Set<string>();
    for (const item of ALPHABET_DATA) {
      const fresh = item.words.filter((word) => !used.has(word.word));
      const pool = fresh.length > 0 ? fresh : item.words;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      if (picked) {
        const word =
          Array.isArray(picked.art) && picked.art.length > 0
            ? {
                ...picked,
                art: picked.art[
                  Math.floor(Math.random() * picked.art.length)
                ] as string,
              }
            : picked;
        this.alphabetPictures.set(item.letter, word);
        used.add(word.word);
      }
    }
    this.alphabetMode = 1;
    this.resetAlphabetRound();
    this.alphabetCurrent = null;
  }

  private openAlphabetCard(letter: string): void {
    const word =
      this.alphabetPictures.get(letter) ?? pickAlphabetWord(letter) ?? null;
    if (!word) return;
    this.closeAlphabetCard();
    this.alphabetCurrent = { letter, word };

    const screen = this.root.querySelector<HTMLElement>('.alphabet-screen');
    if (!screen) return;
    const hint = alphabetHint(letter, word);

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="alphabet-modal" data-alphabet-card role="dialog" aria-modal="true" aria-label="Буква ${letter}">
        <div class="alphabet-detail" style="--accent:${letterAccent(letter)}">
          <span class="alphabet-kicker">Буква и слово</span>
          <div class="alphabet-detail-letter">${letter}</div>
          <div class="alphabet-detail-picture ${
            word.art ? 'has-art' : ''
          }" aria-hidden="true">${
            word.art
              ? `<img class="alphabet-detail-art" src="${this.artSrc(
                  word,
                  'large',
                )}" alt="">`
              : word.emoji
          }</div>
          <div class="alphabet-detail-word">${this.wordMarkup(hint)}</div>
          <div class="alphabet-detail-actions">
            <button type="button" class="round-btn" data-action="alphabet-replay" aria-label="Послушать ещё раз" title="Послушать ещё раз">${icon('sound')}</button>
            <button type="button" class="round-btn primary" data-action="alphabet-close" aria-label="Закрыть" title="Закрыть">${icon('check')}</button>
          </div>
        </div>
      </div>
      `,
    );

    void this.voice.speakSequence(letter, 'letter', hint);
    window.setTimeout(() => {
      screen
        .querySelector<HTMLButtonElement>('[data-alphabet-card] button')
        ?.focus();
    }, 80);
  }

  private replayAlphabet(): void {
    if (this.alphabetMode === 1) {
      if (!this.alphabetCurrent) return;
      const { letter, word } = this.alphabetCurrent;
      void this.voice.speakSequence(
        letter,
        'letter',
        alphabetHint(letter, word),
      );
      return;
    }
    if (!this.alphabetTarget) return;
    const { letter, word } = this.alphabetTarget;
    if (this.alphabetMode === 2) {
      void this.voice.speakToken(letter, 'letter');
    } else {
      void this.voice.speakWord(word.audio, word.word.toLowerCase());
    }
  }

  private closeAlphabetCard(): void {
    const card = this.root.querySelector('[data-alphabet-card]');
    if (!card) return;
    this.alphabetCurrent = null;
    card.remove();
    this.voice.stop();
  }

  private clearAlphabetTimers(): void {
    window.clearTimeout(this.alphabetTimer1);
    window.clearTimeout(this.alphabetTimer2);
    window.clearTimeout(this.alphabetOrderHintTimer);
    this.alphabetTimer1 = 0;
    this.alphabetTimer2 = 0;
    this.alphabetOrderHintTimer = 0;
  }

  private resetAlphabetRound(): void {
    this.clearAlphabetTimers();
    this.alphabetTarget = null;
    this.alphabetOptions = [];
    this.alphabetLocked = false;
  }

  private artSrc(word: AlphabetWord, variant: 'card' | 'large'): string {
    const suffix = variant === 'card' ? 'card-256' : 'card-512';
    const art = Array.isArray(word.art) ? word.art[0] : word.art;
    return `${import.meta.env.BASE_URL}art/words/${art}-${suffix}.webp`;
  }

  private alphabetOrderTarget(): string[] {
    return this.orderTarget;
  }

  private initOrderLevel(index: number, resume = true): boolean {
    const level = ORDER_LEVELS[index];
    if (!level) return false;
    this.orderLevelIndex = index;
    this.orderLevel = level;
    const board = createOrderBoard(level);
    const saved = this.progress.order.current;
    const canResume =
      resume &&
      saved &&
      saved.levelId === level.id &&
      isOrderResumeValid(saved, saved.target);
    if (canResume && saved) {
      this.orderTarget = saved.target.slice();
      this.orderAnchorIndex = saved.anchorIndex;
      this.alphabetOrder = saved.order.slice();
      this.alphabetOrderMistakes = saved.mistakes;
      this.alphabetOrderMoves = saved.moves;
    } else {
      this.orderTarget = board.target;
      this.orderAnchorIndex = board.anchorIndex;
      this.alphabetOrder = board.order;
      this.alphabetOrderMistakes = 0;
      this.alphabetOrderMoves = 0;
    }
    this.alphabetOrderSelected = null;
    this.alphabetOrderDone = false;
    this.alphabetOrderFailed = false;
    this.orderResult = null;
    window.clearTimeout(this.alphabetOrderHintTimer);
    this.alphabetOrderHintTimer = 0;
    this.progress.lastGame = 'order';
    this.saveOrderResumeState();
    return true;
  }

  private saveOrderResumeState(): void {
    saveOrderResume(this.progress, {
      levelId: this.orderLevel.id,
      target: [...this.orderTarget],
      anchorIndex: this.orderAnchorIndex,
      order: [...this.alphabetOrder],
      mistakes: this.alphabetOrderMistakes,
      moves: this.alphabetOrderMoves,
    });
    this.persistProgress();
  }

  private clearOrderResume(): void {
    this.progress.order.current = null;
    this.progress.lastGame = 'order';
    this.persistProgress();
  }

  private alphabetOrderPlacedCount(): number {
    return orderPlacedCount(this.alphabetOrder, this.alphabetOrderTarget());
  }

  private alphabetOrderNextIndex(): number {
    return orderNextIndex(this.alphabetOrder, this.alphabetOrderTarget());
  }

  private alphabetOrderCards(): string {
    const target = this.alphabetOrderTarget();
    const showPictures = this.orderLevel.pictures;
    const showNumbers =
      this.orderLevel.numbers && this.settings.alphabetOrderNumbers;
    return this.alphabetOrder
      .map((letter, index) => {
        const word =
          this.alphabetPictures.get(letter) ??
          ALPHABET_BY_LETTER.get(letter)?.words[0];
        const placed = letter === target[index];
        const picked = this.alphabetOrderSelected === index;
        const ordinal = ALPHABET_ORDINALS.get(letter);
        return `
          <button type="button" class="alphabet-card alphabet-order-card ${
            showPictures ? '' : 'is-letters-only'
          } ${placed ? 'is-placed' : ''} ${
            picked ? 'is-picked' : ''
          }" data-action="order-letter" data-index="${index}" data-letter="${letter}" style="--accent:${letterAccent(
            letter,
          )}" aria-label="Буква ${letter}${
            placed ? ', на месте, заблокирована' : ''
          }">
            <span class="alphabet-card-letter">${letter}</span>
            ${
              showPictures
                ? `<span class="alphabet-card-picture ${
                    word?.art ? 'has-art' : ''
                  }" aria-hidden="true">${
                    word?.art
                      ? `<img class="alphabet-card-art" src="${this.artSrc(
                          word,
                          'card',
                        )}" alt="">`
                      : word?.emoji ?? '•'
                  }</span>`
                : ''
            }
            ${
              showNumbers && ordinal
                ? `<span class="alphabet-card-index" aria-hidden="true">${ordinal}</span>`
                : ''
            }
            ${
              placed
                ? `<span class="alphabet-card-placed" aria-hidden="true">${icon('check')}</span>`
                : ''
            }
          </button>
        `;
      })
      .join('');
  }

  private renderAlphabetOrderGrid(): void {
    const grid = this.root.querySelector<HTMLElement>('#order-grid');
    if (!grid) return;
    grid.innerHTML = this.alphabetOrderCards();
    const target = this.alphabetOrderTarget();
    const nextIndex = this.alphabetOrderNextIndex();
    const progress = this.root.querySelector<HTMLElement>('#order-progress');
    if (progress) {
      progress.textContent = `На месте: ${this.alphabetOrderPlacedCount()} / ${
        target.length
      }`;
    }
    const next = this.root.querySelector<HTMLElement>('#order-next');
    if (next) {
      next.textContent = nextIndex >= 0 ? target[nextIndex] : 'Готово';
    }
    const mistakes = this.root.querySelector<HTMLElement>('#order-mistakes');
    if (mistakes) {
      mistakes.textContent = `Ошибки: ${this.alphabetOrderMistakes} / ${this.orderLevel.maxMistakes}`;
    }
  }

  private celebrateAlphabetOrder(indices: number[]): void {
    if (!indices.length) return;
    const screen = this.root.querySelector<HTMLElement>('.order-screen');
    if (!screen) return;
    const colors = ['#ff5252', '#ffb300', '#ffee58', '#66bb6a', '#42a5f5', '#ab47bc'];
    indices.forEach((index, position) => {
      const card = this.root.querySelector<HTMLElement>(
        `.alphabet-order-card[data-index="${index}"]`,
      );
      if (!card) return;
      card.classList.add('is-celebrating');
      window.setTimeout(() => card.classList.remove('is-celebrating'), 700);

      const rect = card.getBoundingClientRect();
      const burst = document.createElement('div');
      burst.className = 'order-burst';
      burst.setAttribute('aria-hidden', 'true');
      burst.style.left = `${rect.left + rect.width / 2}px`;
      burst.style.top = `${rect.top + rect.height / 2}px`;
      burst.style.setProperty('--half', `${rect.height / 2}px`);
      for (let spark = 0; spark < 20; spark += 1) {
        const node = document.createElement('span');
        const angle = (Math.PI * 2 * spark) / 20 + Math.random() * 0.25;
        const distance = 52 + Math.random() * 42;
        node.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
        node.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
        node.style.setProperty('--c', colors[spark % colors.length]!);
        node.style.animationDelay = `${Math.random() * 0.05}s`;
        burst.append(node);
      }
      if (position === 0) {
        const label = document.createElement('span');
        label.className = 'order-yay';
        label.textContent = 'Йуху!';
        burst.append(label);
      }
      document.body.append(burst);
      window.setTimeout(() => burst.remove(), 850);
    });
  }

  private failAlphabetOrder(): void {
    if (this.alphabetOrderFailed) return;
    this.alphabetOrderFailed = true;
    this.alphabetOrderSelected = null;
    window.clearTimeout(this.alphabetOrderHintTimer);
    this.alphabetOrderHintTimer = 0;
    this.clearOrderResume();
    this.sfx.blocked();
    this.render();
    window.setTimeout(() => {
      this.root
        .querySelector<HTMLButtonElement>('[data-order-fail] button')
        ?.focus();
    }, 120);
  }

  private pickAlphabetOrderCard(index: number): void {
    if (this.alphabetOrderDone || this.alphabetOrderFailed) return;
    const target = this.alphabetOrderTarget();
    const letter = this.alphabetOrder[index];
    if (!letter) return;
    if (letter === target[index]) {
      this.showToast('Эта буква уже на месте');
      return;
    }

    if (this.alphabetOrderSelected === null) {
      this.alphabetOrderSelected = index;
      this.sfx.select();
      this.renderAlphabetOrderGrid();
      return;
    }

    if (this.alphabetOrderSelected === index) {
      this.alphabetOrderSelected = null;
      this.sfx.click();
      this.renderAlphabetOrderGrid();
      return;
    }

    const first = this.alphabetOrderSelected;
    const before = this.alphabetOrderPlacedCount();
    this.alphabetOrder = swapOrderAt(this.alphabetOrder, first, index);
    this.alphabetOrderSelected = null;
    this.alphabetOrderMoves += 1;
    const after = this.alphabetOrderPlacedCount();
    if (after > before) {
      const newlyPlaced = [first, index].filter(
        (position) => this.alphabetOrder[position] === target[position],
      );
      const placedLetters = newlyPlaced.map(
        (position) => this.alphabetOrder[position]!,
      );
      this.progress = recordAlphabetOrderPlacement(
        this.progress,
        placedLetters,
        new Date().toISOString(),
        this.orderLevelIndex,
      );
      this.sfx.knock();
      this.sfx.match();
      this.renderAlphabetOrderGrid();
      this.celebrateAlphabetOrder(newlyPlaced);
      this.saveOrderResumeState();
      if (after === target.length) this.finishAlphabetOrder();
      return;
    }

    this.alphabetOrderMistakes += 1;
    if (this.alphabetOrderMistakes >= this.orderLevel.maxMistakes) {
      this.alphabetOrderMistakes = this.orderLevel.maxMistakes;
      this.renderAlphabetOrderGrid();
      this.failAlphabetOrder();
      return;
    }
    this.sfx.click();
    this.renderAlphabetOrderGrid();
    this.saveOrderResumeState();
  }

  private hintAlphabetOrder(): void {
    if (this.alphabetOrderDone || this.alphabetOrderFailed) return;
    const target = this.alphabetOrderTarget();
    const nextIndex = this.alphabetOrderNextIndex();
    if (nextIndex < 0) {
      this.showToast('Все буквы уже на месте');
      return;
    }
    const letter = target[nextIndex];
    const letterIndex = this.alphabetOrder.indexOf(letter);
    const cards = this.root.querySelectorAll<HTMLElement>(
      '.alphabet-order-card',
    );
    cards.forEach((card) => {
      card.classList.remove('is-hint', 'is-target-slot');
    });
    cards[letterIndex]?.classList.add('is-hint');
    cards[nextIndex]?.classList.add('is-target-slot');
    this.showToast(`Поставь «${letter}» на ${nextIndex + 1}-е место`);
    window.clearTimeout(this.alphabetOrderHintTimer);
    this.alphabetOrderHintTimer = window.setTimeout(() => {
      this.root
        .querySelectorAll<HTMLElement>(
          '.alphabet-order-card.is-hint, .alphabet-order-card.is-target-slot',
        )
        .forEach((card) => {
          card.classList.remove('is-hint', 'is-target-slot');
        });
    }, 2200);
  }

  private finishAlphabetOrder(): void {
    const stars = orderStarsForMistakes(this.alphabetOrderMistakes);
    const added = recordOrderWin(this.progress, this.orderLevel.id, stars);
    if (this.orderLevelIndex <= 1 && added > 0) {
      this.announceCoins(this.awardEconStars(1));
    }
    this.progress.order.current = null;
    this.progress.lastGame = 'order';
    this.persistProgress();
    this.alphabetOrderDone = true;
    this.alphabetOrderFailed = false;
    this.alphabetOrderSelected = null;
    this.orderResult = { stars, added: 0, moves: this.alphabetOrderMoves };
    window.clearTimeout(this.alphabetOrderHintTimer);
    this.alphabetOrderHintTimer = 0;
    this.sfx.win();
    this.render();
    void this.voice.playPraise(
      this.settings.praiseText,
      this.settings.praiseAudio,
    );
  }

  private orderSuccessTemplate(): string {
    const result = this.orderResult;
    if (!result) return '';
    const next = this.orderLevelIndex + 1 < ORDER_LEVEL_COUNT;
    return `
      <div class="overlay" data-order-success role="dialog" aria-modal="true" aria-label="Уровень пройден">
        <div class="win-card">
          <div class="win-badge">${icon('sparkle')}</div>
          <div class="win-stars">${this.starsMarkup(result.stars)}</div>
          <h2>Молодец!</h2>
          <p>«${this.orderLevel.title}» собран. Ходов: ${result.moves}.</p>
          ${
            result.added > 0
              ? `<p class="win-reward">${icon('star')} Звёздочки +${result.added}</p>`
              : ''
          }
          <div class="win-actions">
            <button type="button" class="round-btn" data-action="order-again" aria-label="Ещё раз" title="Ещё раз">${icon('replay')}</button>
            ${
              next
                ? `<button type="button" class="round-btn primary" data-action="order-next" aria-label="Следующий уровень" title="Дальше">${icon('next')}</button>`
                : ''
            }
            <button type="button" class="round-btn" data-action="order-levels" aria-label="К уровням" title="К уровням">${icon('grid')}</button>
          </div>
        </div>
      </div>
    `;
  }

  private alphabetOrderFailTemplate(): string {
    const broken = Array.from(
      { length: 3 },
      () => `<span class="fail-heart">${icon('heart')}</span>`,
    ).join('');
    return `
      <div class="overlay" data-order-fail role="dialog" aria-modal="true" aria-label="Попробуем ещё раз">
        <div class="win-card fail-card">
          <div class="fail-hearts" aria-hidden="true">${broken}</div>
          <h2>Почти!</h2>
          <p>Пять неудачных перестановок. Не беда — попробуем ещё раз?</p>
          <p class="fail-note">Уровень можно начать заново.</p>
          <div class="win-actions">
            <button type="button" class="round-btn primary" data-action="order-again" aria-label="Ещё раз" title="Ещё раз">${icon('replay')}</button>
            <button type="button" class="round-btn" data-action="order-levels" aria-label="К уровням" title="К уровням">${icon('grid')}</button>
          </div>
        </div>
      </div>
    `;
  }

  private startOrderLevel(index: number, resume = true): void {
    if (!this.initOrderLevel(index, resume)) return;
    this.clearRun();
    this.homeOpen = 'order';
    this.screen = 'order-game';
    window.scrollTo(0, 0);
    this.render();
  }

  private restartOrderLevel(): void {
    this.initOrderLevel(this.orderLevelIndex, false);
    this.screen = 'order-game';
    this.render();
  }

  private setLastGame(game: Progress['lastGame']): void {
    this.progress.lastGame = game;
    this.homeOpen =
      game === 'mahjong'
        ? 'mahjong'
        : game === 'order'
          ? 'order'
          : game === 'redball'
            ? 'ball'
            : game === 'dots'
              ? 'dots'
              : 'alpha';
    this.persistProgress();
  }

  private continueLastGame(): void {
    if (this.progress.lastGame === 'order') {
      const current = this.progress.order.current;
      const index = current
        ? ORDER_LEVELS.findIndex((level) => level.id === current.levelId)
        : -1;
      if (index >= 0) {
        this.startOrderLevel(index);
      } else {
        this.openOrderLevels();
      }
      return;
    }
    if (this.progress.lastGame === 'mahjong') {
      this.openMahjong();
      return;
    }
    if (this.progress.lastGame === 'redball') {
      if (this.settings.redBallEnabled) {
        this.openRedBallLevels();
      } else {
        this.prepareAlphabet();
        this.show('alphabet');
      }
      return;
    }
    if (this.progress.lastGame === 'dots') {
      this.openDots();
      return;
    }
    this.prepareAlphabet();
    this.show('alphabet');
  }

  private openAlphabetMode(mode: AlphabetMode): void {
    if (mode === 4 && !ALPHABET_FIND_PICTURE_ENABLED) {
      this.showToast('Режим «Найди картинку» пока недоступен');
      return;
    }
    this.clearRun();
    this.setLastGame('alphabet');
    this.prepareAlphabet();
    this.screen = 'alphabet';
    this.setAlphabetMode(mode);
  }

  private continueMahjong(): void {
    const target = resolveMahjongTarget(this.progress, this.mode);
    if (!target) {
      this.openMahjong();
      return;
    }
    this.setLastGame('mahjong');
    this.startLevel(target.mode, target.index);
  }

  private continueOrder(): void {
    const target = resolveOrderTarget(this.progress);
    if (!target) {
      this.openOrderLevels();
      return;
    }
    this.setLastGame('order');
    this.startOrderLevel(target.index);
  }

  private continueRedBall(): void {
    if (!this.settings.redBallEnabled) {
      this.sfx.blocked();
      this.showToast('Игра-награда выключена в «Родителям»');
      return;
    }
    const index = resolveRedBallTarget(this.progress);
    if (index === null) {
      this.openRedBallLevels();
      return;
    }
    this.setLastGame('redball');
    this.startRedBallLevel(index);
  }

  private openMahjong(): void {
    this.clearRun();
    this.setLastGame('mahjong');
    this.show('mahjong');
  }

  private openOrderLevels(): void {
    this.clearRun();
    this.progress.lastGame = 'order';
    this.homeOpen = 'order';
    this.persistProgress();
    this.show('order');
  }

  private setAlphabetMode(mode: AlphabetMode): void {
    if (mode === 4 && !ALPHABET_FIND_PICTURE_ENABLED) {
      this.showToast('Режим «Найди картинку» пока недоступен');
      return;
    }
    this.alphabetMode = mode;
    this.resetAlphabetRound();
    this.closeAlphabetCard();
    if (mode > 1) this.pickAlphabetTarget();
    this.render();
    if (mode > 1) this.startAlphabetPrompt();
  }

  private pickAlphabetTarget(): void {
    const letters = ALPHABET_DATA;
    const letter = letters[Math.floor(Math.random() * letters.length)]?.letter;
    if (!letter) return;
    const word =
      this.alphabetPictures.get(letter) ?? pickAlphabetWord(letter) ?? null;
    if (!word) return;
    this.alphabetTarget = { letter, word };

    if (this.alphabetMode !== 4) return;

    const seen = new Set([word.word]);
    const distractors: AlphabetWord[] = [];
    for (const item of ALPHABET_DATA) {
      const option = this.alphabetPictures.get(item.letter);
      if (!option || seen.has(option.word)) continue;
      seen.add(option.word);
      distractors.push(option);
    }
    const shuffled = distractors.sort(() => Math.random() - 0.5).slice(0, 3);
    this.alphabetOptions = [word, ...shuffled].sort(
      () => Math.random() - 0.5,
    );
  }

  private startAlphabetPrompt(): void {
    if (!this.alphabetTarget || this.alphabetMode === 1) return;
    const { letter, word } = this.alphabetTarget;
    if (this.alphabetMode === 2) {
      void this.voice.speakToken(letter, 'letter');
    } else {
      void this.voice.speakWord(word.audio, word.word.toLowerCase());
    }

    if (!this.settings.alphabetHints) return;
    this.alphabetTimer1 = window.setTimeout(() => {
      this.alphabetHint1();
    }, 3000);
    this.alphabetTimer2 = window.setTimeout(() => {
      this.alphabetHint2();
    }, 6000);
  }

  private alphabetHint1(): void {
    if (!this.alphabetTarget || this.alphabetLocked) return;
    const { letter, word } = this.alphabetTarget;
    const target =
      this.alphabetMode === 4
        ? this.root.querySelector<HTMLElement>(
            `.alphabet-picture-card[data-word="${word.word}"]`,
          )
        : this.root.querySelector<HTMLElement>(
            `.alphabet-card[data-letter="${letter}"]`,
          );
    target?.classList.add('is-hinted');
    const hint = this.root.querySelector<HTMLElement>('#alphabet-hint-text');
    if (hint) hint.textContent = word.word.toLowerCase();
    void this.voice.speakWord(word.audio, word.word.toLowerCase());
  }

  private alphabetHint2(): void {
    if (!this.alphabetTarget || this.alphabetLocked) return;
    const { letter, word } = this.alphabetTarget;
    const target =
      this.alphabetMode === 4
        ? this.root.querySelector<HTMLElement>(
            `.alphabet-picture-card[data-word="${word.word}"]`,
          )
        : this.root.querySelector<HTMLElement>(
            `.alphabet-card[data-letter="${letter}"]`,
          );
    target?.classList.add('is-blink');
    window.setTimeout(() => target?.classList.remove('is-blink'), 1900);
    if (this.alphabetMode === 2) {
      void this.voice.speakSequence(letter, 'letter', alphabetHint(letter, word));
    } else {
      void this.voice.speakWord(word.audio, word.word.toLowerCase());
    }
  }

  private advanceCoinStreak(): void {
    if (this.alphabetMode !== 2) return;
    if (this.settings.alphabetHints) return;
    this.progress.coinStreak += 1;
    if (this.progress.coinStreak >= COIN_STARS) {
      const gained = this.awardEconStars(COIN_STARS);
      this.progress.coinStreak = 0;
      this.announceCoins(gained);
    }
  }

  private resetCoinStreak(): void {
    this.progress.coinStreak = 0;
  }

  private updateAlphabetScore(): void {
    const score = this.root.querySelector<HTMLElement>('#alphabet-score');
    if (score) score.textContent = String(this.progress.alphabet.points);
    const progress = this.root.querySelector<HTMLElement>(
      '#alphabet-bonus-progress',
    );
    if (progress) {
      progress.textContent = `${this.progress.alphabet.bonusProgress} / 10`;
    }
  }

  private answerAlphabetLetter(letter: string): void {
    if (this.alphabetMode === 1) {
      this.openAlphabetCard(letter);
      return;
    }
    if (!this.alphabetTarget || this.alphabetLocked) return;
    const target = this.alphabetTarget;
    const correct = letter === target.letter;
    this.progress = recordAlphabetLetterAnswer(
      this.progress,
      this.alphabetMode,
      target.letter,
      correct ? 'success' : 'mistake',
    );
    const stats = alphabetLetterStats(this.progress, target.letter);
    if (stats) this.progress.alphabet.stats[target.letter] = stats;

    if (!correct) {
      if (this.alphabetMode === 2) {
        this.resetCoinStreak();
      }
      this.persistProgress();
      this.shakeAlphabetCard(letter);
      this.sfx.blocked();
      this.restartAlphabetHintTimers();
      return;
    }

    this.progress.alphabet.bonusProgress += 1;
    this.advanceCoinStreak();
    this.persistProgress();
    this.alphabetLocked = true;
    this.clearAlphabetTimers();
    this.markAlphabetCorrect(letter);
    this.sfx.match();
    this.updateAlphabetScore();

    if (this.progress.alphabet.bonusProgress >= 10) {
      this.awardAlphabetBonus();
    } else {
      window.setTimeout(() => this.nextAlphabetQuestion(), 950);
    }
  }

  private answerAlphabetPicture(word: string): void {
    if (!this.alphabetTarget || this.alphabetLocked) return;
    const target = this.alphabetTarget;
    const correct = word === target.word.word;
    this.progress = recordAlphabetLetterAnswer(
      this.progress,
      this.alphabetMode,
      target.letter,
      correct ? 'success' : 'mistake',
    );
    const stats = alphabetLetterStats(this.progress, target.letter);
    if (stats) this.progress.alphabet.stats[target.letter] = stats;

    if (!correct) {
      if (this.alphabetMode === 2) {
        this.resetCoinStreak();
      }
      this.persistProgress();
      const wrong = this.root.querySelector<HTMLElement>(
        `.alphabet-picture-card[data-word="${word}"]`,
      );
      wrong?.classList.add('is-wrong');
      window.setTimeout(() => wrong?.classList.remove('is-wrong'), 450);
      this.sfx.blocked();
      this.restartAlphabetHintTimers();
      return;
    }

    this.progress.alphabet.bonusProgress += 1;
    this.advanceCoinStreak();
    this.persistProgress();
    this.alphabetLocked = true;
    this.clearAlphabetTimers();
    this.root
      .querySelector<HTMLElement>(
        `.alphabet-picture-card[data-word="${word}"]`,
      )
      ?.classList.add('is-correct');
    this.sfx.match();
    this.updateAlphabetScore();

    if (this.progress.alphabet.bonusProgress >= 10) {
      this.awardAlphabetBonus();
    } else {
      window.setTimeout(() => this.nextAlphabetQuestion(), 950);
    }
  }

  private restartAlphabetHintTimers(): void {
    if (!this.settings.alphabetHints) return;
    this.clearAlphabetTimers();
    this.alphabetTimer1 = window.setTimeout(() => this.alphabetHint1(), 3000);
    this.alphabetTimer2 = window.setTimeout(() => this.alphabetHint2(), 6000);
  }

  private markAlphabetCorrect(letter: string): void {
    const card = this.root.querySelector<HTMLElement>(
      `.alphabet-card[data-letter="${letter}"]`,
    );
    card?.classList.add('is-correct');
  }

  private shakeAlphabetCard(letter: string): void {
    const card = this.root.querySelector<HTMLElement>(
      `.alphabet-card[data-letter="${letter}"]`,
    );
    card?.classList.add('is-wrong');
    window.setTimeout(() => card?.classList.remove('is-wrong'), 450);
  }

  private awardAlphabetBonus(): void {
    const types = ['hint', 'returnTile', 'shuffle'] as const;
    const type = types[Math.floor(Math.random() * types.length)];
    let label = '';
    if (type === 'hint') {
      this.progress.hints = Math.min(MAX_HINTS, this.progress.hints + 1);
      label = 'Подсказка';
    } else if (type === 'returnTile') {
      this.progress.runBonuses.returnTile = Math.min(
        3,
        this.progress.runBonuses.returnTile + 1,
      );
      label = 'Вернуть из домика';
    } else {
      this.progress.runBonuses.shuffle = Math.min(
        3,
        this.progress.runBonuses.shuffle + 1,
      );
      label = 'Перемешать';
    }
    this.progress.alphabet.bonusesEarned += 1;
    this.progress.alphabet.bonusProgress = 0;
    this.persistProgress();
    this.alphabetLocked = true;
    this.updateAlphabetScore();
    this.showAlphabetReward(label, type);
  }

  private showAlphabetReward(
    label: string,
    type: 'hint' | 'returnTile' | 'shuffle',
  ): void {
    const screen = this.root.querySelector<HTMLElement>('.alphabet-screen');
    if (!screen) return;
    const iconName =
      type === 'hint' ? 'bulb' : type === 'returnTile' ? 'returnTile' : 'shuffle';
    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="alphabet-modal" data-alphabet-reward role="dialog" aria-modal="true" aria-label="Бонус">
        <div class="alphabet-detail alphabet-reward">
          <div class="alphabet-reward-icon">${icon(iconName)}</div>
          <span class="alphabet-kicker">Бонус</span>
          <h2>${label}!</h2>
          <p>Так держать! Бонус уже в копилке.</p>
          <button type="button" class="primary-btn" data-action="alphabet-reward-close">Дальше</button>
        </div>
      </div>
      `,
    );
    window.setTimeout(() => {
      screen
        .querySelector<HTMLButtonElement>('[data-alphabet-reward] button')
        ?.focus();
    }, 80);
  }

  private closeAlphabetReward(): void {
    this.root.querySelector('[data-alphabet-reward]')?.remove();
  }

  private nextAlphabetQuestion(): void {
    if (this.alphabetMode === 1) return;
    this.closeAlphabetReward();
    this.resetAlphabetRound();
    this.pickAlphabetTarget();
    this.render();
    this.startAlphabetPrompt();
  }

  private isRunUnlocked(): boolean {
    return (
      this.settings.debugMode ||
      Object.keys(this.progress.completed).length >= 10
    );
  }

  private startRun(difficulty: Difficulty): void {
    this.clearRun();
    this.run = createEndlessRun(difficulty);
    const inventory = this.progress.runBonuses;
    if (inventory.shuffle > 0 || inventory.returnTile > 0) {
      this.run.bonuses.shuffle = Math.min(
        3,
        this.run.bonuses.shuffle + inventory.shuffle,
      );
      this.run.bonuses.returnTile = Math.min(
        3,
        this.run.bonuses.returnTile + inventory.returnTile,
      );
      this.progress.runBonuses = { shuffle: 0, returnTile: 0 };
      this.persistProgress();
    }
    this.runLevel = generateEndlessLevel(this.run);
    this.mode = 'letters';
    this.currentLevelIndex = 0;
    this.screen = 'game';
    this.livesLost = 0;
    window.scrollTo(0, 0);
    this.render();
  }

  private nextRunField(): void {
    if (!this.run) return;
    this.run.field += 1;
    this.run.previousLayoutId = this.runLevel?.layoutId;
    this.runLevel = generateEndlessLevel(this.run);
    this.screen = 'game';
    this.livesLost = 3 - this.run.hearts;
    window.scrollTo(0, 0);
    this.render();
  }

  private onClick = (event: MouseEvent): void => {
    const target = (event.target as HTMLElement | null)?.closest(
      '[data-action]',
    ) as HTMLElement | null;
    if (!target) return;

    const action = target.dataset.action;
    switch (action) {
      case 'continue':
        this.continueLastGame();
        break;
      case 'home-row': {
        const row = target.dataset.row as HomeRowId | undefined;
        if (!row) break;
        this.homeOpen = toggleHomeRow(
          this.homeOpen ?? defaultHomeOpen(this.progress),
          row,
        );
        this.sfx.click();
        this.render();
        window.setTimeout(() => {
          this.root
            .querySelector<HTMLButtonElement>(
              `.ha-row.ha-${row} .ha-head`,
            )
            ?.focus();
        }, 0);
        break;
      }
      case 'home-alpha-mode': {
        const mode = Number(target.dataset.mode);
        if (mode === 1 || mode === 2 || mode === 3) {
          this.openAlphabetMode(mode);
        }
        break;
      }
      case 'mahjong-continue':
        this.continueMahjong();
        break;
      case 'order-continue':
        this.continueOrder();
        break;
      case 'redball-continue':
        this.continueRedBall();
        break;
      case 'mahjong':
        this.openMahjong();
        break;
      case 'order':
        this.openOrderLevels();
        break;
      case 'order-level': {
        const index = Number(target.dataset.index);
        if (Number.isInteger(index)) this.startOrderLevel(index);
        break;
      }
      case 'play':
        this.clearRun();
        this.mode = 'letters';
        this.startLevel('letters', firstUnfinishedIndex(this.levels, this.progress));
        break;
      case 'levels':
        this.clearRun();
        this.setLastGame('mahjong');
        this.show('levels');
        break;
      case 'rules':
        this.clearRun();
        this.show('rules');
        break;
      case 'run':
        if (!this.isRunUnlocked()) {
          this.sfx.blocked();
          this.showToast('Забег откроется после 10 уровней');
          return;
        }
        this.clearRun();
        this.setLastGame('mahjong');
        this.show('run');
        break;
      case 'start-run': {
        const difficulty = target.dataset.difficulty as Difficulty | undefined;
        if (!difficulty || !(difficulty in DIFFICULTIES)) return;
        this.sfx.click();
        this.startRun(difficulty);
        break;
      }
      case 'run-next':
        this.nextRunField();
        break;
      case 'run-retry':
        if (this.run) this.startRun(this.run.difficulty);
        else this.show('run');
        break;
      case 'run-menu':
        this.clearRun();
        this.show('run');
        break;
      case 'alphabet':
        this.clearRun();
        this.setLastGame('alphabet');
        this.prepareAlphabet();
        this.show('alphabet');
        break;
      case 'alphabet-hints':
        this.settings.alphabetHints = !this.settings.alphabetHints;
        if (this.settings.alphabetHints) this.resetCoinStreak();
        this.persistProgress();
        this.sfx.select();
        this.render();
        break;
      case 'alphabet-mode': {
        const mode = Number(target.dataset.mode);
        if (mode === 1 || mode === 2 || mode === 3 || mode === 4) {
          this.setAlphabetMode(mode);
        }
        break;
      }
      case 'alphabet-letter': {
        const letter = target.dataset.letter;
        if (!letter) break;
        if (this.alphabetMode === 1) this.openAlphabetCard(letter);
        else this.answerAlphabetLetter(letter);
        break;
      }
      case 'alphabet-picture': {
        const word = target.dataset.word;
        if (word) this.answerAlphabetPicture(word);
        break;
      }
      case 'alphabet-close':
        this.closeAlphabetCard();
        break;
      case 'alphabet-replay':
        this.replayAlphabet();
        break;
      case 'alphabet-reward-close':
        this.closeAlphabetReward();
        this.nextAlphabetQuestion();
        break;
      case 'order-letter': {
        const index = Number(target.dataset.index);
        if (Number.isInteger(index)) this.pickAlphabetOrderCard(index);
        break;
      }
      case 'order-hint':
        this.hintAlphabetOrder();
        break;
      case 'order-again':
        this.restartOrderLevel();
        break;
      case 'order-next': {
        const next = this.orderLevelIndex + 1;
        if (next < ORDER_LEVEL_COUNT) this.startOrderLevel(next);
        break;
      }
      case 'order-levels':
        this.openOrderLevels();
        break;
      case 'dots':
        this.openDots();
        break;
      case 'dots-editor-back':
        if (this.dotsDirty) {
          this.showToast('Сначала сохраните букву или нажмите «Отмена»');
          break;
        }
        this.openDots();
        break;
      case 'dots-play':
        this.startDotsGame();
        break;
      case 'words':
        this.openWords();
        break;
      case 'word-answer':
        this.answerWordLetter(target.dataset.letter ?? '');
        break;
      case 'word-next':
        this.nextWordTask();
        break;
      case 'word-replay':
        this.replayWord();
        break;
      case 'dots-next':
        this.startDotsGame();
        break;
      case 'dots-hints':
        this.dotsHints = !this.dotsHints;
        this.sfx.click();
        this.render();
        break;
      case 'dots-parents':
        this.openDotsGate();
        break;
      case 'dots-gate-cancel':
        this.dotsGateOpen = false;
        this.render();
        break;
      case 'dots-gate-answer': {
        const answer = target.dataset.answer;
        if (answer !== DOTS_GATE_ANSWER) {
          this.sfx.blocked();
          this.showToast('Неверный ответ');
          break;
        }
        this.sfx.match();
        this.openDotsEditor();
        break;
      }
      case 'dots-edit-letter': {
        const letter = target.dataset.letter;
        if (letter) this.switchDotsEditorLetter(letter);
        break;
      }
      case 'dots-tool': {
        const tool = target.dataset.tool;
        if (tool === 'point' || tool === 'line' || tool === 'erase') {
          this.dotsTool = tool;
          this.dotsEditorSelected = null;
          this.sfx.click();
          this.render();
        }
        break;
      }
      case 'dots-undo-edge':
        this.undoDotsEdge();
        break;
      case 'dots-clear':
        this.clearDotsDraft();
        break;
      case 'dots-demo':
        this.resetDotsDraft();
        break;
      case 'dots-save':
        this.saveDotsDraft();
        break;
      case 'dots-cancel':
        this.cancelDotsDraft();
        break;
      case 'dots-export':
        this.downloadDotsTemplates();
        break;
      case 'dots-import':
        this.openDotsImportPicker();
        break;
      case 'dots-import-cancel':
        this.dotsImport = null;
        this.render();
        break;
      case 'dots-import-replace':
        if (this.dotsImport) {
          this.dotsTemplates = this.dotsImport.templates;
          saveDotsTemplates(this.dotsTemplates);
          this.dotsDraft = this.dotsDraftFor(this.dotsEditorLetter);
          this.dotsDirty = false;
          const count = this.dotsImport.valid;
          this.dotsImport = null;
          this.showToast(`Загружено ${count} ${this.dotsLettersWord(count)}`);
          this.render();
        }
        break;
      case 'dots-import-merge':
        if (this.dotsImport) {
          this.dotsTemplates = mergeDotsTemplates(
            this.dotsTemplates,
            this.dotsImport.templates,
          );
          saveDotsTemplates(this.dotsTemplates);
          this.dotsDraft = this.dotsDraftFor(this.dotsEditorLetter);
          this.dotsDirty = false;
          const count = this.dotsImport.valid;
          this.dotsImport = null;
          this.showToast(`Добавлено ${count} ${this.dotsLettersWord(count)}`);
          this.render();
        }
        break;
      case 'dots-board': {
        const svg = target as unknown as SVGSVGElement;
        const point = this.dotsPointFromEvent(event, svg);
        if (!point) break;
        const template = this.dotsTemplate();
        if (!template) break;
        const index = template.points.findIndex(
          (item) => item.x === point.x && item.y === point.y,
        );
        if (index >= 0) this.handleDotsPoint(index);
        break;
      }
      case 'dots-editor-board': {
        const svg = target as unknown as SVGSVGElement;
        const point = this.dotsPointFromEvent(event, svg);
        if (point) this.handleDotsEditorPoint(point);
        break;
      }
      case 'profiles':
        this.clearRun();
        this.show('profiles');
        break;
      case 'redball':
        this.setLastGame('redball');
        this.openRedBallLevels();
        break;
      case 'redball-level': {
        const index = Number(target.dataset.index);
        if (Number.isInteger(index)) this.startRedBallLevel(index);
        break;
      }
      case 'redball-start':
        this.startRedBall();
        break;
      case 'redball-pause':
      case 'redball-resume':
        this.toggleRedBallPause();
        break;
      case 'redball-again':
        this.restartRedBall();
        break;
      case 'redball-next':
        this.startRedBallLevel(this.redBallLevelIndex + 1);
        break;
      case 'redball-levels':
        this.clearRun();
        this.sfx.click();
        this.show('redball-levels');
        break;
      case 'redball-home':
        this.sfx.click();
        this.show('home');
        break;
      case 'select-profile': {
        const id = target.dataset.id;
        if (id) this.switchProfile(id);
        break;
      }
      case 'new-child-avatar': {
        const avatar = target.dataset.avatar;
        if (avatar && PROFILE_AVATARS.includes(avatar)) {
          this.newChildAvatar = avatar;
          this.render();
        }
        break;
      }
      case 'add-child':
        this.addChild();
        break;
      case 'rename-child': {
        const id = target.dataset.id;
        if (id) this.startRenameChild(id);
        break;
      }
      case 'save-child-name':
        this.saveChildName();
        break;
      case 'cancel-child-name':
        this.cancelRenameChild();
        break;
      case 'delete-child': {
        const id = target.dataset.id;
        if (id) this.deleteChild(id);
        break;
      }
      case 'intro-done':
        this.settings.seenIntro = true;
        this.persistProgress();
        this.closeIntro();
        break;
      case 'settings':
        this.clearRun();
        this.resetParentProgressState();
        this.show('settings');
        break;
      case 'parent-child': {
        const id = target.dataset.id;
        if (id) this.openParentChild(id);
        break;
      }
      case 'home':
      case 'back':
        this.clearRun();
        this.show('home');
        break;
      case 'set-mode': {
        const mode = target.dataset.mode as Mode | undefined;
        if (!mode || !(mode in LEVEL_GROUPS)) return;
        this.clearRun();
        this.mode = mode;
        this.currentLevelIndex = firstUnfinishedIndex(
          levelsFor(mode),
          this.progress,
        );
        this.show('levels');
        break;
      }
      case 'start-level': {
        const index = Number(target.dataset.level);
        const levels = this.levels;
        if (!Number.isInteger(index) || !levels[index]) return;
        if (
          !this.settings.debugMode &&
          !isLevelUnlocked(index, levels, this.progress)
        ) {
          this.sfx.blocked();
          target.classList.remove('is-shake');
          void target.offsetWidth;
          target.classList.add('is-shake');
          window.setTimeout(() => target.classList.remove('is-shake'), 460);
          return;
        }
        this.clearRun();
        this.startLevel(this.mode, index);
        break;
      }
      case 'hint':
        this.useHint();
        break;
      case 'bonus-shuffle':
        this.useShuffleBonus();
        break;
      case 'bonus-return':
        this.useReturnBonus();
        break;
      case 'sound':
        this.setSound(!this.settings.sound);
        break;
      case 'say-done':
        this.closeSayGate(
          this.settings.praiseEveryPair &&
            this.game?.status !== 'won',
        );
        break;
      case 'say-replay':
        if (this.sayToken) {
          void this.voice.speakSequence(
            this.sayToken,
            this.speechKind(this.sayToken),
            this.sayHint ?? pickWordHint(this.sayToken),
          );
        }
        break;
      case 'voice-preview': {
        const token = target.dataset.token ?? 'А';
        const kind = (target.dataset.kind as SpeechKind | undefined) ?? 'letter';
        void this.voice.speakSequence(token, kind, pickWordHint(token));
        break;
      }
      case 'praise-preview':
        void this.voice.playPraise(
          this.settings.praiseText,
          this.settings.praiseAudio,
        );
        break;
      case 'praise-preset': {
        const text = target.dataset.text ?? 'Молодец!';
        this.settings.praiseText = text;
        this.persistProgress();
        const field = this.root.querySelector<HTMLInputElement>(
          '[data-setting="praiseText"]',
        );
        if (field) field.value = text;
        void this.voice.playPraise(text, this.settings.praiseAudio);
        break;
      }
      case 'praise-record':
        void this.togglePraiseRecording();
        break;
      case 'praise-clear':
        this.settings.praiseAudio = null;
        this.persistProgress();
        this.render();
        this.showToast('Запись поощрения удалена');
        break;
      case 'force-update':
        void this.forceUpdate();
        break;
      case 'fullscreen':
        void this.toggleFullscreen();
        break;
      case 'mini-pop':
        this.handleMiniPop(target);
        break;
      case 'mini-memory':
        this.handleMiniMemory(target);
        break;
      case 'mini-path':
        this.handleMiniPath(target);
        break;
      case 'mini-odd':
        this.handleMiniOdd(target);
        break;
      case 'mini-sort':
        this.handleMiniSort(target);
        break;
      case 'mini-done':
        this.closeMiniGame();
        break;
      case 'replay':
        this.startLevel(this.mode, this.currentLevelIndex);
        break;
      case 'next': {
        const next = this.currentLevelIndex + 1;
        if (next < this.levels.length) this.startLevel(this.mode, next);
        else this.show('levels');
        break;
      }
      case 'reset':
        this.handleReset();
        break;
      case 'parent-filter': {
        const filter = target.dataset.filter as LetterFilter | undefined;
        if (
          !filter ||
          (filter !== 'all' && !LETTER_STATUS_ORDER.includes(filter))
        ) {
          return;
        }
        this.parentFilter = filter;
        this.parentLetter = null;
        this.sfx.select();
        this.render();
        break;
      }
      case 'parent-letter': {
        const letter = target.dataset.letter;
        if (!letter) break;
        this.parentLetter = this.parentLetter === letter ? null : letter;
        this.sfx.select();
        this.render();
        window.setTimeout(() => {
          this.root
            .querySelector<HTMLElement>('.parent-letter-detail')
            ?.scrollIntoView({ block: 'nearest' });
        }, 30);
        break;
      }
      case 'parent-letter-close':
        this.parentLetter = null;
        this.sfx.click();
        this.render();
        break;
      case 'parent-pane': {
        const pane = target.dataset.pane;
        if (
          pane === 'children' ||
          pane === 'sound' ||
          pane === 'praise' ||
          pane === 'games' ||
          pane === 'app'
        ) {
          this.parentPane = pane;
          this.sfx.select();
          this.render();
          window.setTimeout(() => {
            this.root
              .querySelector<HTMLElement>('.settings-nav-item.is-active')
              ?.scrollIntoView({ block: 'nearest', inline: 'center' });
          }, 20);
        }
        break;
      }
      default:
        break;
    }
  };

  private onWordDragStart = (event: DragEvent): void => {
    const target = (event.target as HTMLElement | null)?.closest(
      '.word-game-letter',
    ) as HTMLElement | null;
    if (this.screen !== 'words' || !target || !event.dataTransfer) return;
    event.dataTransfer.setData('text/plain', target.dataset.letter ?? '');
    event.dataTransfer.effectAllowed = 'copy';
  };

  private onWordDragOver = (event: DragEvent): void => {
    if (this.screen === 'words' && (event.target as HTMLElement | null)?.closest('.word-game-slot')) {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    }
  };

  private onWordDrop = (event: DragEvent): void => {
    const target = (event.target as HTMLElement | null)?.closest('.word-game-slot');
    if (this.screen !== 'words' || !target || !event.dataTransfer) return;
    event.preventDefault();
    this.answerWordLetter(event.dataTransfer.getData('text/plain'));
  };


  private onChange = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;

    if ('dotsImport' in input.dataset) {
      const file = input.files?.[0];
      input.value = '';
      if (file) void this.importDotsFile(file);
      return;
    }

    if (input.type !== 'checkbox') return;

    if (input.dataset.setting === 'sound') {
      this.setSound(input.checked);
      return;
    }

    if (input.dataset.setting === 'voice') {
      this.setVoice(input.checked);
      return;
    }

    if (input.dataset.setting === 'askRepeat') {
      this.settings.askRepeat = input.checked;
      this.persistProgress();
      this.sfx.click();
      return;
    }

    if (input.dataset.setting === 'praiseEveryPair') {
      this.settings.praiseEveryPair = input.checked;
      this.persistProgress();
      this.sfx.click();
      return;
    }

    if (input.dataset.setting === 'strictMode') {
      this.settings.strictMode = input.checked;
      this.persistProgress();
      this.sfx.click();
      this.updateLives();
      return;
    }

    if (input.dataset.setting === 'earnHintsInMahjong') {
      this.settings.earnHintsInMahjong = input.checked;
      this.persistProgress();
      this.sfx.click();
      return;
    }

    if (input.dataset.setting === 'redBallEnabled') {
      this.settings.redBallEnabled = input.checked;
      this.persistProgress();
      this.sfx.click();
      return;
    }

    if (input.dataset.setting === 'debugMode') {
      this.settings.debugMode = input.checked;
      this.persistProgress();
      this.sfx.click();
      return;
    }

    if (input.dataset.setting === 'alphabetHints') {
      this.settings.alphabetHints = input.checked;
      this.persistProgress();
      this.sfx.click();
      return;
    }

    if (input.dataset.setting === 'alphabetOrderNumbers') {
      this.settings.alphabetOrderNumbers = input.checked;
      this.persistProgress();
      this.sfx.click();
    }
  };

  private onInput = (event: Event): void => {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;

    if (input.dataset.setting === 'voiceRate') {
      const rate = Math.min(1.15, Math.max(0.7, Number(input.value) || 0.9));
      this.settings.voiceRate = rate;
      this.voice.setRate(rate);
      this.persistProgress();
      const output = this.root.querySelector<HTMLElement>('[data-voice-rate]');
      if (output) output.textContent = `${rate.toFixed(2)}×`;
      return;
    }

    if (input.dataset.setting === 'newChildName') {
      this.newChildName = input.value.slice(0, 20);
      return;
    }

    if (input.dataset.setting === 'renameChildName') {
      this.renameChildName = input.value.slice(0, 20);
      return;
    }

    if (input.dataset.setting === 'praiseText') {
      this.settings.praiseText = input.value.slice(0, 80);
      this.persistProgress();
    }
  };

  private isFullscreen(): boolean {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
  }

  private syncFullscreenButtons = (): void => {
    const fullscreen = this.isFullscreen();
    const element = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: unknown;
    };
    const supported = Boolean(
      document.fullscreenEnabled || element.webkitRequestFullscreen,
    );

    this.root
      .querySelectorAll<HTMLElement>('[data-action="fullscreen"]')
      .forEach((button) => {
        button.hidden = !supported;
        button.innerHTML = fullscreen ? icon('compress') : icon('expand');
        button.setAttribute(
          'aria-label',
          fullscreen ? 'Выйти из полного экрана' : 'Во весь экран',
        );
        button.setAttribute(
          'title',
          fullscreen ? 'Выйти из полного экрана' : 'Во весь экран',
        );
      });
  };

  private async toggleFullscreen(): Promise<void> {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const element = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    try {
      if (this.isFullscreen()) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } else if (element.requestFullscreen) {
        await element.requestFullscreen();
      } else {
        await element.webkitRequestFullscreen?.();
      }
    } catch {
      this.showToast('Полный экран недоступен в этом браузере');
    }
    this.syncFullscreenButtons();
  }

  private show(screen: Screen): void {
    if (screen !== 'settings') {
      this.renameChildId = null;
      this.renameChildName = '';
      this.resetParentProgressState();
    }
    this.screen = screen;
    window.scrollTo(0, 0);
    this.render();
  }

  private resetParentProgressState(): void {
    this.parentFilter = 'all';
    this.parentLetter = null;
    this.parentPane = 'children';
    if (this.resetArmed) {
      this.resetArmed = false;
      window.clearTimeout(this.resetTimer);
    }
  }

  private scrollToCurrentLevel(): void {
    if (this.screen !== 'levels') return;
    const card = this.root.querySelector<HTMLElement>('.level-card.is-current');
    if (!card) return;
    window.setTimeout(() => {
      if (this.screen === 'levels') {
        card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }, 90);
  }

  private startLevel(mode: Mode, index: number): void {
    this.clearRun();
    const levels = levelsFor(mode);
    const level = levels[index];
    if (!level) return;
    if (
      !this.settings.debugMode &&
      index > 0 &&
      !isLevelUnlocked(index, levels, this.progress)
    ) {
      return;
    }
    this.mode = mode;
    this.currentLevelIndex = index;
    this.progress.lastMahjongLevel = { mode, index };
    this.persistProgress();
    this.screen = 'game';
    window.scrollTo(0, 0);
    this.render();
  }

  private render(): void {
    if (this.recording && this.screen !== 'settings') {
      this.stopPraiseRecording();
    }
    this.destroyBoard();
    this.root.innerHTML = '';

    switch (this.screen) {
      case 'home':
        if (
          this.homeOpen === null ||
          (this.homeOpen === 'ball' &&
            !this.settings.redBallEnabled)
        ) {
          this.homeOpen = defaultHomeOpen(this.progress);
        }
        this.root.innerHTML = this.homeTemplate();
        break;
      case 'levels':
        this.root.innerHTML = this.levelsTemplate();
        this.scrollToCurrentLevel();
        break;
      case 'settings':
        this.root.innerHTML = this.settingsTemplate();
        break;
      case 'parent-child':
        this.root.innerHTML = this.parentChildTemplate();
        break;
      case 'rules':
        this.root.innerHTML = this.rulesTemplate();
        break;
      case 'run':
        this.root.innerHTML = this.runTemplate();
        break;
      case 'alphabet':
        if (this.alphabetPictures.size === 0) this.prepareAlphabet();
        this.root.innerHTML = this.alphabetTemplate();
        break;
      case 'mahjong':
        this.root.innerHTML = this.mahjongTemplate();
        break;
      case 'order':
        this.root.innerHTML = this.orderLevelsTemplate();
        break;
      case 'order-game':
        this.renderOrderGame();
        break;
      case 'dots':
        this.root.innerHTML = this.dotsHubTemplate();
        break;
      case 'dots-game':
        this.root.innerHTML = this.dotsGameTemplate();
        break;
      case 'dots-editor':
        this.root.innerHTML = this.dotsEditorTemplate();
        break;
      case 'profiles':
        this.root.innerHTML = this.profilesTemplate();
        break;
      case 'game':
        this.renderGame();
        break;
      case 'redball':
        this.renderRedBall();
        break;
      case 'redball-levels':
        this.root.innerHTML = this.redBallLevelsTemplate();
        break;
      case 'words':
        this.root.innerHTML = this.wordsTemplate();
        break;
    }
    this.syncFullscreenButtons();
  }

  private destroyBoard(): void {
    this.clearAlphabetTimers();
    this.closeAlphabetCard();
    this.closeIntro();
    this.closeSayGate(false);
    this.clearMiniGame();
    this.board?.destroy();
    this.board = null;
    this.game = null;
    this.redBall?.destroy();
    this.redBall = null;
    if (new URLSearchParams(window.location.search).has('qa')) {
      delete (window as unknown as { __redball?: RedBallGame }).__redball;
    }
  }

  private openRedBallLevels(): void {
    if (!this.settings.redBallEnabled) {
      this.sfx.blocked();
      this.showToast('Игра-награда выключена в «Родителям»');
      return;
    }
    this.clearRun();
    this.sfx.select();
    this.show('redball-levels');
  }

  private chargeRedBall(): boolean {
    // Отладка — вход бесплатный, сердечки всегда полные.
    if (this.settings.debugMode) {
      this.progress.redBallHearts = 3;
      return true;
    }
    // Пока есть сердечки, уровни открываются бесплатно — монетки покупают только
    // новый набор жизней, когда предыдущий закончился.
    if (this.progress.redBallHearts > 0) return true;
    if (this.progress.coins < RED_BALL_COINS) {
      this.sfx.blocked();
      this.showToast(
        `Нужно ${RED_BALL_COINS} монеток, чтобы купить 3 сердечка. Заработай их в играх`,
      );
      return false;
    }
    const next = spendCoins(this.profiles, RED_BALL_COINS);
    if (!next) return false;
    this.profiles = next;
    this.activeChild = activeProfile(next);
    this.progress = this.activeChild.progress;
    this.progress.redBallHearts = 3;
    saveProfiles(next);
    return true;
  }

  private startRedBallLevel(index: number): void {
    if (!this.settings.redBallEnabled) {
      this.sfx.blocked();
      this.showToast('Игра-награда выключена в «Родителям»');
      return;
    }
    const level = RED_BALL_LEVELS[index];
    if (!level) return;
    if (!redBallUnlocked(index, RED_BALL_LEVELS, this.progress)) {
      this.sfx.blocked();
      this.showToast('Сначала пройди предыдущий уровень');
      return;
    }
    if (!this.chargeRedBall()) return;
    this.progress.lastRedBallLevel = index;
    this.persistProgress();
    this.redBallLevelIndex = index;
    this.redBallPhase = 'ready';
    this.redBallResult = null;
    this.clearRun();
    this.sfx.select();
    window.scrollTo(0, 0);
    this.screen = 'redball';
    this.render();
  }

  private startRedBall(): void {
    if (!this.redBall) return;
    this.redBall.unlockSound();
    if (this.redBallHud.paused) this.redBall.togglePause();
    this.redBallPhase = 'playing';
    this.updateRedBallOverlay();
  }

  private toggleRedBallPause(): void {
    if (
      !this.redBall ||
      this.redBallPhase === 'ready' ||
      this.redBallPhase === 'done' ||
      this.redBallPhase === 'over'
    ) {
      return;
    }
    this.redBall.unlockSound();
    this.redBall.togglePause();
    this.redBallPhase = this.redBallHud.paused ? 'paused' : 'playing';
    this.updateRedBallOverlay();
  }

  private restartRedBall(): void {
    if (!this.redBall || this.redBallPhase === 'over') return;
    this.redBall.unlockSound();
    this.redBall.restart();
    this.redBallPhase = 'playing';
    this.redBallResult = null;
    this.updateRedBallOverlay();
  }

  private finishRedBall(stars: number, total: number, time: number): void {
    const level = RED_BALL_LEVELS[this.redBallLevelIndex];
    if (level) {
      this.progress = recordRedBallWin(this.progress, level.id, stars);
      this.persistProgress();
    }
    this.redBallPhase = 'done';
    this.redBallResult = { stars, total, time };
    this.updateRedBallOverlay();
  }

  private gameOverRedBall(): void {
    this.redBallPhase = 'over';
    this.updateRedBallOverlay();
  }

  private applyRedBallHud(hud: RedBallHud): void {
    this.redBallHud = hud;
    if (this.progress.redBallHearts !== hud.hearts) {
      this.progress.redBallHearts = hud.hearts;
      this.persistProgress();
    }
    const hearts = this.root.querySelector<HTMLElement>('#rb-hearts');
    if (hearts) {
      hearts.innerHTML = [0, 1, 2]
        .map(
          (index) =>
            `<span class="rb-heart ${index < hud.hearts ? 'is-full' : ''}">${icon('heart')}</span>`,
        )
        .join('');
    }
    const stars = this.root.querySelector<HTMLElement>('#rb-stars');
    if (stars) {
      stars.innerHTML = `${icon('star')} <span>${hud.stars}/${hud.totalStars}</span>`;
    }
    if (
      this.redBallPhase === 'ready' ||
      this.redBallPhase === 'done' ||
      this.redBallPhase === 'over'
    ) {
      return;
    }
    this.redBallPhase = hud.paused ? 'paused' : 'playing';
    this.updateRedBallOverlay();
  }

  private updateRedBallOverlay(): void {
    const overlay = this.root.querySelector<HTMLElement>('#rb-overlay');
    if (!overlay) return;
    if (this.redBallPhase === 'playing') {
      overlay.classList.add('is-hidden');
      overlay.innerHTML = '';
      return;
    }
    overlay.classList.remove('is-hidden');
    const level = RED_BALL_LEVELS[this.redBallLevelIndex];
    const nextLevel = RED_BALL_LEVELS[this.redBallLevelIndex + 1];
    const hearts = this.progress.redBallHearts;
    const free = this.settings.debugMode;
    const number = this.redBallLevelIndex + 1;

    if (this.redBallPhase === 'ready' && level) {
      overlay.innerHTML = `
        <div class="rb-card">
          <p class="rb-kicker">уровень ${number} из ${RED_BALL_LEVEL_COUNT}</p>
          <h2>${this.escapeHtml(level.name)}</h2>
          <p class="rb-text">Катись, прыгай и собери все звёзды. Управление: ◀ ▶ и ▲, на планшете — кнопки внизу.</p>
          <p class="rb-note">${
            free
              ? 'Режим отладки: вход бесплатно.'
              : `У тебя ${hearts} из 3 сердечек. Они переходят на следующие уровни.`
          }</p>
          <div class="rb-card-actions">
            <button type="button" class="rb-primary" data-action="redball-start">Поехали</button>
            <button type="button" class="rb-secondary" data-action="redball-levels">К уровням</button>
          </div>
        </div>
      `;
      return;
    }

    if (this.redBallPhase === 'paused') {
      overlay.innerHTML = `
        <div class="rb-card">
          <p class="rb-kicker">пауза</p>
          <h2>Отдохнём?</h2>
          <p class="rb-text">Заново можно начать с текущими сердечками — они не пополнятся.</p>
          <div class="rb-card-actions">
            <button type="button" class="rb-primary" data-action="redball-resume">Продолжить</button>
            <button type="button" class="rb-secondary" data-action="redball-again">Заново</button>
            <button type="button" class="rb-secondary" data-action="redball-levels">К уровням</button>
          </div>
        </div>
      `;
      return;
    }

    if (this.redBallPhase === 'over') {
      overlay.innerHTML = `
        <div class="rb-card">
          <p class="rb-kicker">жизни кончились</p>
          <h2>Не получилось</h2>
          <p class="rb-text">Сердечки шарика закончились. Заработай ${RED_BALL_COINS} монеток в играх, чтобы купить 3 новые сердечка и попробовать снова.</p>
          <div class="rb-card-actions">
            <button type="button" class="rb-primary" data-action="redball-home">Домой</button>
            <button type="button" class="rb-secondary" data-action="redball-levels">К уровням</button>
          </div>
        </div>
      `;
      return;
    }

    const result = this.redBallResult;
    if (!result) {
      overlay.innerHTML = '';
      return;
    }
    const filled = '★'.repeat(result.stars);
    const empty = '☆'.repeat(Math.max(0, 3 - result.stars));
    overlay.innerHTML = `
      <div class="rb-card">
        <p class="rb-kicker">уровень ${number} пройден</p>
        <h2>${result.stars === 3 ? 'Все звёзды!' : 'Молодец!'}</h2>
        <div class="rb-result-stars" aria-label="${result.stars} из 3 звёзд">${filled}<span>${empty}</span></div>
        <p class="rb-text">Собрано ${this.redBallHud.stars} из ${result.total} звёзд · ${result.time
          .toFixed(1)
          .replace('.', ',')} с</p>
        <p class="rb-note">${
          nextLevel
            ? free
              ? 'Следующий уровень бесплатно (отладка).'
              : `Следующий уровень — бесплатно, у тебя ${hearts} сердечка.`
            : 'Это был последний уровень.'
        }</p>
        <div class="rb-card-actions">
          ${
            nextLevel
              ? '<button type="button" class="rb-primary" data-action="redball-next">Дальше</button>'
              : ''
          }
          <button type="button" class="rb-secondary" data-action="redball-levels">К уровням</button>
        </div>
      </div>
    `;
  }

  private onRedBallPointerDown = (event: PointerEvent): void => {
    const target = (event.target as HTMLElement | null)?.closest(
      '[data-touch]',
    ) as HTMLElement | null;
    if (!target || !this.redBall) return;
    const control = target.dataset.touch;
    if (control !== 'left' && control !== 'right' && control !== 'jump') return;
    event.preventDefault();
    target.classList.add('is-pressed');
    this.redBall.setTouch(control, true);
  };

  private releaseRedBallTouch = (): void => {
    this.redBall?.setTouch('left', false);
    this.redBall?.setTouch('right', false);
    this.redBall?.setTouch('jump', false);
    this.root
      .querySelectorAll<HTMLElement>('[data-touch].is-pressed')
      .forEach((element) => element.classList.remove('is-pressed'));
  };

  private redBallLevelsTemplate(): string {
    const free = this.settings.debugMode;
    const best = totalRedBallStars(RED_BALL_LEVELS, this.progress);
    const cards = RED_BALL_LEVELS.map((level, index) => {
      const unlocked = redBallUnlocked(index, RED_BALL_LEVELS, this.progress);
      const stars = this.progress.redball[level.id] ?? 0;
      const marks = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
      return `
        <button type="button" class="rb-level-card ${
          unlocked ? '' : 'is-locked'
        } ${stars > 0 ? 'is-done' : ''}" data-action="redball-level" data-index="${index}" ${
          unlocked ? '' : 'disabled'
        } aria-label="Уровень ${index + 1}: ${this.escapeHtml(level.name)}${
          unlocked ? '' : ', закрыт'
        }">
          <span class="rb-level-top">
            <span class="rb-level-num">${index + 1}</span>
            <span class="rb-level-marks">${
              unlocked ? marks : icon('lock')
            }</span>
          </span>
          <span class="rb-level-name">${this.escapeHtml(level.name)}</span>
        </button>
      `;
    }).join('');

    return `
      <section class="screen redball-levels-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Домой">${icon('home')}</button>
          <div class="topbar-title">
            <h2>Красный шарик</h2>
            <span>${RED_BALL_LEVEL_COUNT} уровней · ${best} из ${
              RED_BALL_LEVEL_COUNT * 3
            } звёзд</span>
          </div>
          ${this.walletPill()}
        </header>
        <p class="rb-levels-note">${
          free
            ? 'Режим отладки: все уровни открыты, вход бесплатный.'
            : `5 🪙 = 3 сердечка (жизни). Пока есть сердечки, уровни открываются без новой оплаты.`
        }</p>
        <div class="rb-levels-grid">${cards}</div>
        <p class="screen-note">Проходи уровень, собирай звёзды и открывай следующий. Прогресс сохраняется у каждого ребёнка.</p>
      </section>
    `;
  }

  private redBallTemplate(level: RedBallLevel): string {
    return `
      <section class="screen redball-screen">
        <canvas id="redball-canvas" aria-label="Красный шарик: ${this.escapeHtml(
          level.name,
        )}"></canvas>
        <div class="rb-hud">
          <button type="button" class="rb-hud-btn" data-action="redball-levels" aria-label="К уровням">${icon('home')}</button>
          <div class="rb-hearts" id="rb-hearts"></div>
          <div class="rb-stars" id="rb-stars">${icon('star')} <span>0/${
            level.stars.length
          }</span></div>
          <span class="rb-spacer"></span>
          <button type="button" class="rb-hud-btn" data-action="redball-pause" aria-label="Пауза">❚❚</button>
          <button type="button" class="rb-hud-btn" data-action="fullscreen" aria-label="Во весь экран">${icon('expand')}</button>
        </div>
        <div class="rb-controls">
          <div class="rb-move">
            <button type="button" class="rb-touch-btn" data-touch="left" aria-label="Влево">◀</button>
            <button type="button" class="rb-touch-btn" data-touch="right" aria-label="Вправо">▶</button>
          </div>
          <button type="button" class="rb-touch-btn rb-jump-btn" data-touch="jump" aria-label="Прыжок">▲</button>
        </div>
        <div class="rb-overlay" id="rb-overlay"></div>
      </section>
    `;
  }

  private renderRedBall(): void {
    if (!this.settings.redBallEnabled) {
      this.screen = 'home';
      this.render();
      return;
    }
    const level = RED_BALL_LEVELS[this.redBallLevelIndex];
    if (!level) {
      this.screen = 'redball-levels';
      this.render();
      return;
    }
    this.root.innerHTML = this.redBallTemplate(level);
    const canvas = this.root.querySelector<HTMLCanvasElement>('#redball-canvas');
    if (!canvas) return;
    try {
      this.redBall = new RedBallGame(
        canvas,
        level,
        {
          onHud: (hud) => this.applyRedBallHud(hud),
          onFinish: (stars, total, time) =>
            this.finishRedBall(stars, total, time),
          onGameOver: () => this.gameOverRedBall(),
        },
        this.settings.sound,
        this.progress.redBallHearts,
      );
    } catch (error) {
      console.error('Не удалось запустить «Красный шарик»', error);
      this.screen = 'redball-levels';
      this.render();
      return;
    }
    if (new URLSearchParams(window.location.search).has('qa')) {
      (window as unknown as { __redball?: RedBallGame }).__redball = this.redBall;
    }
    this.redBallPhase = 'ready';
    this.redBall.togglePause();
    this.updateRedBallOverlay();
  }

  private renderGame(): void {
    if (this.run && !this.runLevel) {
      this.clearRun();
    }
    const level = this.run ? this.runLevel : this.levels[this.currentLevelIndex];
    if (!level) {
      this.screen = 'home';
      this.root.innerHTML = this.homeTemplate();
      return;
    }

    let game: Game;
    try {
      game = new Game(level);
    } catch (error) {
      console.error('Не удалось собрать поле', error);
      this.screen = 'home';
      this.root.innerHTML = this.homeTemplate();
      return;
    }

    this.game = game;
    this.livesLost = this.run ? 3 - this.run.hearts : 0;
    this.root.innerHTML = this.gameTemplate(level);

    const boardEl = this.root.querySelector<HTMLElement>('#board');
    const trayEl = this.root.querySelector<HTMLElement>('#tray');
    if (!boardEl || !trayEl) return;

    this.board = new BoardView(boardEl, trayEl, game, {
      sound: (name) => this.playSound(name),
      onMatch: (pair) => this.afterMatch(pair),
      onMiss: () => this.handleMiss(),
      onReshuffle: () => this.showToast('Нет ходов — кубики перемешались'),
      onWin: () => this.finishLevel(),
      onProgress: () => this.updateMeter(),
    });
    this.board.mount();
    this.updateMeter();
    this.updateLives();
    this.updateHintCount();
    this.updateBonusCounts();
    if (!this.settings.seenIntro) {
      window.setTimeout(() => this.showIntro(), 120);
    }
  }

  /** После пары: произнести букву/слог и, если включено, попросить повторить. */
  private async afterMatch(pair: [Tile, Tile]): Promise<void> {
    const token = pair[0].letter;
    const pairEvidence = mahjongPairEvidence(token, pair[0].face, pair[1].face);
    if (pairEvidence) {
      this.progress = {
        ...this.progress,
        learning: recordLearningEvidence(this.progress.learning, {
          ...pairEvidence,
          source: 'mahjong',
          occurredAt: new Date().toISOString(),
        }),
      };
      this.persistProgress();
      }
    const kind = this.speechKind(token);
    const hint = pickWordHint(token);

    if (this.settings.askRepeat) {
      await this.showSayGate(token, kind, hint);
      return;
    }

    if (this.settings.voice) {
      void this.voice.speakSequence(token, kind, hint).then(() => {
        if (this.settings.praiseEveryPair) {
          void this.voice.playPraise(
            this.settings.praiseText,
            this.settings.praiseAudio,
          );
        }
      });
    } else if (this.settings.praiseEveryPair) {
      void this.voice.playPraise(
        this.settings.praiseText,
        this.settings.praiseAudio,
      );
    }
  }

  private speechKind(token: string): SpeechKind {
    if (token.length === 1) return 'letter';
    if (token.length > 2) return 'word';
    return 'syllable';
  }

  private showSayGate(
    token: string,
    kind: SpeechKind,
    hint?: WordHint,
  ): Promise<void> {
    this.closeSayGate(false);
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return Promise.resolve();

    this.sayToken = token;
    this.sayHint = hint ?? null;
    const display = token;
    const isWordToken = token.length >= 3 && Boolean(hint);
    const wordBlock =
      hint && !isWordToken
        ? `<div class="say-word">${this.wordMarkup(hint)}</div>`
        : '';
    const bigBlock = isWordToken && hint
      ? `<div class="say-token is-word">${this.wordMarkup(hint)}</div>`
      : `<div class="say-token${token.length > 2 ? ' is-long' : ''}" style="--accent:${letterAccent(
          token,
        )}">${display}</div>`;
    const note = isWordToken && hint
      ? `Скажи: ${hint.word}`
      : `Скажи: ${token}${hint ? ` — ${hint.word}` : ''}`;

    return new Promise((resolve) => {
      this.sayResolve = resolve;
      screen.insertAdjacentHTML(
        'beforeend',
        `
        <div class="say-gate" data-say-gate role="dialog" aria-modal="true" aria-label="Повтори">
          <div class="say-card" style="--accent:${letterAccent(token)}">
            <span class="say-kicker">Повтори</span>
            ${bigBlock}
            ${wordBlock}
            <div class="say-actions">
              <button type="button" class="say-listen" data-action="say-replay" aria-label="Послушать ещё раз" title="Послушать ещё раз">${icon('sound')}</button>
              <button type="button" class="say-done" data-action="say-done" disabled aria-label="Я сказал" title="Я сказал">${icon('check')}<span>Я сказал</span></button>
            </div>
            <p class="say-note">${note}</p>
          </div>
        </div>
        `,
      );

      const gate = screen.querySelector<HTMLElement>('[data-say-gate]');
      if (!gate) {
        resolve();
        return;
      }

      const done = gate.querySelector<HTMLButtonElement>('[data-action="say-done"]');
      const spoken = this.settings.voice
        ? this.voice.speakSequence(token, kind, hint)
        : Promise.resolve();
      const minimum = new Promise<void>((r) => window.setTimeout(r, 750));

      void Promise.all([spoken, minimum]).then(() => {
        if (done && !this.sayToken) return;
        if (done) {
          done.disabled = false;
          done.focus();
        }
      });
    });
  }

  private wordMarkup(hint: WordHint): string {
    const before = this.escapeHtml(hint.word.slice(0, hint.start));
    const mark = this.escapeHtml(
      hint.word.slice(hint.start, hint.start + hint.length),
    );
    const after = this.escapeHtml(
      hint.word.slice(hint.start + hint.length),
    );
    return `${before}<span class="word-mark">${mark}</span>${after}`;
  }

  private closeSayGate(praise = false): void {
    const resolve = this.sayResolve;
    this.sayResolve = null;
    this.sayToken = null;
    this.sayHint = null;
    this.root.querySelector('[data-say-gate]')?.remove();
    if (praise) {
      void this.voice.playPraise(
        this.settings.praiseText,
        this.settings.praiseAudio,
      );
    }
    resolve?.();
  }

  private finishLevel(): void {
    if (!this.game) return;
    if (this.run) {
      this.finishRunField();
      return;
    }
    if (this.root.querySelector('[data-overlay]')) return;
    if (this.root.querySelector('[data-mini]')) return;

    const stars = this.game.stars(this.settings.strictMode);
    const level = this.game.level;
    const previous = this.progress.completed[level.id] ?? 0;
    const reward = this.settings.earnHintsInMahjong
      ? hintReward(previous, stars)
      : 0;
    const points = 0;
    this.progress = recordWin(this.progress, level.id, stars);
    if (
      this.mode === 'reading' &&
      (level.faceMode === 'mixed' || level.faceMode === 'word-picture')
    ) {
      this.announceCoins(this.awardEconStars(stars));
    }
    const added = addHints(this.progress, reward);
    this.persistProgress();
    this.sfx.win();
    void this.voice.playPraise(
      this.settings.praiseText,
      this.settings.praiseAudio,
    );
    this.updateHintCount();

    if (this.mode === 'reading' && (this.currentLevelIndex + 1) % 5 === 0) {
      this.showMiniGame(level, stars, added, points);
    } else {
      this.showWinOverlay(level, stars, added, points);
    }
  }

  private finishRunField(): void {
    if (!this.game || !this.run || !this.runLevel) return;
    if (
      this.root.querySelector(
        '[data-run-field],[data-run-done],[data-run-fail]',
      )
    ) {
      return;
    }

    const level = this.runLevel;
    const stars = endlessFieldStars(this.game.misses, this.game.hintsUsed);
    const floors = floorsOf(level.layoutId);
    const score = endlessFieldScore(
      this.game.totalPairs,
      this.game.misses,
      this.game.hintsUsed,
      floors,
      DIFFICULTIES[this.run.difficulty].scoreMultiplier,
    );
    this.run.score += score;
    let bonus: string | undefined;
    if (this.settings.earnHintsInMahjong) {
      this.run.hints = Math.min(MAX_HINTS, this.run.hints + stars);
      if (stars === 3) {
        const types = ['hint', 'returnTile', 'shuffle'] as const;
        const type = types[Math.floor(Math.random() * types.length)];
        if (type === 'hint') {
          this.run.hints = Math.min(MAX_HINTS, this.run.hints + 1);
          bonus = 'Подсказка';
        } else if (type === 'returnTile') {
          this.run.bonuses.returnTile = Math.min(
            3,
            this.run.bonuses.returnTile + 1,
          );
          bonus = 'Вернуть из домика';
        } else {
          this.run.bonuses.shuffle = Math.min(
            3,
            this.run.bonuses.shuffle + 1,
          );
          bonus = 'Перемешать';
        }
      }
    }
    this.runLast = { score, stars, bonus };
    this.announceCoins(this.awardEconStars(stars));
    this.persistProgress();
    this.updateHintCount();
    this.updateBonusCounts();
    this.sfx.win();

    if (this.run.field + 1 >= this.run.totalFields) {
      this.showRunDone();
    } else {
      this.showRunField();
    }
  }

  private showRunField(): void {
    if (!this.run || !this.runLast || !this.runLevel) return;
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;
    const { score, stars, bonus } = this.runLast;
    const pairs = this.runLevel.letters.length;

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="overlay" data-run-field role="dialog" aria-modal="true" aria-label="Поле пройдено">
        <div class="win-card">
          <div class="win-badge">${icon('flag')}</div>
          <div class="win-stars">${this.starsMarkup(stars)}</div>
          <h2>Поле пройдено!</h2>
          <p>${this.runLevel.name} · ${pairs} пар</p>
          <p class="win-reward">${icon('star')} +${score} очков</p>
          <p class="run-summary">Сердца: ${this.run.hearts} · Подсказки: ${this.run.hints}</p>
          ${bonus ? `<p class="run-summary">Бонус: ${bonus}</p>` : ''}
          <div class="win-actions">
            <button type="button" class="round-btn primary" data-action="run-next" aria-label="Дальше" title="Дальше">${icon('next')}</button>
            <button type="button" class="round-btn" data-action="run-menu" aria-label="К сложности" title="К сложности">${icon('grid')}</button>
            <button type="button" class="round-btn" data-action="home" aria-label="Домой" title="Домой">${icon('home')}</button>
          </div>
        </div>
      </div>
      `,
    );
    const overlay = screen.querySelector<HTMLElement>('[data-run-field]');
    if (overlay) this.spawnConfetti(overlay, 12 * stars);
    window.setTimeout(() => {
      screen.querySelector<HTMLButtonElement>('[data-run-field] button')?.focus();
    }, 80);
  }

  private showRunDone(): void {
    if (!this.run) return;
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;
    const config = DIFFICULTIES[this.run.difficulty];
    const fieldsWord = this.run.totalFields < 5 ? 'поля' : 'полей';

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="overlay" data-run-done role="dialog" aria-modal="true" aria-label="Забег пройден">
        <div class="win-card">
          <div class="win-badge">${icon('flag')}</div>
          <h2>Забег пройден!</h2>
          <p>${config.title} · ${this.run.totalFields} ${fieldsWord}</p>
          <p class="win-reward">${icon('star')} ${this.run.score} очков</p>
          <p class="run-summary">Сердца: ${this.run.hearts} · Подсказки: ${this.run.hints}</p>
          <div class="win-actions">
            <button type="button" class="round-btn primary" data-action="run-retry" aria-label="Ещё забег" title="Ещё забег">${icon('replay')}</button>
            <button type="button" class="round-btn" data-action="run-menu" aria-label="К сложности" title="К сложности">${icon('grid')}</button>
            <button type="button" class="round-btn" data-action="home" aria-label="Домой" title="Домой">${icon('home')}</button>
          </div>
        </div>
      </div>
      `,
    );
    const overlay = screen.querySelector<HTMLElement>('[data-run-done]');
    if (overlay) this.spawnConfetti(overlay, 36);
    void this.voice.playPraise(
      this.settings.praiseText,
      this.settings.praiseAudio,
    );
    window.setTimeout(() => {
      screen.querySelector<HTMLButtonElement>('[data-run-done] button')?.focus();
    }, 80);
  }

  private showRunFail(): void {
    if (!this.run) return;
    if (this.root.querySelector('[data-run-fail]')) return;
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;
    document.querySelectorAll('.toast').forEach((toast) => toast.remove());

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="overlay" data-run-fail role="dialog" aria-modal="true" aria-label="Забег окончен">
        <div class="win-card fail-card">
          <div class="win-badge fail-badge">${icon('heart')}</div>
          <h2>Забег окончен</h2>
          <p>Пройдено полей: ${this.run.field} из ${this.run.totalFields}</p>
          <p class="win-reward">${icon('star')} ${this.run.score} очков</p>
          <p class="fail-note">Открытые уровни и основной прогресс не сброшены.</p>
          <div class="win-actions">
            <button type="button" class="round-btn primary" data-action="run-retry" aria-label="Ещё забег" title="Ещё забег">${icon('replay')}</button>
            <button type="button" class="round-btn" data-action="run-menu" aria-label="К сложности" title="К сложности">${icon('grid')}</button>
            <button type="button" class="round-btn" data-action="home" aria-label="Домой" title="Домой">${icon('home')}</button>
          </div>
        </div>
      </div>
      `,
    );
    window.setTimeout(() => {
      screen.querySelector<HTMLButtonElement>('[data-run-fail] button')?.focus();
    }, 80);
  }

  private handleRunMiss(): void {
    if (!this.run) return;
    this.sfx.shatter();
    if (!this.settings.strictMode) {
      this.showToast('Домик заполнен без пары');
      return;
    }
    this.run.hearts = Math.max(0, this.run.hearts - 1);
    this.updateLives();
    if (this.run.hearts <= 0) {
      this.showRunFail();
    } else {
      this.showToast(`💔 Сердечко −1. Осталось: ${this.run.hearts}`);
    }
  }

  private handleMiss(): void {
    if (this.run) {
      this.handleRunMiss();
      return;
    }
    if (!this.game || !this.settings.strictMode) return;
    this.sfx.shatter();
    this.updateLives();
    const left = 3 - Math.min(3, this.game.misses);
    if (left <= 0) {
      this.showFailOverlay();
    } else {
      this.showToast(`💔 Сердечко −1. Осталось: ${left}`);
    }
  }

  private updateLives(): void {
    const lives = this.root.querySelector<HTMLElement>('#lives');
    if (!lives) return;
    if (!this.game || !this.settings.strictMode) {
      lives.innerHTML = '';
      lives.classList.add('is-hidden');
      lives.setAttribute('aria-hidden', 'true');
      this.livesLost = 0;
      return;
    }

    const lost = this.run
      ? 3 - Math.min(3, this.run.hearts)
      : Math.min(3, this.game.misses);
    const breaking = lost > this.livesLost ? 3 - lost : -1;
    lives.classList.remove('is-hidden');
    lives.setAttribute('aria-hidden', 'false');
    lives.setAttribute(
      'aria-label',
      `Осталось сердечек: ${3 - lost} из 3`,
    );
    lives.innerHTML = Array.from({ length: 3 }, (_, index) => {
      const on = index < 3 - lost;
      return `<span class="life ${on ? 'is-on' : 'is-off'}${
        index === breaking ? ' is-breaking' : ''
      }" aria-hidden="true">${icon('heart')}</span>`;
    }).join('');

    if (breaking >= 0) {
      const screen = this.root.querySelector<HTMLElement>('.game-screen');
      screen?.classList.add('is-hurt');
      window.setTimeout(() => screen?.classList.remove('is-hurt'), 520);
    }
    this.livesLost = lost;
  }

  private showIntro(): void {
    if (!this.game || this.root.querySelector('[data-intro]')) return;
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="intro-overlay" data-intro role="dialog" aria-modal="true" aria-label="Как играть">
        <div class="intro-card">
          <span class="mini-kicker">Первый раз</span>
          <h2>Как играть</h2>
          <div class="intro-row">
            <span class="intro-icon">${icon('grid')}</span>
            <p><strong>Свободный кубик</strong> яркий. Нажми на него — он уедет в домик.</p>
          </div>
          <div class="intro-row">
            <span class="intro-icon">${icon('check')}</span>
            <p><strong>Одинаковая буква</strong> в домике — это пара. Пара красиво рассыпается.</p>
          </div>
          <div class="intro-row">
            <span class="intro-icon">${icon('heart')}</span>
            <p><strong>3 сердечка.</strong> Если домик заполнится без пары, одно сгорит. На нуле — «Почти!».</p>
          </div>
          <div class="intro-row">
            <span class="intro-icon">${icon('bulb')}</span>
            <p><strong>Подсказки</strong> тратятся. Новые дают за звёзды.</p>
          </div>
          <button type="button" class="primary-btn" data-action="intro-done">Понятно, играть</button>
        </div>
      </div>
      `,
    );
    window.setTimeout(() => {
      screen.querySelector<HTMLButtonElement>('[data-intro] button')?.focus();
    }, 80);
  }

  private closeIntro(): void {
    this.root.querySelector('[data-intro]')?.remove();
  }

  private showFailOverlay(): void {
    if (this.root.querySelector('[data-fail]')) return;
    document.querySelectorAll('.toast').forEach((toast) => toast.remove());
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;

    const broken = Array.from({ length: 3 }, () =>
      `<span class="fail-heart">${icon('heart')}</span>`,
    ).join('');

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="overlay" data-fail role="dialog" aria-modal="true" aria-label="Попробуем ещё раз">
        <div class="win-card fail-card">
          <div class="fail-hearts" aria-hidden="true">${broken}</div>
          <h2>Почти!</h2>
          <p>Сердечки закончились. Не беда — попробуем ещё раз?</p>
          <p class="fail-note">Подсказки и открытые уровни сохранятся.</p>
          <div class="win-actions">
            <button type="button" class="round-btn primary" data-action="replay" aria-label="Ещё раз" title="Ещё раз">${icon('replay')}</button>
            <button type="button" class="round-btn" data-action="home" aria-label="Домой" title="Домой">${icon('home')}</button>
          </div>
        </div>
      </div>
      `,
    );
    window.setTimeout(() => {
      screen.querySelector<HTMLButtonElement>('[data-fail] button')?.focus();
    }, 120);
  }

  /** Случайный мешок: игра не повторяется в следующие два раза. */
  private nextMiniGame(): MiniGameId {
    if (this.miniBag.length === 0) {
      const fresh = MINI_GAMES.filter(
        (game) => !this.miniRecent.includes(game),
      );
      this.miniBag = seededShuffle(
        fresh.length > 0 ? fresh : MINI_GAMES,
        Math.floor(Math.random() * 1_000_000_000),
      );
    }
    const game = this.miniBag.pop() ?? MINI_GAMES[0];
    this.miniRecent.push(game);
    this.miniRecent = this.miniRecent.slice(-2);
    return game;
  }

  private showMiniGame(
    level: LevelDef,
    stars: number,
    hints = 0,
    points = 0,
  ): void {
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) {
      this.showWinOverlay(level, stars, hints, points);
      return;
    }

    const forced = new URLSearchParams(location.search).get('mini');
    this.miniGame =
      forced && (MINI_GAMES as string[]).includes(forced)
        ? (forced as MiniGameId)
        : this.nextMiniGame();
    this.pendingWin = { level, stars, hints, points };
    this.miniCollected = 0;
    this.miniDone = false;
    this.miniBusy = false;
    this.memoryOpen = [];
    this.memoryMatched = new Set();
    this.pathStep = 0;
    this.oddRound = 0;
    this.sortIndex = 0;
    this.miniTarget = this.pickMiniTokens(1)[0] ?? 'А';

    this.root.querySelector('[data-mini]')?.remove();
    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="mini-overlay" data-mini role="dialog" aria-modal="true" aria-label="Перемена">
        <div class="mini-card" data-mini-game="${this.miniGame}">
          <span class="mini-kicker">Перемена</span>
          <h2 class="mini-title">${MINI_TITLES[this.miniGame]}</h2>
          <p class="mini-hint">${MINI_HINTS[this.miniGame]}</p>
          <div class="mini-body" data-mini-body></div>
          <div class="mini-progress" data-mini-progress></div>
          <button type="button" class="mini-next" data-action="mini-done">Дальше</button>
        </div>
      </div>
      `,
    );

    this.prepareMiniGame();
    this.renderMiniBody();
    if (this.miniGame === 'bubbles') {
      void this.voice.speakToken(this.miniTarget, 'letter');
    }
    this.miniTimer = window.setTimeout(() => this.finishMiniGame(), 120000);
  }

  private prepareMiniGame(): void {
    if (this.miniGame === 'memory') {
      const pair = this.pickMiniTokens(3);
      this.memoryDeck = this.shuffleMini([...pair, ...pair]);
    }
    if (this.miniGame === 'path') {
      this.pathSequence = this.pickMiniTokens(3);
      const distractors = this.pickMiniTokens(6, this.pathSequence);
      this.pathStones = this.shuffleMini([...this.pathSequence, ...distractors]);
    }
    if (this.miniGame === 'odd') {
      const [base, other] = this.pickMiniTokens(2);
      this.oddBase = base ?? 'А';
      this.oddOther = other ?? 'О';
    }
    if (this.miniGame === 'sort') {
      const vowels = seededShuffle(SORT_VOWELS, 11).slice(0, 3);
      const consonants = seededShuffle(SORT_CONSONANTS, 23).slice(0, 3);
      this.sortQueue = seededShuffle([...vowels, ...consonants], 31);
    }
  }

  private pickMiniTokens(count: number, exclude: string[] = []): string[] {
    const source = this.game?.level.letters ?? [];
    const fromLevel = source
      .map((token) => (token.length > 2 ? token[0] : token))
      .filter((token): token is string => Boolean(token));
    const pool = Array.from(
      new Set([
        ...fromLevel,
        ...MINI_LETTERS,
        ...SORT_VOWELS,
        ...SORT_CONSONANTS,
      ]),
    ).filter((token) => !exclude.includes(token));
    const shuffled = seededShuffle(pool, fromLevel.length + count);
    const out: string[] = [];
    for (let index = 0; index < count; index += 1) {
      out.push(shuffled[index % shuffled.length] ?? 'А');
    }
    return out;
  }

  private shuffleMini<T>(items: T[]): T[] {
    return seededShuffle(items, items.length * 13 + this.miniTarget.length);
  }

  private renderMiniBody(): void {
    const body = this.root.querySelector<HTMLElement>('[data-mini-body]');
    if (!body) return;
    body.innerHTML = this.miniBodyMarkup();
    this.updateMiniProgress();
    if (this.miniGame === 'sort' && !this.miniDone) {
      const letter = this.sortQueue[this.sortIndex];
      if (letter) void this.voice.speakToken(letter, 'letter');
    }
  }

  private miniBodyMarkup(): string {
    if (this.miniGame === 'bubbles') {
      const distractors = this.pickMiniTokens(7, [this.miniTarget]);
      const tokens = this.shuffleMini([
        ...Array.from({ length: 5 }, () => this.miniTarget),
        ...distractors,
      ]);
      const colors = ['#f6d06f', '#7fc7a6', '#f19a86', '#9fc3ea', '#f0c7a1'];
      const bubbles = tokens
        .map(
          (token, index) =>
            `<button type="button" class="mini-bubble" data-action="mini-pop" data-letter="${token}" aria-label="Буква ${token}" style="--bubble:${colors[index % colors.length]};--delay:${((index % 5) * 0.23).toFixed(2)}s">${token}</button>`,
        )
        .join('');
      return `
        <div class="mini-target">${this.miniTarget}</div>
        <div class="mini-field mini-bubble-grid">${bubbles}</div>
      `;
    }

    if (this.miniGame === 'memory') {
      const cards = this.memoryDeck
        .map((token, index) => {
          const open = this.memoryOpen.includes(index);
          const matched = this.memoryMatched.has(index);
          return `<button type="button" class="mini-memory-card ${
            open || matched ? 'is-open' : ''
          } ${matched ? 'is-matched' : ''}" data-action="mini-memory" data-index="${index}" aria-label="${
            open || matched ? `Карточка ${token}` : 'Закрытая карточка'
          }">${open || matched ? token : '?'}</button>`;
        })
        .join('');
      return `<div class="mini-memory-grid">${cards}</div>`;
    }

    if (this.miniGame === 'path') {
      const stones = this.pathStones
        .map(
          (token, index) =>
            `<button type="button" class="mini-stone ${
              this.pathStep > 0 && this.pathSequence.slice(0, this.pathStep).includes(token)
                ? 'is-done'
                : ''
            }" data-action="mini-path" data-token="${token}" data-index="${index}" aria-label="Кочка ${token}">${token}</button>`,
        )
        .join('');
      return `
        <div class="mini-path-target">${this.pathSequence
          .map(
            (token, index) =>
              `<span class="${index < this.pathStep ? 'is-done' : ''}">${token}</span>`,
          )
          .join('<i>→</i>')}</div>
        <div class="mini-stones">${stones}</div>
      `;
    }

    if (this.miniGame === 'odd') {
      const cards = this.shuffleMini([
        ...Array.from({ length: 3 }, () => this.oddBase),
        this.oddOther,
      ])
        .map(
          (token) =>
            `<button type="button" class="mini-odd-card" data-action="mini-odd" data-token="${token}" data-correct="${
              token === this.oddOther
            }" aria-label="Карточка ${token}">${token}</button>`,
        )
        .join('');
      return `<div class="mini-odd-grid">${cards}</div>`;
    }

    const letter = this.sortQueue[this.sortIndex] ?? 'А';
    const kind = letterKind(letter) === 'vowel' ? 'vowel' : 'consonant';
    return `
      <div class="mini-sort-letter is-${kind}">${letter}</div>
      <div class="mini-sort-baskets">
        <button type="button" class="mini-basket" data-action="mini-sort" data-kind="vowel"><span class="basket-example">А</span>Гласная</button>
        <button type="button" class="mini-basket" data-action="mini-sort" data-kind="consonant"><span class="basket-example">М</span>Согласная</button>
      </div>
    `;
  }

  private miniProgressText(): string {
    switch (this.miniGame) {
      case 'bubbles':
        return `${Math.min(5, this.miniCollected)} / 5`;
      case 'memory':
        return `${this.memoryMatched.size / 2} / 3`;
      case 'path':
        return `${this.pathStep} / 3`;
      case 'odd':
        return `${this.oddRound} / 3`;
      case 'sort':
        return `${this.sortIndex} / 6`;
    }
  }

  private updateMiniProgress(): void {
    const progress = this.root.querySelector<HTMLElement>('[data-mini-progress]');
    if (progress) progress.textContent = this.miniProgressText();
  }

  private shakeMini(button: HTMLElement, className = 'is-wrong'): void {
    this.sfx.blocked();
    button.classList.remove(className);
    void button.offsetWidth;
    button.classList.add(className);
    window.setTimeout(() => button.classList.remove(className), 430);
  }

  private handleMiniPop(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone) return;
    const letter = button.dataset.letter;
    if (letter !== this.miniTarget) {
      this.shakeMini(button);
      return;
    }
    if (button.classList.contains('is-popped')) return;
    button.classList.add('is-popped');
    button.setAttribute('disabled', '');
    this.sfx.select();
    this.miniCollected += 1;
    this.updateMiniProgress();
    if (this.miniCollected >= 5) this.finishMiniGame();
  }

  private handleMiniMemory(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone || this.miniBusy) return;
    const index = Number(button.dataset.index);
    if (!Number.isInteger(index) || this.memoryOpen.includes(index) || this.memoryMatched.has(index)) {
      return;
    }
    this.memoryOpen.push(index);
    this.sfx.select();
    this.renderMiniBody();

    if (this.memoryOpen.length < 2) return;
    const [a, b] = this.memoryOpen;
    if (this.memoryDeck[a] === this.memoryDeck[b]) {
      this.memoryMatched.add(a);
      this.memoryMatched.add(b);
      this.memoryOpen = [];
      this.sfx.match();
      this.renderMiniBody();
      if (this.memoryMatched.size >= this.memoryDeck.length) this.finishMiniGame();
      return;
    }

    this.miniBusy = true;
    window.setTimeout(() => {
      this.memoryOpen = [];
      this.miniBusy = false;
      if (!this.miniDone) this.renderMiniBody();
    }, 760);
  }

  private handleMiniPath(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone) return;
    const token = button.dataset.token;
    if (token !== this.pathSequence[this.pathStep]) {
      this.shakeMini(button);
      return;
    }
    this.pathStep += 1;
    this.sfx.match();
    this.renderMiniBody();
    if (this.pathStep >= this.pathSequence.length) this.finishMiniGame();
  }

  private handleMiniOdd(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone) return;
    if (button.dataset.correct !== 'true') {
      this.shakeMini(button);
      return;
    }
    this.sfx.match();
    this.oddRound += 1;
    if (this.oddRound >= 3) {
      this.finishMiniGame();
      return;
    }
    const [base, other] = this.pickMiniTokens(2);
    this.oddBase = base ?? 'А';
    this.oddOther = other ?? 'О';
    this.renderMiniBody();
  }

  private handleMiniSort(button: HTMLElement): void {
    if (!this.pendingWin || this.miniDone) return;
    const letter = this.sortQueue[this.sortIndex] ?? 'А';
    const expected = letterKind(letter) === 'vowel' ? 'vowel' : 'consonant';
    if (button.dataset.kind !== expected) {
      this.shakeMini(button);
      return;
    }
    this.sfx.match();
    this.sortIndex += 1;
    if (this.sortIndex >= this.sortQueue.length) {
      this.finishMiniGame();
      return;
    }
    this.renderMiniBody();
  }

  private finishMiniGame(): void {
    if (this.miniDone) return;
    this.miniDone = true;
    window.clearTimeout(this.miniTimer);
    const overlay = this.root.querySelector<HTMLElement>('[data-mini]');
    if (!overlay) return;
    overlay.classList.add('is-complete');
    overlay.querySelectorAll<HTMLButtonElement>('[data-mini-body] button').forEach((button) => {
      button.disabled = true;
    });
    overlay.querySelectorAll<HTMLElement>('.mini-bubble').forEach((bubble) => {
      if (!bubble.classList.contains('is-popped')) bubble.classList.add('is-dim');
    });
    const title = overlay.querySelector<HTMLElement>('.mini-title');
    if (title) title.textContent = 'Молодец!';
    const hint = overlay.querySelector<HTMLElement>('.mini-hint');
    if (hint) hint.textContent = 'Перемена окончена — можно играть дальше';
    const progress = overlay.querySelector<HTMLElement>('[data-mini-progress]');
    if (progress) progress.textContent = 'Готово!';
    const next = overlay.querySelector<HTMLElement>('[data-action="mini-done"]');
    next?.classList.add('is-visible');
    (next as HTMLButtonElement | null)?.focus();
  }

  private closeMiniGame(): void {
    window.clearTimeout(this.miniTimer);
    const pending = this.pendingWin;
    this.pendingWin = null;
    this.miniDone = false;
    this.miniCollected = 0;
    this.miniBusy = false;
    this.root.querySelector('[data-mini]')?.remove();
    if (pending) {
      this.showWinOverlay(
        pending.level,
        pending.stars,
        pending.hints,
        pending.points,
      );
    }
  }

  private clearMiniGame(): void {
    window.clearTimeout(this.miniTimer);
    this.pendingWin = null;
    this.miniDone = false;
    this.miniCollected = 0;
    this.miniBusy = false;
    this.memoryOpen = [];
    this.memoryMatched = new Set();
    this.pathStep = 0;
    this.oddRound = 0;
    this.sortIndex = 0;
  }

  private useHint(): void {
    if (!this.game || !this.board) return;

    const hints = this.run ? this.run.hints : this.progress.hints;
    if (hints <= 0) {
      this.sfx.blocked();
      this.showToast(
        this.run
          ? 'Подсказки закончились. Продолжай без них.'
          : 'Подсказки закончились. Пройди уровень на звёзды — получишь ещё.',
      );
      return;
    }

    const result = this.game.hint();
    if (result.reshuffled) {
      this.board.refreshAll(true);
      this.sfx.shuffle();
      this.showToast('Кубики перемешались');
    }
    if (result.boardIds.length > 0 || result.trayId !== undefined) {
      if (this.run) {
        this.run.hints = Math.max(0, this.run.hints - 1);
      } else {
        this.progress.hints = Math.max(0, this.progress.hints - 1);
        this.persistProgress();
      }
      this.updateHintCount();
      this.board.flashHint(result.boardIds, result.trayId);
      this.sfx.hint();
      const left = this.run ? this.run.hints : this.progress.hints;
      this.showToast(`Подсказка. Осталось: ${left}`);
    } else {
      this.sfx.blocked();
      this.showToast('Пока нет свободной пары');
    }
  }

  private useShuffleBonus(): void {
    if (!this.run || !this.game || !this.board) return;
    if (this.run.bonuses.shuffle <= 0) {
      this.sfx.blocked();
      this.showToast('Бонусы «Перемешать» закончились');
      return;
    }
    if (this.game.tray.length > 0) {
      this.sfx.blocked();
      this.showToast('Сначала освободи домик — перемешать можно только пустой');
      return;
    }
    if (!this.game.shuffleBoard()) {
      this.sfx.blocked();
      this.showToast('Сейчас нечего перемешивать');
      return;
    }
    this.run.bonuses.shuffle -= 1;
    this.board.refreshAll(true);
    this.sfx.shuffle();
    this.updateBonusCounts();
    this.showToast('Поле перемешано');
  }

  private useReturnBonus(): void {
    if (!this.run || !this.game || !this.board) return;
    if (this.run.bonuses.returnTile <= 0) {
      this.sfx.blocked();
      this.showToast('Бонусы «Вернуть» закончились');
      return;
    }
    const tile = this.game.tray[0];
    if (!tile) {
      this.sfx.blocked();
      this.showToast('Домик пуст');
      return;
    }
    if (!this.board.returnFromHouse(tile.id)) {
      this.showToast('Подожди, идёт анимация');
      return;
    }
    this.run.bonuses.returnTile -= 1;
    this.updateBonusCounts();
    this.sfx.select();
    this.showToast(`Вернул ${tile.letter} из домика`);
  }

  private updateBonusCounts(): void {
    if (!this.run) return;
    const shuffle = this.root.querySelector<HTMLElement>('[data-bonus-shuffle]');
    const returnTile = this.root.querySelector<HTMLElement>('[data-bonus-return]');
    if (shuffle) {
      shuffle.textContent = String(this.run.bonuses.shuffle);
      const button = shuffle.closest<HTMLButtonElement>('button');
      if (button) button.disabled = this.run.bonuses.shuffle <= 0;
    }
    if (returnTile) {
      returnTile.textContent = String(this.run.bonuses.returnTile);
      const button = returnTile.closest<HTMLButtonElement>('button');
      if (button) button.disabled = this.run.bonuses.returnTile <= 0;
    }
  }

  private updateHintCount(): void {
    const hints = this.run ? this.run.hints : this.progress.hints;
    this.root
      .querySelectorAll<HTMLElement>('[data-hint-count]')
      .forEach((node) => {
        node.textContent = String(hints);
      });
    const hintButton = this.root.querySelector<HTMLElement>(
      '[data-action="hint"]',
    );
    if (hintButton) {
      hintButton.setAttribute(
        'aria-label',
        `Подсказка. Осталось: ${hints} из ${MAX_HINTS}`,
      );
      hintButton.classList.toggle('is-empty', hints <= 0);
    }
  }

  private updateMeter(): void {
    const game = this.game;
    if (!game) return;

    const meter = this.root.querySelector<HTMLElement>('#pairs-meter');
    if (meter) {
      const total = game.totalPairs;
      const done = total - game.pairsLeft;
      meter.innerHTML = Array.from(
        { length: total },
        (_, index) => `<span class="meter-dot${index < done ? ' is-done' : ''}"></span>`,
      ).join('');
      meter.setAttribute('aria-label', `Собрано ${done} из ${total} пар`);
    }

    const tip = this.root.querySelector<HTMLElement>('#game-tip');
    if (tip) {
      const prefix = this.run ? `Очки: ${this.run.score} · ` : '';
      tip.textContent =
        game.pairsLeft === 0
          ? `${prefix}Поле собрано!`
          : `${prefix}Осталось пар: ${game.pairsLeft}`;
    }
  }

  private setSound(enabled: boolean): void {
    this.settings.sound = enabled;
    this.persistProgress();
    this.sfx.setEnabled(enabled);
    this.voice.setEnabled(enabled && this.settings.voice);
    if (enabled) this.sfx.click();

    this.root
      .querySelectorAll<HTMLButtonElement>('[data-action="sound"]')
      .forEach((button) => {
        button.innerHTML = enabled ? icon('sound') : icon('soundOff');
        button.setAttribute(
          'aria-label',
          enabled ? 'Выключить звук' : 'Включить звук',
        );
      });

    const checkbox = this.root.querySelector<HTMLInputElement>(
      '[data-setting="sound"]',
    );
    if (checkbox) checkbox.checked = enabled;
  }

  private setVoice(enabled: boolean): void {
    this.settings.voice = enabled;
    this.persistProgress();
    this.voice.setEnabled(this.settings.sound && enabled);
    if (enabled) {
      void this.voice.speakSequence('А', 'letter', pickWordHint('А'));
    } else {
      this.sfx.click();
    }

    const checkbox = this.root.querySelector<HTMLInputElement>(
      '[data-setting="voice"]',
    );
    if (checkbox) checkbox.checked = enabled;
  }

  private async togglePraiseRecording(): Promise<void> {
    if (this.recording) {
      this.stopPraiseRecording();
      return;
    }

    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      this.showToast('Микрофон не поддерживается этим браузером');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.showToast('Нет доступа к микрофону');
      return;
    }

    this.recordStream = stream;
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
    ];
    const mime =
      candidates.find(
        (type) =>
          typeof MediaRecorder.isTypeSupported !== 'function' ||
          MediaRecorder.isTypeSupported(type),
      ) ?? '';
    const recorder = mime
      ? new MediaRecorder(stream, { mimeType: mime })
      : new MediaRecorder(stream);

    this.mediaRecorder = recorder;
    this.recordChunks = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.recordChunks.push(event.data);
    };

    recorder.onstop = () => {
      this.recording = false;
      this.mediaRecorder = null;
      this.stopRecordStream();
      const blob = new Blob(this.recordChunks, {
        type: mime || 'audio/webm',
      });
      this.recordChunks = [];

      const reader = new FileReader();
      reader.onload = () => {
        const data = typeof reader.result === 'string' ? reader.result : '';
        if (data) {
          this.settings.praiseAudio = data;
          this.persistProgress();
        }
        if (this.screen === 'settings') this.render();
        this.showToast(data ? 'Поощрение записано' : 'Не удалось записать');
      };
      reader.readAsDataURL(blob);
    };

    this.recording = true;
    recorder.start();
    this.recordTimer = window.setTimeout(() => this.stopPraiseRecording(), 7000);
    this.updateRecordingButton();
    this.showToast('Говорите — записываю');
  }

  private stopPraiseRecording(): void {
    window.clearTimeout(this.recordTimer);
    const recorder = this.mediaRecorder;
    this.mediaRecorder = null;
    this.recording = false;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    else this.stopRecordStream();
    this.updateRecordingButton();
  }

  private stopRecordStream(): void {
    this.recordStream?.getTracks().forEach((track) => track.stop());
    this.recordStream = null;
  }

  private updateRecordingButton(): void {
    const button = this.root.querySelector<HTMLButtonElement>(
      '[data-action="praise-record"]',
    );
    if (!button) return;
    button.textContent = this.recording ? 'Стоп' : 'Записать голос';
    button.classList.toggle('is-recording', this.recording);
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => {
      switch (char) {
        case '&':
          return '&amp;';
        case '<':
          return '&lt;';
        case '>':
          return '&gt;';
        case '"':
          return '&quot;';
        default:
          return '&#39;';
      }
    });
  }

  private async forceUpdate(): Promise<void> {
    if (!navigator.onLine) {
      this.showToast('Для обновления нужен интернет');
      return;
    }

    this.showToast('Проверяю обновление…');
    try {
      const basePath = new URL('./', location.href).pathname;
      if ('serviceWorker' in navigator) {
        const registrations = (
          await navigator.serviceWorker.getRegistrations()
        ).filter((registration) => registration.scope.includes(basePath));

        for (const registration of registrations) {
          try {
            void registration.update().catch(() => {});
            registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
            void registration.unregister().catch(() => {});
          } catch {
            // Продолжаем: главное — сбросить кэш и перезагрузиться.
          }
        }
      }

      if ('caches' in window) {
        const keys = (await caches.keys()).filter((key) =>
          key.includes(basePath),
        );
        await Promise.allSettled(keys.map((key) => caches.delete(key)));
      }

      const url = new URL('./', location.href);
      url.searchParams.set('v', String(Date.now()));
      window.setTimeout(() => {
        // Если replace по какой-то причине не сработал.
        if (document.visibilityState !== 'hidden') location.reload();
      }, 1800);
      location.replace(url.toString());
    } catch {
      location.reload();
    }
  }

  private handleReset(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      const button = this.root.querySelector<HTMLButtonElement>(
        '[data-action="reset"]',
      );
      if (button) button.textContent = 'Точно сбросить? Нажми ещё раз';
      this.showToast('Нажми ещё раз, чтобы сбросить');
      window.clearTimeout(this.resetTimer);
      this.resetTimer = window.setTimeout(() => {
        this.resetArmed = false;
        if (this.screen === 'settings') this.render();
      }, 4000);
      return;
    }

    this.resetArmed = false;
    window.clearTimeout(this.resetTimer);
    this.progress = { ...resetProgress(), settings: { ...this.settings } };
    this.homeOpen = null;
    this.resetParentProgressState();
    this.persistProgress();
    this.sfx.click();
    this.render();
    this.showToast('Прогресс сброшен');
  }

  private playSound(name: SoundName): void {
    switch (name) {
      case 'select':
        this.sfx.select();
        break;
      case 'click':
        this.sfx.click();
        break;
      case 'match':
        this.sfx.match();
        break;
      case 'blocked':
        this.sfx.blocked();
        break;
      case 'shuffle':
        this.sfx.shuffle();
        break;
      case 'knock':
        this.sfx.knock();
        break;
      case 'shatter':
        this.sfx.shatter();
        break;
      case 'win':
        this.sfx.win();
        break;
    }
  }

  private showToast(text: string): void {
    document.querySelectorAll('.toast').forEach((toast) => toast.remove());
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = text;
    document.body.append(toast);
    window.setTimeout(() => toast.remove(), 1900);
  }

  /** Добавляет экономические звёзды и возвращает число полученных монеток. */
  private awardEconStars(amount: number): number {
    const before = this.progress.coins;
    this.progress = addEconStars(this.progress, amount);
    return this.progress.coins - before;
  }

  private announceCoins(gained: number): void {
    if (gained <= 0) return;
    this.showToast(
      gained === 1
        ? 'Монетка заработана! +1 🪙'
        : `Монетки заработаны! +${gained} 🪙`,
    );
  }

  private showWinOverlay(
    level: LevelDef,
    stars: number,
    hints = 0,
    points = 0,
  ): void {
    const screen = this.root.querySelector<HTMLElement>('.game-screen');
    if (!screen) return;

    const hasNext = this.currentLevelIndex + 1 < this.levels.length;
    const nextButton = hasNext
      ? `<button type="button" class="round-btn primary" data-action="next" aria-label="Следующий уровень" title="Дальше">${icon('next')}</button>`
      : `<button type="button" class="round-btn primary" data-action="levels" aria-label="К уровням" title="К уровням">${icon('grid')}</button>`;
    const text =
      this.mode === 'letters'
        ? `Фигура «${level.name}» собрана`
        : `Уровень «${level.name}» пройден`;

    screen.insertAdjacentHTML(
      'beforeend',
      `
      <div class="overlay" data-overlay data-stars="${stars}" role="dialog" aria-modal="true" aria-label="Уровень пройден">
        <div class="win-card">
          <div class="win-badge">${icon('sparkle')}</div>
          <div class="win-stars">${this.starsMarkup(stars)}</div>
          <h2>Молодец!</h2>
          <p>${text}</p>
          ${
            hints > 0
              ? `<p class="win-reward">${icon('bulb')} Подсказки +${hints}</p>`
              : ''
          }
          ${
            points > 0
              ? `<p class="win-reward">${icon('star')} Очки +${points}</p>`
              : ''
          }
          <div class="win-figure" aria-hidden="true">${this.layoutPreview(level)}</div>
          <div class="win-actions">
            <button type="button" class="round-btn" data-action="replay" aria-label="Ещё раз" title="Ещё раз">${icon('replay')}</button>
            ${nextButton}
            <button type="button" class="round-btn" data-action="home" aria-label="Домой" title="Домой">${icon('home')}</button>
          </div>
        </div>
      </div>
      `,
    );

    const overlay = screen.querySelector<HTMLElement>('[data-overlay]');
    if (!overlay) return;

    this.spawnConfetti(overlay, 14 * stars);
    window.setTimeout(() => {
      overlay.querySelector<HTMLButtonElement>('button')?.focus();
    }, 120);
  }

  private spawnConfetti(overlay: HTMLElement, count: number): void {
    const colors = ['#d95f4b', '#3f9a70', '#f0b64a', '#e8ae4f', '#f8f2df'];
    for (let index = 0; index < count; index += 1) {
      const piece = document.createElement('span');
      piece.className = 'confetti';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[index % colors.length];
      piece.style.width = `${6 + Math.random() * 6}px`;
      piece.style.height = `${8 + Math.random() * 8}px`;
      piece.style.animationDelay = `${Math.random() * 0.45}s`;
      piece.style.animationDuration = `${1.6 + Math.random() * 1.2}s`;
      piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 140}px`);
      overlay.append(piece);
      window.setTimeout(() => piece.remove(), 3400);
    }
  }

  private starsMarkup(stars: number): string {
    return `<span class="stars" aria-label="${stars} из 3 звёзд">${[0, 1, 2]
      .map(
        (index) =>
          `<span class="star ${index < stars ? 'is-on' : 'is-off'}">${icon(
            'star',
          )}</span>`,
      )
      .join('')}</span>`;
  }

  /** Монетки и накопительные звёзды для шапок экранов. */
  private walletPill(): string {
    return `<span class="wallet-pill" aria-label="Монетки: ${this.progress.coins}; звёзд до монетки: ${this.progress.econStars} из ${COIN_STARS}">🪙 <b>${this.progress.coins}</b> · ${icon(
      'star',
    )} ${this.progress.econStars}/${COIN_STARS}</span>`;
  }

  /** Компактная подсказка о звёздах за выученную букву. */
  private starRuleTemplate(text: string): string {
    return `<p class="star-rule">${icon('star')}<span>${text}</span></p>`;
  }

  private layoutPreview(level: LevelDef): string {
    const layout = LAYOUTS[level.layoutId];
    if (!layout) return '';

    const xs = layout.positions.map((position) => position.x);
    const ys = layout.positions.map((position) => position.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(...xs) + 1 - minX;
    const height = Math.max(...ys) + 1 - minY;

    const rects = layout.positions
      .map((position) => {
        const opacity = position.z > 0 ? 0.42 : 0.8;
        return `<rect x="${((position.x - minX) * 0.8 + 0.02).toFixed(
          2,
        )}" y="${((position.y - minY) * 1 + 0.03 - position.z * 0.08).toFixed(
          2,
        )}" width="0.78" height="0.92" rx="0.18" fill="currentColor" opacity="${opacity}"/>`;
      })
      .join('');

    const viewW = (width - 1) * 0.8 + 0.78 + 0.12;
    const viewH = (height - 1) * 1 + 0.92 + 0.12;
    return `<svg class="layout-preview" viewBox="-0.06 -0.06 ${viewW} ${viewH}" aria-hidden="true">${rects}</svg>`;
  }

  private dotsAvailableLetters(): string[] {
    return Object.keys(this.dotsTemplates).filter(
      (letter) => !validateDotsLetter(this.dotsTemplates[letter]!),
    );
  }

  private openWords(): void {
    this.wordTaskIndex = 0;
    this.wordLevel = 1;
    this.wordSuccesses = 0;
    this.wordBag = shuffleBag(this.wordEntries);
    this.wordWrong = 0;
    this.wordLocked = false;
    this.wordResult = null;
    this.nextWordTask(true);
  }

  private nextWordTask(initial = false): void {
    if (!this.wordEntries.length) return;
    const entry = this.wordBag?.next() ?? this.wordEntries[this.wordTaskIndex % this.wordEntries.length];
    this.wordTask = makeWordGameTask(entry, this.wordLevel);
    this.wordTaskIndex += 1;
    this.wordWrong = 0;
    this.wordLocked = false;
    this.wordResult = null;
    this.screen = 'words';
    this.render();
    this.replayWord();
    if (!initial) this.sfx.select();
  }

  private replayWord(): void {
    const task = this.wordTask;
    if (task?.image.audio) {
      void this.voice.speakWord(task.image.audio, task.word.toLocaleLowerCase('ru-RU'));
    }
  }

  private answerWordLetter(letter: string): void {
    const task = this.wordTask;
    if (!task || this.wordLocked) return;
    if (letter !== task.answer) {
      this.wordWrong += 1;
      this.sfx.blocked();
      this.root.querySelector(`[data-letter="${letter}"]`)?.classList.add('is-wrong');
      window.setTimeout(
        () => this.root.querySelector(`[data-letter="${letter}"]`)?.classList.remove('is-wrong'),
        420,
      );
      if (this.wordWrong >= 2) {
        this.root.querySelector('.word-game-slot')?.classList.add('is-hinted');
      }
      return;
    }
    this.wordLocked = true;
    this.wordResult = 'correct';
    this.wordSuccesses += 1;
    this.wordLevel = Math.min(3, this.wordLevel + (this.wordSuccesses % 5 === 0 ? 1 : 0));
    this.sfx.match();
    this.render();
    this.replayWord();
  }

  private wordsTemplate(): string {
    const task = this.wordTask;
    if (!task) return '';
    const pattern = task.pattern
      .map((letter, index) =>
        index === task.missingIndex
          ? `<span class="word-game-slot ${this.wordWrong >= 2 ? 'is-hinted' : ''}">${this.wordResult === 'correct' ? task.answer : '_'}</span>`
          : `<span>${letter}</span>`,
      )
      .join('');
    const answers = task.options
      .map(
        (letter) =>
          `<button type="button" class="word-game-letter" draggable="true" data-action="word-answer" data-letter="${letter}" ${this.wordLocked ? 'disabled' : ''}>${letter}</button>`,
      )
      .join('');
    return `
      <section class="screen word-game-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Домой">${icon('back')}</button>
          <div class="topbar-title"><h2>Слова</h2><span>картинка и пропущенная буква</span></div>
          <button type="button" class="icon-btn" data-action="word-replay" aria-label="Послушать слово">${icon('sound')}</button>
        </header>
        <main class="word-game-content">
          <div class="word-game-picture ${task.image.art ? 'has-art' : ''}">${task.image.art ? `<img src="${this.artSrc(task.image, 'large')}" alt="${task.word.toLocaleLowerCase('ru-RU')}">` : task.image.emoji}</div>
          <p class="word-game-label">${task.word.toLocaleLowerCase('ru-RU')}</p>
          <div class="word-game-pattern" aria-label="Слово с пропуском">${pattern}</div>
          <p class="word-game-prompt">Найди букву. Нажми или перетащи её в пустое место.</p>
          <div class="word-game-letters" aria-label="Буквы для слова">${answers}</div>
          ${this.wordResult === 'correct' ? `<div class="word-game-success"><strong>Получилось!</strong><span>${task.word}</span><button type="button" class="primary-btn" data-action="word-next">Дальше</button></div>` : ''}
        </main>
      </section>
    `;
  }

  private dotsConfiguredCount(): number {
    return this.dotsAvailableLetters().length;
  }

  private dotsTemplate(): DotsLetter | null {
    return this.dotsPlay;
  }

  private drawDotsLetter(available: string[]): string {
    this.dotsQueue = this.dotsQueue.filter((letter) =>
      available.includes(letter),
    );
    if (this.dotsQueue.length === 0) {
      this.dotsQueue = [...available];
      for (let i = this.dotsQueue.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const value = this.dotsQueue[i]!;
        this.dotsQueue[i] = this.dotsQueue[j]!;
        this.dotsQueue[j] = value;
      }
      if (
        this.dotsQueue.length > 1 &&
        this.dotsQueue[0] === this.dotsLastLetter
      ) {
        const swap = 1 + Math.floor(Math.random() * (this.dotsQueue.length - 1));
        const value = this.dotsQueue[0]!;
        this.dotsQueue[0] = this.dotsQueue[swap]!;
        this.dotsQueue[swap] = value;
      }
    }
    const choice = this.dotsQueue.shift()!;
    this.dotsLastLetter = choice;
    return choice;
  }

  private startDotsGame(letter?: string): void {
    const available = this.dotsAvailableLetters();
    if (available.length === 0) {
      this.showToast('Родитель ещё не настроил ни одной буквы');
      this.openDots();
      return;
    }
    const choice =
      letter && available.includes(letter)
        ? letter
        : this.drawDotsLetter(available);
    if (letter && available.includes(letter)) {
      this.dotsQueue = this.dotsQueue.filter((item) => item !== letter);
      this.dotsLastLetter = letter;
    }
    const source = this.dotsTemplates[choice];
    if (!source) {
      this.openDots();
      return;
    }
    this.dotsLetter = choice;
    this.dotsPlay = splitDotsEdges(source);
    this.dotsDrawn.clear();
    this.dotsSelected = null;
    this.dotsMistakes = 0;
    this.dotsWrongEdge = null;
    this.dotsResult = null;
    window.clearTimeout(this.dotsWrongTimer);
    this.setLastGame('dots');
    this.homeOpen = 'dots';
    this.screen = 'dots-game';
    window.scrollTo(0, 0);
    this.render();
  }

  private finishDots(): void {
    if (this.dotsResult) return;
    const template = this.dotsTemplate();
    const letter = this.dotsLetter;
    if (!template || !letter) return;
    const stars = dotsStarsForMistakes(this.dotsMistakes);
    const win = recordDotsWin(this.progress, letter, stars);
    this.announceCoins(this.awardEconStars(win.improvement));
    this.progress = recordDotsLetterDrawing(this.progress, letter, stars);
    this.progress.lastGame = 'dots';
    this.homeOpen = 'dots';
    this.persistProgress();
    this.dotsResult = {
      stars,
      improvement: win.improvement,
      cleanCount: win.cleanCount,
      cleanToNextStar: win.cleanToNextStar,
    };
    window.clearTimeout(this.dotsWrongTimer);
    this.dotsWrongEdge = null;
    this.sfx.win();
    this.render();
    void this.voice.speakToken(letter, 'letter');
  }

  private handleDotsPoint(index: number): void {
    const template = this.dotsTemplate();
    if (!template || this.dotsResult) return;
    if (index < 0 || index >= template.points.length) return;
    if (this.dotsSelected === null) {
      this.dotsSelected = index;
      this.sfx.select();
      this.renderDotsGameBoard();
      return;
    }
    if (this.dotsSelected === index) {
      this.dotsSelected = null;
      this.sfx.click();
      this.renderDotsGameBoard();
      return;
    }
    const first = this.dotsSelected;
    const key = edgeKey(first, index);
    const required = new Set(template.edges.map(([a, b]) => edgeKey(a, b)));
    const tap = resolveDotsTap(template, first, index, this.dotsDrawn);
    if (tap) {
      this.dotsSelected = null;
      if (tap.already || tap.edges.length === 0) {
        this.showToast('Эта линия уже есть');
        this.renderDotsGameBoard();
        return;
      }
      for (const [a, b] of tap.edges) this.dotsDrawn.add(edgeKey(a, b));
      this.sfx.match();
      if (this.dotsDrawn.size === required.size) this.finishDots();
      else this.renderDotsGameBoard();
      return;
    }
    this.dotsMistakes += 1;
    this.dotsSelected = null;
    this.dotsWrongEdge = key;
    this.sfx.blocked();
    this.renderDotsGameBoard();
    window.clearTimeout(this.dotsWrongTimer);
    this.dotsWrongTimer = window.setTimeout(() => {
      this.dotsWrongEdge = null;
      if (this.screen === 'dots-game') this.renderDotsGameBoard();
    }, 500);
  }

  private renderDotsGameBoard(): void {
    const board = this.root.querySelector<HTMLElement>('#dots-board');
    if (!board) return;
    const template = this.dotsTemplate();
    if (!template) return;
    board.innerHTML = this.dotsBoardSvg('game', template);
    const status = this.root.querySelector<HTMLElement>('#dots-status');
    if (status) {
      status.textContent = `Линии: ${this.dotsDrawn.size} / ${template.edges.length} · Ошибки: ${this.dotsMistakes}`;
    }
  }

  private dotsBoardSvg(
    mode: 'game' | 'editor',
    letter: DotsLetter,
  ): string {
    const grid: string[] = [];
    for (let x = 0; x <= DOTS_COLS; x += 1) {
      grid.push(
        `<line class="dots-grid-line" x1="${x}" y1="0" x2="${x}" y2="${DOTS_ROWS}"/>`,
      );
    }
    for (let y = 0; y <= DOTS_ROWS; y += 1) {
      grid.push(
        `<line class="dots-grid-line" x1="0" y1="${y}" x2="${DOTS_COLS}" y2="${y}"/>`,
      );
    }

    const pairs: Array<{ a: number; b: number; cls: string }> = [];
    if (mode === 'editor') {
      letter.edges.forEach(([a, b]) => pairs.push({ a, b, cls: 'is-done' }));
    } else {
      for (const key of this.dotsDrawn) {
        const [a, b] = key.split('-').map(Number);
        if (a !== undefined && b !== undefined) {
          pairs.push({ a, b, cls: 'is-done' });
        }
      }
      if (this.dotsWrongEdge) {
        const [a, b] = this.dotsWrongEdge.split('-').map(Number);
        if (a !== undefined && b !== undefined) {
          pairs.push({ a, b, cls: 'is-wrong' });
        }
      }
    }

    const edges = pairs
      .map(({ a, b, cls }) => {
        const p = letter.points[a];
        const q = letter.points[b];
        if (!p || !q) return '';
        return `<line class="dots-edge ${cls}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`;
      })
      .join('');

    const numbers = mode === 'editor' || this.dotsHints;
    const points = letter.points
      .map((point, index) => {
        const selected =
          mode === 'editor'
            ? this.dotsEditorSelected === index
            : this.dotsSelected === index;
        return `<g class="dots-point-group">
          <circle class="dots-hit" cx="${point.x}" cy="${point.y}" r="0.55"/>
          <circle class="dots-point ${selected ? 'is-selected' : ''}" cx="${point.x}" cy="${point.y}" r="0.3"/>
          ${
            selected
              ? `<circle class="dots-point-ring" cx="${point.x}" cy="${point.y}" r="0.42"/>`
              : ''
          }
          ${
            numbers
              ? `<text class="dots-number" x="${point.x + 0.3}" y="${point.y - 0.24}">${index + 1}</text>`
              : ''
          }
        </g>`;
      })
      .join('');

    return `<svg class="dots-board-svg" viewBox="-0.6 -0.6 13.2 17.2" preserveAspectRatio="xMidYMid meet" data-action="${
      mode === 'editor' ? 'dots-editor-board' : 'dots-board'
    }" role="img" aria-label="Поле из 12 на 16 клеток">
      <g class="dots-grid">${grid.join('')}</g>
      <g class="dots-edges">${edges}</g>
      <g class="dots-points">${points}</g>
    </svg>`;
  }

  private dotsPointFromEvent(
    event: MouseEvent,
    svg: SVGSVGElement,
  ): { x: number; y: number } | null {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    const x = Math.round(local.x);
    const y = Math.round(local.y);
    if (x < 0 || x > DOTS_COLS || y < 0 || y > DOTS_ROWS) return null;
    return { x, y };
  }

  private openDots(): void {
    this.clearRun();
    this.setLastGame('dots');
    this.screen = 'dots';
    this.dotsGateOpen = false;
    window.scrollTo(0, 0);
    this.render();
  }

  private openDotsGate(): void {
    this.dotsGateOpen = true;
    this.render();
  }

  private openDotsEditor(letter = this.dotsEditorLetter): void {
    this.dotsEditorLetter = letter;
    this.dotsDraft = this.dotsDraftFor(letter);
    this.dotsEditorSelected = null;
    this.dotsTool = 'point';
    this.dotsDirty = false;
    this.dotsGateOpen = false;
    this.screen = 'dots-editor';
    window.scrollTo(0, 0);
    this.render();
  }

  private dotsDraftFor(letter: string): DotsLetter {
    const template = this.dotsTemplates[letter];
    if (template) {
      return {
        points: template.points.map((point) => ({ ...point })),
        edges: template.edges.map(([a, b]) => [a, b]),
      };
    }
    return { points: [], edges: [] };
  }

  private switchDotsEditorLetter(letter: string): void {
    if (this.dotsDirty) {
      this.showToast('Сначала сохраните текущую букву');
      return;
    }
    this.dotsEditorLetter = letter;
    this.dotsDraft = this.dotsDraftFor(letter);
    this.dotsEditorSelected = null;
    this.render();
  }

  private cancelDotsDraft(): void {
    this.dotsDraft = this.dotsDraftFor(this.dotsEditorLetter);
    this.dotsEditorSelected = null;
    this.dotsDirty = false;
    this.render();
  }

  private saveDotsDraft(): void {
    if (this.dotsDraft.points.length === 0 && this.dotsDraft.edges.length === 0) {
      delete this.dotsTemplates[this.dotsEditorLetter];
      saveDotsTemplates(this.dotsTemplates);
      this.dotsDirty = false;
      this.showToast(`Буква ${this.dotsEditorLetter} удалена`);
      this.render();
      return;
    }
    const error = validateDotsLetter(this.dotsDraft);
    if (error) {
      this.showToast(error);
      return;
    }
    this.dotsTemplates[this.dotsEditorLetter] = {
      points: this.dotsDraft.points.map((point) => ({ ...point })),
      edges: this.dotsDraft.edges.map(([a, b]) => [a, b]),
    };
    saveDotsTemplates(this.dotsTemplates);
    this.dotsDirty = false;
    this.sfx.match();
    this.showToast(`Буква ${this.dotsEditorLetter} сохранена`);
    this.render();
  }

  private clearDotsDraft(): void {
    this.dotsDraft = { points: [], edges: [] };
    this.dotsEditorSelected = null;
    this.dotsDirty = true;
    this.render();
  }

  private resetDotsDraft(): void {
    const demo = DOTS_DEMOS[this.dotsEditorLetter];
    if (!demo) {
      this.showToast('Для этой буквы демо нет');
      return;
    }
    this.dotsDraft = {
      points: demo.points.map((point) => ({ ...point })),
      edges: demo.edges.map(([a, b]) => [a, b]),
    };
    this.dotsEditorSelected = null;
    this.dotsDirty = true;
    this.render();
  }

  private undoDotsEdge(): void {
    if (this.dotsDraft.edges.length === 0) return;
    this.dotsDraft.edges.pop();
    this.dotsDirty = true;
    this.render();
  }

  private findDotsPointIndex(x: number, y: number): number {
    return this.dotsDraft.points.findIndex(
      (point) => point.x === x && point.y === y,
    );
  }

  private removeDotsPoint(index: number): void {
    this.dotsDraft.points.splice(index, 1);
    const remap = (value: number): number =>
      value === index ? -1 : value > index ? value - 1 : value;
    this.dotsDraft.edges = this.dotsDraft.edges
      .map(([a, b]) => [remap(a), remap(b)] as [number, number])
      .filter(([a, b]) => a >= 0 && b >= 0);
    this.dotsDirty = true;
    this.render();
  }

  private handleDotsEditorPoint(point: { x: number; y: number }): void {
    if (this.dotsTool === 'point') {
      if (this.findDotsPointIndex(point.x, point.y) >= 0) {
        this.showToast('Здесь уже есть точка');
        return;
      }
      this.dotsDraft.points.push({ x: point.x, y: point.y });
      this.dotsDirty = true;
      this.sfx.select();
      this.render();
      return;
    }
    const index = this.findDotsPointIndex(point.x, point.y);
    if (index < 0) {
      if (this.dotsTool === 'erase') {
        this.showToast('Нажми на точку, которую нужно убрать');
      }
      return;
    }
    if (this.dotsTool === 'erase') {
      this.removeDotsPoint(index);
      return;
    }
    if (this.dotsEditorSelected === null) {
      this.dotsEditorSelected = index;
      this.sfx.select();
      this.render();
      return;
    }
    if (this.dotsEditorSelected === index) {
      this.dotsEditorSelected = null;
      this.sfx.click();
      this.render();
      return;
    }
    const a = this.dotsEditorSelected;
    const b = index;
    const key = edgeKey(a, b);
    if (
      this.dotsDraft.edges.some(([x, y]) => edgeKey(x, y) === key)
    ) {
      this.showToast('Такая линия уже есть');
      return;
    }
    this.dotsDraft.edges.push([a, b]);
    this.dotsEditorSelected = null;
    this.dotsDirty = true;
    this.sfx.match();
    this.render();
  }

  private dotsLettersWord(count: number): string {
    if (count % 10 === 1 && count % 100 !== 11) return 'буква';
    if (count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14)) {
      return 'буквы';
    }
    return 'букв';
  }

  private downloadDotsTemplates(): void {
    if (this.dotsDirty) {
      this.showToast('Сначала сохраните букву или нажмите «Отмена»');
      return;
    }
    const count = this.dotsConfiguredCount();
    if (count === 0) {
      this.showToast('Пока нет сохранённых букв');
      return;
    }
    const data = serializeDotsTemplates(this.dotsTemplates);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `bukvy-dots-${date}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.sfx.match();
    this.showToast(`Скачано ${count} ${this.dotsLettersWord(count)}`);
  }

  private openDotsImportPicker(): void {
    if (this.dotsDirty) {
      this.showToast('Сначала сохраните букву или нажмите «Отмена»');
      return;
    }
    this.root
      .querySelector<HTMLInputElement>('[data-dots-import]')
      ?.click();
  }

  private async importDotsFile(file: File): Promise<void> {
    try {
      const result = parseDotsTemplates(await file.text());
      this.dotsImport = result;
      this.render();
    } catch (error) {
      this.showToast(
        error instanceof Error ? error.message : 'Не удалось прочитать файл',
      );
    }
  }

  private dotsImportDialogTemplate(): string {
    if (!this.dotsImport) return '';
    const { valid, total } = this.dotsImport;
    const skipped = total - valid;
    return `
      <div class="dots-import-dialog" role="dialog" aria-modal="true" aria-label="Загрузка букв">
        <div class="dots-import-card">
          <h2>Загрузить буквы?</h2>
          <p>В файле ${valid} ${this.dotsLettersWord(valid)}.</p>
          ${
            skipped > 0
              ? `<p class="dots-import-note">Пропущено ${skipped}: шаблон не прошёл проверку.</p>`
              : ''
          }
          <div class="dots-import-actions">
            <button type="button" class="primary-btn" data-action="dots-import-replace">Заменить все</button>
            <button type="button" class="pill-btn" data-action="dots-import-merge">Добавить</button>
            <button type="button" class="dots-gate-cancel" data-action="dots-import-cancel">Отмена</button>
          </div>
        </div>
      </div>
    `;
  }

  private dotsHubTemplate(): string {
    const configured = this.dotsConfiguredCount();
    const clean = countCleanDotsLetters(this.progress);
    return `
      <section class="screen dots-screen dots-hub-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Домой">${icon('home')}</button>
          <div class="topbar-title">
            <h2>Точки</h2>
            <span>${configured} из 33 букв · ${clean} чистых</span>
          </div>
          <div class="alphabet-top-actions">
            ${this.walletPill()}
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран">${icon('expand')}</button>
          </div>
        </header>
        <div class="dots-hub-card">
          <span class="dots-hub-mark" aria-hidden="true">•</span>
          <h2>Соедини точки</h2>
          <p>Точки спрятали букву. Соедини их линиями — и узнаешь, какая буква получилась.</p>
          <div class="dots-hub-stats">
            <span>${configured} букв готово</span>
            <span>${clean} чистых</span>
          </div>
          <div class="dots-hub-actions">
            <button type="button" class="primary-btn" data-action="dots-play" ${configured ? '' : 'disabled'}>Играть</button>
            <button type="button" class="pill-btn" data-action="dots-parents">
              <span class="pill-icon">${icon('gear')}</span>Родителям
            </button>
          </div>
          ${
            configured
              ? ''
              : `<p class="screen-note">Попроси родителя настроить буквы: «Родителям» → «Точки».</p>`
          }
        </div>
        ${this.dotsGateOpen ? this.dotsGateTemplate() : ''}
      </section>
    `;
  }

  private dotsGateTemplate(): string {
    return `
      <div class="dots-gate" data-dots-gate role="dialog" aria-modal="true" aria-label="Проверка для родителей">
        <div class="dots-gate-card">
          <h2>Родителям</h2>
          <p>Сколько будет <b>7 × 8</b>?</p>
          <div class="dots-gate-answers">
            <button type="button" data-action="dots-gate-answer" data-answer="54">54</button>
            <button type="button" data-action="dots-gate-answer" data-answer="${DOTS_GATE_ANSWER}">56</button>
            <button type="button" data-action="dots-gate-answer" data-answer="63">63</button>
          </div>
          <button type="button" class="dots-gate-cancel" data-action="dots-gate-cancel">Отмена</button>
        </div>
      </div>
    `;
  }

  private dotsGameTemplate(): string {
    const template = this.dotsTemplate();
    const letter = this.dotsLetter;
    if (!template || !letter) return '';
    return `
      <section class="screen dots-screen dots-game-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="dots" aria-label="К точкам">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Точки</h2>
            <span>Соедини точки линиями</span>
          </div>
          <div class="alphabet-top-actions">
            <button type="button" class="dots-hint-toggle" data-action="dots-hints" aria-pressed="${this.dotsHints}" aria-label="Подсказки: номера точек ${this.dotsHints ? 'включены' : 'выключены'}" title="Подсказки">
              ${icon('bulb')}
            </button>
            ${this.walletPill()}
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран">${icon('expand')}</button>
          </div>
        </header>
        <div class="dots-task">
          <h2>Какая буква спряталась?</h2>
          <span>Соедини all точки по порядку или в любом порядке — важна только форма.</span>
        </div>
        <div class="dots-board" id="dots-board">${this.dotsBoardSvg('game', template)}</div>
        <p class="dots-status" id="dots-status">Линии: ${this.dotsDrawn.size} / ${template.edges.length} · Ошибки: ${this.dotsMistakes}</p>
        <p class="dots-note">Линии можно проводить в любом порядке. Ошибки считаются, но не мешают закончить.</p>
        ${
          this.dotsResult
            ? `<div class="overlay dots-win" role="dialog" aria-modal="true" aria-label="Буква собрана">
                 <div class="win-card">
                   <div class="win-badge">${icon('sparkle')}</div>
                   <div class="dots-win-letter">${letter}</div>
                   <div class="win-stars">${this.starsMarkup(this.dotsResult.stars)}</div>
                   <p class="dots-win-rating">Оценка буквы</p>
                   <h2>Это буква ${letter}!</h2>
                   <p class="win-text">Ошибок: ${this.dotsMistakes}${
                     this.dotsResult.improvement > 0
                       ? ` · +${this.dotsResult.improvement} ⭐ в монетку`
                       : ''
                   }</p>
                   <p class="dots-win-clean">Чистых букв: ${this.dotsResult.cleanCount} · до монетки: ${starsToNextCoin(this.progress)} ⭐</p>
                   <div class="win-actions">
                     <button type="button" class="primary-btn" data-action="dots-next">Дальше</button>
                     <button type="button" class="pill-btn" data-action="dots">К точкам</button>
                   </div>
                 </div>
               </div>`
            : ''
        }
      </section>
    `;
  }

  private dotsEditorTemplate(): string {
    const draft = this.dotsDraft;
    const letters = ALPHABET_DATA.map((item) => item.letter);
    const has = this.dotsTemplates[this.dotsEditorLetter] !== undefined;
    const letterButtons = letters
      .map(
        (letter) => `
          <button type="button" class="dots-letter-chip ${
            letter === this.dotsEditorLetter ? 'is-active' : ''
          } ${this.dotsTemplates[letter] ? 'is-ready' : ''}" data-action="dots-edit-letter" data-letter="${letter}">${letter}</button>
        `,
      )
      .join('');
    return `
      <section class="screen dots-screen dots-editor-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="dots-editor-back" aria-label="К точкам">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Буквы по точкам</h2>
            <span>${has ? 'Буква настроена' : 'Буква пока пустая'}${this.dotsDirty ? ' · есть несохранённые изменения' : ''}</span>
          </div>
          <button type="button" class="primary-btn dots-save-btn" data-action="dots-save">Сохранить</button>
        </header>
        <div class="dots-letter-strip">${letterButtons}</div>
        <div class="dots-editor-toolbar">
          <button type="button" class="dots-tool ${this.dotsTool === 'point' ? 'is-active' : ''}" data-action="dots-tool" data-tool="point">Точки</button>
          <button type="button" class="dots-tool ${this.dotsTool === 'line' ? 'is-active' : ''}" data-action="dots-tool" data-tool="line">Линии</button>
          <button type="button" class="dots-tool ${this.dotsTool === 'erase' ? 'is-active' : ''}" data-action="dots-tool" data-tool="erase">Убрать точку</button>
          <button type="button" class="dots-tool" data-action="dots-undo-edge">Убрать линию</button>
          <button type="button" class="dots-tool" data-action="dots-clear">Очистить</button>
          <button type="button" class="dots-tool" data-action="dots-demo">Демо</button>
          <button type="button" class="dots-tool" data-action="dots-cancel">Отмена</button>
        </div>
        <div class="dots-editor-board">${this.dotsBoardSvg('editor', draft)}</div>
        <div class="dots-file-bar">
          <span>Набор букв:</span>
          <button type="button" class="dots-file-btn" data-action="dots-export">Скачать в файл</button>
          <button type="button" class="dots-file-btn" data-action="dots-import">Загрузить из файла</button>
          <input type="file" accept=".json,application/json" data-dots-import hidden />
        </div>
        <p class="dots-note">1) Поставь точки. 2) Соедини их линиями. Буква сохранится, когда у каждой точки будет линия.</p>
        ${this.dotsImportDialogTemplate()}
      </section>
    `;
  }

  private homeTemplate(): string {
    const totalLevels = (['letters', 'syllables', 'reading'] as Mode[]).reduce(
      (count, mode) => count + levelsFor(mode).length,
      0,
    );
    const mahjongDone = Object.keys(this.progress.completed).length;
    const learnedLetters = Object.values(this.progress.alphabet.stats).filter(
      (stats) => stats.correct > 0,
    ).length;
    const orderDone = ORDER_LEVELS.filter(
      (level) => (this.progress.order.bestStars[level.id] ?? 0) > 0,
    ).length;
    const redBallDone = RED_BALL_LEVELS.filter(
      (level) => (this.progress.redball[level.id] ?? 0) > 0,
    ).length;
    const mahjongTarget = resolveMahjongTarget(this.progress, this.mode);
    const mahjongContinue = mahjongTarget
      ? `Уровень ${mahjongTarget.index + 1}`
      : 'Играть';
    const orderTarget = resolveOrderTarget(this.progress);
    const orderContinue = orderTarget
      ? ORDER_LEVELS[orderTarget.index]?.title ?? 'Играть'
      : 'Играть';
    const redTarget = resolveRedBallTarget(this.progress);
    const redContinue = redTarget !== null ? `Уровень ${redTarget + 1}` : 'Играть';
    const dotsConfigured = this.dotsConfiguredCount();
    const dotsClean = countCleanDotsLetters(this.progress);

    type HomeCard = {
      key: string;
      title: string;
      subtitle: string;
      art: string;
      action: string;
      actionLabel: string;
      mode?: string;
      disabled?: boolean;
      tone: string;
    };
    const mainGames: HomeCard[] = [
      {
        key: 'alphabet', title: 'Азбука', subtitle: `${learnedLetters} из 33 букв`,
        art: 'А', action: 'home-alpha-mode', mode: '1', actionLabel: 'Учить', tone: 'alphabet',
      },
      {
        key: 'order', title: 'Порядок', subtitle: `${orderDone} из ${ORDER_LEVEL_COUNT} уровней`,
        art: 'А→Я', action: 'order-continue', actionLabel: orderContinue, tone: 'order',
      },
      {
        key: 'mahjong', title: 'Маджонг', subtitle: `${mahjongDone} из ${totalLevels} уровней`,
        art: 'БА', action: 'mahjong-continue', actionLabel: mahjongContinue, tone: 'mahjong',
      },
      {
        key: 'dots', title: 'Точки', subtitle: `${dotsConfigured} букв настроено · ${dotsClean} чистых`,
        art: '✦', action: 'dots-play', actionLabel: dotsConfigured ? 'Играть' : 'Настроить', tone: 'dots',
        disabled: dotsConfigured === 0,
      },
      {
        key: 'words', title: 'Слова', subtitle: 'собери слово по картинке', art: 'М', action: 'words', actionLabel: 'Играть',
        tone: 'words',
      },
    ];
    const bonusGames: HomeCard[] = this.settings.redBallEnabled
      ? [{
          key: 'redball', title: 'Красный шарик',
          subtitle: `${redBallDone} из ${RED_BALL_LEVEL_COUNT} · 5 🪙 = 3 сердечка`,
          art: '●', action: 'redball-continue', actionLabel: redContinue, tone: 'redball',
        }]
      : [];

    const card = (game: HomeCard) => `
      <article class="home-game-card ${game.tone}${game.disabled ? ' is-disabled' : ''}">
        <button type="button" class="home-game-main" data-action="${game.action || 'noop'}" ${game.mode ? `data-mode="${game.mode}"` : ''} ${game.disabled ? 'disabled' : ''}>
          <span class="home-game-art" aria-hidden="true">${game.art}</span>
          <span class="home-game-copy"><strong>${game.title}</strong><small>${game.subtitle}</small></span>
          <span class="home-game-arrow" aria-hidden="true">›</span>
        </button>
        <button type="button" class="home-game-play" data-action="${game.action || 'noop'}" ${game.mode ? `data-mode="${game.mode}"` : ''} ${game.disabled ? 'disabled' : ''}>${game.actionLabel}</button>
      </article>
    `;

    return `
      <section class="screen home-screen home-card-grid">
        <header class="child-home-topbar">
          <div class="child-home-left">
            <button type="button" class="child-home-tool" data-action="rules" aria-label="Правила">${icon('book')}<span>Правила</span></button>
            <button type="button" class="home-profile" data-action="profiles" aria-label="Профиль: ${this.escapeHtml(this.activeChild.name)}">
              <span aria-hidden="true">${this.activeChild.avatar}</span><span>${this.escapeHtml(this.activeChild.name)}</span>
            </button>
          </div>
          <div class="hub-brand"><h1>Буквы</h1><span>игры с буквами</span></div>
          <div class="child-home-right">
            ${this.walletPill()}
            <button type="button" class="child-home-tool" data-action="fullscreen" aria-label="Во весь экран" title="Во весь экран">${icon('expand')}<span>На весь экран</span></button>
            <button type="button" class="child-home-tool" data-action="settings" aria-label="Настройки">${icon('gear')}<span>Настройки</span></button>
          </div>
        </header>
        <main class="home-game-content">
          <h2 class="home-games-title">Во что поиграем?</h2>
          <section class="home-games-grid" aria-label="Основные игры">
            ${mainGames.map(card).join('')}
          </section>
          ${bonusGames.length ? `
            <section class="home-bonus-section" aria-labelledby="bonus-games-title">
              <div class="home-section-heading"><span class="home-section-icon">★</span><div><h2 id="bonus-games-title">Бонусные игры</h2><p>Игры для отдыха</p></div></div>
              <div class="home-bonus-grid">${bonusGames.map(card).join('')}</div>
            </section>
          ` : ''}
        </main>
      </section>
    `;
  }

  private levelsTemplate(): string {
    const levels = this.levels;
    const info = LEVEL_GROUPS[this.mode];
    const total = totalStars(levels, this.progress);
    const completed = levels.filter(
      (level) => (this.progress.completed[level.id] ?? 0) > 0,
    ).length;
    const currentIndex = firstUnfinishedIndex(levels, this.progress);

    const tabs = (['letters', 'syllables', 'reading'] as Mode[])
      .map(
        (mode) => `
          <button type="button" class="mode-tab ${
            this.mode === mode ? 'is-active' : ''
          }" data-action="set-mode" data-mode="${mode}" aria-pressed="${
            this.mode === mode
          }">${LEVEL_GROUPS[mode].title}</button>
        `,
      )
      .join('');

    const floorWord = (floors: number) =>
      floors === 1 ? 'этаж' : floors < 5 ? 'этажа' : 'этажей';

    let previousSection = '';
    const cards = levels
      .map((level, index) => {
        const unlocked =
          this.settings.debugMode ||
          isLevelUnlocked(index, levels, this.progress);
        const stars = this.progress.completed[level.id] ?? 0;
        const classes = [
          'level-card',
          unlocked ? '' : 'is-locked',
          stars > 0 ? 'is-done' : '',
          index === currentIndex ? 'is-current' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const label = `Уровень ${index + 1}, ${level.name}${
          unlocked ? '' : ', закрыт'
        }`;
        const layout = LAYOUTS[level.layoutId];
        const floors = layout
          ? Math.max(...layout.positions.map((position) => position.z)) + 1
          : 1;
        const header =
          level.section && level.section !== previousSection
            ? `<div class="level-section">${level.section}</div>`
            : '';
        previousSection = level.section ?? previousSection;

        return `${header}
          <button type="button" class="${classes}" data-action="start-level" data-level="${index}" aria-label="${label}">
            <span class="level-index">${index + 1}</span>
            <span class="level-floor">${floors} ${floorWord(floors)}</span>
            <span class="level-art">${this.layoutPreview(level)}</span>
            <span class="level-meta">
              <span class="level-name">${level.name}</span>
              <span class="level-stars">${this.starsMarkup(stars)}</span>
            </span>
            ${
              unlocked
                ? stars > 0
                  ? `<span class="level-check">${icon('check')}</span>`
                  : ''
                : `<span class="level-lock">${icon('lock')}</span>`
            }
          </button>
        `;
      })
      .join('');

    return `
      <section class="screen levels-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="mahjong" aria-label="К маджонгу">${icon('back')}</button>
          <div class="topbar-title">
            <h2>${info.title}</h2>
            <span>${completed} из ${levels.length} собрано</span>
          </div>
          <div class="level-pills">
            <div class="star-pill" aria-label="Всего звёзд: ${total}">${icon('star')}<span>${total}</span></div>
            <div class="hint-pill" aria-label="Подсказок: ${this.progress.hints}">${icon('bulb')}<span data-hint-count>${this.progress.hints}</span></div>
          </div>
        </header>
        <div class="mode-tabs" role="tablist" aria-label="Режим">${tabs}</div>
        <p class="mode-subtitle">${info.subtitle}${
          this.settings.debugMode ? ' · режим отладки: все уровни открыты' : ''
        }</p>
        ${
          this.mode === 'reading'
            ? this.starRuleTemplate(
                '3 звезды = 1 монетка. Читай слова и получай монетки',
              )
            : ''
        }
        <div class="level-grid">${cards}</div>
        <p class="screen-note">Кубик можно взять, только если сверху ничего нет и хотя бы одна длинная сторона свободна. За уровень даётся 3 сердца, а подсказки зарабатываются звёздами.</p>
      </section>
    `;
  }

  private profilesTemplate(): string {
    const cards = this.profiles.children
      .map((child) => {
        const active = child.id === this.activeChild.id;
        return `
          <button type="button" class="profile-card ${active ? 'is-active' : ''}" data-action="select-profile" data-id="${child.id}" aria-label="Играть за ${child.name}">
            <span class="profile-avatar" aria-hidden="true">${child.avatar}</span>
            <span class="profile-name">${this.escapeHtml(child.name)}</span>
            <span class="profile-points">🪙 ${child.progress.coins}</span>
            ${active ? '<span class="profile-now">сейчас</span>' : ''}
          </button>
        `;
      })
      .join('');

    return `
      <section class="screen profiles-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Домой">${icon('home')}</button>
          <div class="topbar-title">
            <h2>Кто играет?</h2>
            <span>выбери свой профиль</span>
          </div>
          <button type="button" class="icon-btn" data-action="settings" aria-label="Родителям" title="Родителям">${icon('gear')}</button>
        </header>
        <div class="profiles-grid">${cards}</div>
        <p class="screen-note">${this.profiles.children.length}/${MAX_PROFILES} профилей. Новые профили и аватарки — в «Родителям».</p>
      </section>
    `;
  }

  private mahjongTemplate(): string {
    const total = (['letters', 'syllables', 'reading'] as Mode[]).reduce(
      (count, mode) => count + levelsFor(mode).length,
      0,
    );
    const done = Object.keys(this.progress.completed).length;
    const stars = (['letters', 'syllables', 'reading'] as Mode[]).reduce(
      (sum, mode) => sum + totalStars(levelsFor(mode), this.progress),
      0,
    );
    const runUnlocked = this.isRunUnlocked();

    return `
      <section class="screen hub-screen mahjong-hub-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Домой">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Маджонг</h2>
            <span>${done} из ${total} уровней · ${stars} звёзд</span>
          </div>
          <div class="alphabet-top-actions">
            ${this.walletPill()}
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран">${icon('expand')}</button>
          </div>
        </header>
        <p class="hub-lead">Собирай пары букв, слогов и слов. Уровни открываются по очереди, а «Забег» — это несколько полей подряд.</p>
        <div class="hub-game-grid">
          <button type="button" class="hub-game-card" data-action="levels">
            <span class="hub-game-art">${icon('grid')}</span>
            <span class="hub-game-copy">
              <strong>Уровни</strong>
              <small>${done} из ${total} пройдено · ${stars} звёзд</small>
            </span>
          </button>
          <button type="button" class="hub-game-card ${runUnlocked ? '' : 'is-locked'}" data-action="run">
            <span class="hub-game-art">${icon('flag')}</span>
            <span class="hub-game-copy">
              <strong>Забег</strong>
              <small>${runUnlocked ? '3 сложности · 3–5 полей' : 'Откроется после 10 уровней'}</small>
            </span>
          </button>
        </div>
        <p class="screen-note">Правила маджонга — в разделе «Правила» на главной.</p>
      </section>
    `;
  }

  private orderLevelsTemplate(): string {
    const totalStars = ORDER_LEVELS.reduce(
      (sum, level) => sum + (this.progress.order.bestStars[level.id] ?? 0),
      0,
    );
    const currentId = this.progress.order.current?.levelId;
    const cards = ORDER_LEVELS.map((level, index) => {
      const stars = this.progress.order.bestStars[level.id] ?? 0;
      const current = currentId === level.id;
      return `
        <button type="button" class="order-level-card ${
          stars > 0 ? 'is-done' : ''
        } ${current ? 'is-current' : ''}" data-action="order-level" data-index="${index}" aria-label="Уровень ${index + 1}: ${level.title}${current ? ', продолжить' : ''}">
          <span class="order-level-number">${index + 1}</span>
          <span class="order-level-copy">
            <strong>${level.title}</strong>
            <small>${level.description}</small>
          </span>
          <span class="order-level-stars">${this.starsMarkup(stars)}</span>
          ${current ? '<span class="order-level-current">продолжить</span>' : ''}
        </button>
      `;
    }).join('');

    return `
      <section class="screen hub-screen order-levels-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Домой">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Порядок</h2>
            <span>${totalStars} из ${ORDER_LEVEL_COUNT * 3} звёзд</span>
          </div>
          <div class="alphabet-top-actions">
            ${this.walletPill()}
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран">${icon('expand')}</button>
          </div>
        </header>
        <p class="hub-lead">Собери буквы по алфавиту. Нажми две буквы, чтобы поменять их местами. Правильные буквы золотеют и защёлкиваются.</p>
        ${this.starRuleTemplate(
          'На уровнях 3–4 монетки пока не даются',
        )}
        <div class="order-levels-grid">${cards}</div>
        <p class="screen-note">Все уровни открыты. Ошибок на попытку — не больше пяти.</p>
      </section>
    `;
  }

  private orderTemplate(): string {
    const level = this.orderLevel;
    const target = this.alphabetOrderTarget();
    const nextIndex = this.alphabetOrderNextIndex();
    const nextLetter = nextIndex >= 0 ? target[nextIndex] : 'Готово';
    const hint = level.guide
      ? `<span class="alphabet-order-next">Следующая: <b id="order-next">${nextLetter}</b></span>`
      : '';
    return `
      <section class="screen order-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="order-levels" aria-label="К уровням">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Порядок</h2>
            <span>${level.title} · уровень ${this.orderLevelIndex + 1} из ${ORDER_LEVEL_COUNT}</span>
          </div>
          <div class="alphabet-top-actions">
            ${this.walletPill()}
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран">${icon('expand')}</button>
          </div>
        </header>
        ${
          this.orderLevelIndex >= 2
            ? this.starRuleTemplate(
                'Первое прохождение уровня 1–2 даёт звезду в монетку. 3 звезды = 1 монетка',
              )
            : ''
        }
        <div class="alphabet-question alphabet-order-question">
          <span class="alphabet-q-kicker">${level.description}</span>
          ${hint}
          <span class="alphabet-order-progress" id="order-progress">На месте: ${this.alphabetOrderPlacedCount()} / ${target.length}</span>
          <span class="alphabet-order-mistakes" id="order-mistakes">Ошибки: ${this.alphabetOrderMistakes} / ${level.maxMistakes}</span>
          <button type="button" class="mini-btn" data-action="order-hint">Подсказка</button>
        </div>
        <div class="alphabet-grid order-grid ${
          level.windowed ? 'order-grid-window' : ''
        }" id="order-grid">${this.alphabetOrderCards()}</div>
        <p class="alphabet-note">Нажми две буквы, чтобы поменять их местами. Буквы на своих местах защёлкиваются.</p>
        ${
          this.alphabetOrderDone
            ? this.orderSuccessTemplate()
            : this.alphabetOrderFailed
              ? this.alphabetOrderFailTemplate()
              : ''
        }
      </section>
    `;
  }

  private renderOrderGame(): void {
    if (!this.orderTarget.length) {
      this.initOrderLevel(this.orderLevelIndex, true);
    }
    this.root.innerHTML = this.orderTemplate();
    this.syncFullscreenButtons();
  }

  private alphabetTemplate(): string {
    if (this.alphabetPictures.size === 0) this.prepareAlphabet();
    let mode = this.alphabetMode;
    if (mode === 4 && !ALPHABET_FIND_PICTURE_ENABLED) {
      mode = 1;
      this.alphabetMode = 1;
    }
    const allLabels: Array<{
      id: AlphabetMode;
      title: string;
      icon: IconName;
    }> = [
      { id: 1, title: 'Обучение', icon: 'book' },
      { id: 2, title: 'Найди букву', icon: 'search' },
      { id: 3, title: 'Буква по картинке', icon: 'chat' },
      { id: 4, title: 'Найди картинку', icon: 'image' },
    ];
    const labels = allLabels.filter(
      (item) => ALPHABET_FIND_PICTURE_ENABLED || item.id !== 4,
    );
    const tabs = labels
      .map(
        (item) =>
          `<button type="button" class="alphabet-tab ${
            mode === item.id ? 'is-active' : ''
          }" data-action="alphabet-mode" data-mode="${
            item.id
          }" aria-pressed="${mode === item.id}" title="${item.title}">
            <span class="alphabet-tab-icon">${icon(item.icon)}</span>
            <span class="alphabet-tab-label">${item.title}</span>
          </button>`,
      )
      .join('');

    const cards = ALPHABET_DATA.map(({ letter }, index) => {
      const word = this.alphabetPictures.get(letter);
      return `
        <button type="button" class="alphabet-card${mode === 3 ? ' alphabet-letter-only-card' : ''}" data-action="alphabet-letter" data-letter="${letter}" style="--accent:${letterAccent(letter)}" aria-label="Буква ${letter}${word ? `, ${word.word.toLowerCase()}` : ''}">
          <span class="alphabet-card-letter">${letter}</span>
          ${mode === 3 ? '' : `<span class="alphabet-card-picture ${
            word?.art ? 'has-art' : ''
          }" aria-hidden="true">${
            word?.art
              ? `<img class="alphabet-card-art" src="${this.artSrc(word, 'card')}" alt="">`
              : word?.emoji ?? '•'
          }</span>
          <span class="alphabet-card-index" aria-hidden="true">${index + 1}</span>`}
        </button>
      `;
    }).join('');

    const target = this.alphabetTarget;
    const pictureOptions =
      mode === 4
        ? `<div class="alphabet-picture-grid">${this.alphabetOptions
            .map(
              (word) =>
                `<button type="button" class="alphabet-picture-card ${
                  word.art ? 'has-art' : ''
                }" data-action="alphabet-picture" data-word="${
                  word.word
                }" aria-label="${word.word.toLowerCase()}">${
                  word.art
                    ? `<img class="alphabet-picture-img" src="${this.artSrc(
                        word,
                        'card',
                      )}" alt="">`
                    : word.emoji
                }</button>`,
            )
            .join('')}</div>`
        : '';

    const question =
      mode === 1
          ? `<div class="alphabet-question is-simple"><span>Нажми на букву — услышишь слово</span></div>`
          : `<div class="alphabet-question">
               <span class="alphabet-q-kicker">${
                 mode === 2
                   ? 'Найди букву'
                    : mode === 3
                      ? 'Найди первую букву'
                     : 'Найди картинку на букву'
               }</span>
                ${
                  mode === 3 && target
                    ? `<span class="alphabet-q-picture ${
                       target.word.art ? 'has-art' : ''
                     }" aria-hidden="true">${
                       target.word.art
                         ? `<img class="alphabet-q-art" src="${this.artSrc(
                             target.word,
                             'large',
                           )}" alt="">`
                         : target.word.emoji
                      }</span><span class="alphabet-q-word">${this.escapeHtml(target.word.word.toLowerCase())}</span>`
                   : ''
               }
               ${
                 mode === 4 && target
                   ? `<span class="alphabet-q-letter" style="--accent:${letterAccent(target.letter)}" aria-hidden="true">${target.letter}</span>`
                   : ''
               }
               <button type="button" class="round-btn alphabet-q-sound" data-action="alphabet-replay" aria-label="Послушать ещё раз" title="Послушать ещё раз">${icon('sound')}</button>
               <span class="alphabet-q-hint" id="alphabet-hint-text"></span>
             </div>`;

    return `
      <section class="screen alphabet-screen">
        <header class="topbar alphabet-topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Назад">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Азбука</h2>
            <span>${labels.find((item) => item.id === mode)?.title ?? ''}</span>
          </div>
          <div class="alphabet-top-actions">
            ${this.walletPill()}
            ${
              mode === 2
                ? `<button type="button" class="hints-toggle ${
                    this.settings.alphabetHints ? 'is-on' : ''
                  }" data-action="alphabet-hints" aria-pressed="${this.settings.alphabetHints}" title="Подсказки">
                    ${icon('bulb')}<span>${this.settings.alphabetHints ? 'Подсказки вкл' : 'Подсказки выкл'}</span>${
                      this.settings.alphabetHints
                        ? ''
                        : `<b class="hints-streak" aria-label="Серия ${this.progress.coinStreak} из ${COIN_STARS}">${this.progress.coinStreak}/${COIN_STARS}</b>`
                    }
                  </button>`
                : ''
            }
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран" title="Во весь экран">${icon('expand')}</button>
          </div>
        </header>
        <div class="alphabet-mode-bar">
          <div class="alphabet-tabs" role="tablist" aria-label="Режим азбуки">${tabs}</div>
          <span class="alphabet-bonus-progress">Бонус: <b id="alphabet-bonus-progress">${this.progress.alphabet.bonusProgress} / 10</b></span>
        </div>
        ${question}
        ${mode === 4 ? pictureOptions : `<div class="alphabet-grid">${cards}</div>`}
        <p class="alphabet-note">${
          mode === 1
            ? 'Картинки меняются при каждом входе. Нажми на букву — услышишь букву и слово.'
            : this.settings.alphabetHints
              ? 'Если не получается — через 3 секунды придёт подсказка.'
              : 'Подсказки выключены в «Родителям».'
        }</p>
      </section>
    `;
  }

  private runTemplate(): string {
    const cards = DIFFICULTY_LIST.map((config) => {
      const floors =
        config.minFloors === config.maxFloors
          ? `${config.minFloors} эт.`
          : `${config.minFloors}–${config.maxFloors} эт.`;
      const fieldsWord =
        config.fields === 1 ? 'поле' : config.fields < 5 ? 'поля' : 'полей';
      return `
        <button type="button" class="run-card" data-action="start-run" data-difficulty="${config.id}">
          <span class="run-card-count">${config.fields}</span>
          <span class="run-card-body">
            <strong>${config.title}</strong>
            <span>${config.fields} ${fieldsWord} · ${config.minTiles}–${config.maxTiles} кубиков · ${floors}</span>
            <small>${config.content}</small>
          </span>
          <span class="run-card-arrow">${icon('next')}</span>
        </button>
      `;
    }).join('');

    return `
      <section class="screen run-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="mahjong" aria-label="К маджонгу">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Забег</h2>
            <span>выбери сложность</span>
          </div>
          <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран" title="Во весь экран">${icon('expand')}</button>
        </header>
        <p class="run-lead">Забег — это 3–5 полей подряд. Сердца общие на весь забег, подсказки тоже. После последнего поля — итог.</p>
        <div class="run-grid">${cards}</div>
        <p class="screen-note">Поля собираются из знакомых силуэтов и слов. Каждый забег — новая раскладка.</p>
      </section>
    `;
  }

  private rulesTemplate(): string {
    return `
      <section class="screen rules-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Назад">${icon('back')}</button>
          <div class="topbar-title">
            <h2>Правила</h2>
            <span>как играть и как зарабатывать звёзды</span>
          </div>
          <button type="button" class="icon-btn" data-action="settings" aria-label="Родителям">${icon('gear')}</button>
        </header>

        <div class="rules-card rules-intro">
          <span class="rules-badge">${icon('sparkle')}</span>
          <div>
            <h3>Игры на главной</h3>
            <p><strong>Азбука</strong> — 33 буквы, картинки и слова. <strong>Маджонг</strong> — уровни и «Забег» с кубиками. <strong>Порядок</strong> — собери буквы по алфавиту. <strong>Точки</strong> — соедини точки и узнай букву. <strong>Красный шарик</strong> — игра-награда за звёзды.</p>
            <p>Карточка «Продолжить» возвращает в последнюю игру, а «Порядок» помнит недостроенное поле.</p>
          </div>
        </div>

        <div class="rules-grid">
          <article class="rules-card">
            <h3>${icon('grid')} Свободный кубик</h3>
            <p>Кубик можно взять, если:</p>
            <ul>
              <li><strong>сверху</strong> на нём ничего не лежит;</li>
              <li><strong>слева или справа</strong> свободна хотя бы одна длинная сторона.</li>
            </ul>
            <p>Свободные кубики яркие и приподняты. Закрытые — тусклые: их нельзя нажать.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('grid')} Домик на 4 кубика</h3>
            <p>Свободный кубик сначала едет в домик. Если в домике уже есть такая же буква, слог или слово — пара собирается и красиво рассыпается.</p>
            <p>В домике всего 4 места. Пятой плитки нет: если четвёртая не образовала пару, сердечко сгорает, а старый кубик возвращается на поле.</p>
            <p>Кубик из домика нажатием не возвращается — для этого нужен бонус.</p>
          </article>

          <article class="rules-card rules-hearts">
            <h3>${icon('heart')} Сердечки</h3>
            <p>На каждый уровень даётся <strong>3 сердца</strong>. Сердечко теряется, когда домик заполняется без пары.</p>
            <p>Нажатие на закрытый кубик сердечко не отнимает — игра только показывает, что кубик занят.</p>
            <p>Когда сердца заканчиваются — «Почти!». Уровень можно начать заново, а прогресс и открытые уровни останутся.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('star')} Звёзды</h3>
            <p><strong>3 звезды</strong> — уровень пройден без подсказок и без потери сердечек.</p>
            <p><strong>2 звезды</strong> — не больше 2 подсказок и не больше 1 потерянного сердечка.</p>
            <p><strong>1 звезда</strong> — уровень пройден, но с подсказками или потерями.</p>
            <p>Звёзды — это рекорд. Если пройти уровень лучше, рекорд обновится.</p>
          </article>

          <article class="rules-card rules-hints">
            <h3>${icon('bulb')} Подсказки</h3>
            <p>Подсказка подсвечивает подходящую пару. Она стоит <strong>1 подсказку</strong>.</p>
            <p>Сначала даётся <strong>3 подсказки</strong>. Новые дают за звёзды: 3 звезды — +3, 2 звезды — +2, 1 звезда — +1. Если улучшить свой рекорд, добавится разница.</p>
            <p>Больше <strong>${MAX_HINTS}</strong> подсказок не копится. Подсказка уменьшает звёзды, поэтому её лучше беречь.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('sparkle')} Победа и проигрыш</h3>
            <p><strong>Победа:</strong> все пары собраны, поле пустое.</p>
            <p><strong>Проигрыш:</strong> закончились сердечки. Это не сбрасывает прогресс — просто попробуй ещё раз.</p>
            <p>Если свободных пар не осталось, игра сама вернёт кубики из домика и перемешает поле.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('sort')} Порядок</h3>
            <p>Нажми две буквы — они поменяются местами. Буква, вставшая на своё место, золотеет и защёлкивается.</p>
            <p>Четыре уровня: с цифрами и картинками, без цифр, только буквы, поле из 10 букв. Ошибок за попытку — не больше пяти.</p>
            <p>Звёзды: без ошибок — 3, одна-две ошибки — 2, больше — 1. Уровень помнит недостроенное поле, пока ты не вернёшься.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('bulb')} Точки</h3>
            <p>Взрослый в разделе «Точки» → «Родителям» рисует букву на клетчатой сетке 12×16: ставит точки и соединяет их линиями.</p>
            <p>Ребёнок соединяет точки. Порядок и направление линий не важны — засчитывается только форма буквы. Ошибочная линия мигает красным, но игру не прерывает.</p>
            <p>Звёзды: без ошибок — 3, одна-две ошибки — 2, больше — 1. Лучший результат по букве сохраняется.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('flag')} Забег</h3>
            <p>Забег — это 3–5 полей подряд. Сердца и подсказки общие на весь забег.</p>
            <p>Перед стартом выбери сложность: «Спокойный», «Обычный» или «Сложный». Чем сложнее, тем выше множитель очков.</p>
            <p>После каждого поля показывается счёт. После последнего — итог забега. Открытые уровни и основной прогресс не меняются.</p>
            <p>Бонусы: «Перемешать» и «Вернуть из домика». На старте по одному; +1 за 3 звезды или чистое поле, максимум 3.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('chat')} Три раздела маджонга</h3>
            <ul>
              <li><strong>Буквы</strong> — 50 уровней: от одной площадки до трёх этажей. В конце появляются слоги.</li>
              <li><strong>Слоги</strong> — 50 уровней: гласные, согласные, вперемешку и слова из трёх букв.</li>
              <li><strong>Чтение</strong> — 50 уровней: картинки, потом слово + картинка.</li>
            </ul>
            <p>Уровни открываются по порядку. Режим отладки в «Родителям» открывает всё сразу.</p>
          </article>

          <article class="rules-card">
            <h3>${icon('gear')} Родителям</h3>
            <p>В разделе «Родителям» можно выключить испытание с сердечками, включить режим отладки, изменить голос, скорость и поощрение.</p>
            <p>Прогресс хранится только на этом устройстве. Игра работает без интернета.</p>
          </article>
        </div>

        <div class="rules-actions">
          <button type="button" class="primary-btn" data-action="home">Понятно, играть</button>
        </div>
      </section>
    `;
  }

  private formatParentDate(value: string): string {
    if (!value) return 'ещё не было';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'ещё не было';
    return date.toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  private parentLetterDetailTemplate(card: LetterProgressCard): string {
    const sources = orderedLetterSources(card).map((source) => {
      const sourceProgress = card.sources[source];
      return `
        <div class="parent-source-cell">
          <span>${this.escapeHtml(
            PARENT_SOURCE_LABELS[source] ?? source,
          )}</span>
          <b>${sourceProgress?.successes ?? 0}</b>
          <small>из ${sourceProgress?.attempts ?? 0}</small>
        </div>
      `;
    }).join('');
    const contexts = card.contexts.length
      ? card.contexts
          .map(
            (context) => `
              <span class="parent-context-chip">
                ${this.escapeHtml(context.token)}
                <b>${context.successes}</b>
                <small>${context.kind === 'syllable' ? 'слог' : 'слово'}</small>
              </span>
            `,
          )
          .join('')
      : '<span class="parent-detail-empty">Пока нет слогов и слов с этой буквой.</span>';
    return `
      <div class="parent-letter-detail is-${PARENT_STATUS_TONE[card.status]}" role="region" aria-label="Буква ${card.letter}">
        <div class="parent-detail-head">
          <span class="parent-detail-glyph">${card.letter}</span>
          <div class="parent-detail-title">
            <h4>Буква ${card.letter}</h4>
            <span>Статус: ${card.status}</span>
          </div>
          <button type="button" class="parent-detail-close" data-action="parent-letter-close" aria-label="Закрыть карточку буквы ${card.letter}">×</button>
        </div>

        <div class="parent-detail-block">
          <div class="parent-detail-row">
            <span>Прямое узнавание</span>
            <b>${card.directSuccesses}</b>
            <small>из ${card.directAttempts} попыток</small>
          </div>
          <span class="parent-detail-caption">По источникам</span>
          <div class="parent-source-grid">${sources}</div>
        </div>

        <div class="parent-detail-block">
          <span class="parent-detail-caption">Слоги и слова с этой буквой</span>
          <div class="parent-context-list">${contexts}</div>
        </div>

        <p class="parent-detail-seen">Последний раз: ${this.formatParentDate(card.lastSeen)}</p>
      </div>
    `;
  }

  private parentTokensTemplate(): string {
    const tokens = learnedTokens(this.progress.learning);
    const body = tokens.length
      ? `<div class="parent-token-list">${tokens
          .map(
            (token) => `
              <div class="parent-token-row is-${token.kind}">
                <span class="parent-token-word">${this.escapeHtml(token.token)}</span>
                <span class="parent-token-kind">${token.kind === 'syllable' ? 'слог' : 'слово'}</span>
                <span class="parent-token-success">успехов: ${token.successes}</span>
                ${
                  token.wordPicture
                    ? '<span class="parent-token-flag">слово + картинка</span>'
                    : ''
                }
              </div>
            `,
          )
          .join('')}</div>`
      : '<p class="parent-detail-empty">Пока нет освоенных слогов и слов. Они появятся после пар в маджонге и чтения с картинкой.</p>';
    return `
      <section class="parent-tokens" aria-labelledby="parent-tokens-title">
        <div class="parent-section-head">
          <h4 id="parent-tokens-title">Слоги и слова</h4>
          <span>${tokens.length}</span>
        </div>
        ${body}
      </section>
    `;
  }

  private parentProgressTemplate(): string {
    const cards = buildLetterCards(this.progress.learning);
    const counts = countLetterStatuses(cards);
    const totals = learningTotals(this.progress.learning);
    const visible = filterLetterCards(cards, this.parentFilter);
    const selected = this.parentLetter
      ? cards.find((card) => card.letter === this.parentLetter) ?? null
      : null;
    const learnedLetters = cards.length - counts['не знакомится'];
    const totalCards = [
      ['Прямое узнавание', totals.directRecognition, 'буква по звуку или картинке'],
      ['Слоги', totals.syllables, 'успешных чтений'],
      ['Слова', totals.words, 'успешных чтений'],
      ['Слово + картинка', totals.wordPicture, 'прочитано с картинкой'],
      ['Порядок', totals.order, 'мест в последовательности'],
      ['Точки', totals.dots, 'начертаний'],
    ] as const;

    return `
      <section class="parent-progress" aria-labelledby="parent-progress-title">
        <div class="parent-progress-head">
          <div>
            <span class="parent-kicker">Учебный прогресс</span>
            <h3 id="parent-progress-title">Что уже получается</h3>
          </div>
          <span class="parent-learned">${learnedLetters} из ${cards.length} букв</span>
        </div>

        <div class="parent-status-summary">
          ${LETTER_STATUS_ORDER.map(
            (status) => `
              <div class="parent-status-stat is-${PARENT_STATUS_TONE[status]}">
                <span>${status}</span>
                <b>${counts[status]}</b>
              </div>
            `,
          ).join('')}
        </div>

        <div class="parent-totals">
          ${totalCards
            .map(
              ([label, value, note]) => `
                <div class="parent-total-cell">
                  <span>${label}</span>
                  <b>${value}</b>
                  <small>${note}</small>
                </div>
              `,
            )
            .join('')}
        </div>

        <div class="parent-filters" role="group" aria-label="Фильтр букв по статусу">
          <button type="button" class="parent-chip ${
            this.parentFilter === 'all' ? 'is-active' : ''
          }" data-action="parent-filter" data-filter="all" aria-pressed="${
            this.parentFilter === 'all'
          }">Все <b>${cards.length}</b></button>
          ${LETTER_STATUS_ORDER.map(
            (status) => `
              <button type="button" class="parent-chip is-${PARENT_STATUS_TONE[status]} ${
                this.parentFilter === status ? 'is-active' : ''
              }" data-action="parent-filter" data-filter="${status}" aria-pressed="${
                this.parentFilter === status
              }">${status} <b>${counts[status]}</b></button>
            `,
          ).join('')}
        </div>

        <div class="parent-letter-grid">
          ${visible
            .map(
              (card) => `
                <button type="button" class="parent-letter-card is-${
                  PARENT_STATUS_TONE[card.status]
                } ${this.parentLetter === card.letter ? 'is-selected' : ''}"
                  data-action="parent-letter" data-letter="${card.letter}"
                  aria-pressed="${this.parentLetter === card.letter}"
                  aria-label="Буква ${card.letter}, статус ${card.status}, прямое узнавание ${card.directSuccesses}, контекст ${card.contexts.length}">
                  <span class="parent-letter-glyph">${card.letter}</span>
                  <span class="parent-letter-status">${card.status}</span>
                  <span class="parent-letter-counts">
                    <span>прямо ${card.directSuccesses}</span>
                    <span>контекст ${card.contexts.length}</span>
                  </span>
                </button>
              `,
            )
            .join('')}
        </div>
        ${
          visible.length === 0
            ? '<p class="parent-detail-empty">В этом статусе пока нет букв.</p>'
            : ''
        }

        ${selected ? this.parentLetterDetailTemplate(selected) : ''}

        ${this.parentTokensTemplate()}
      </section>
    `;
  }

  private parentPaneTemplate(): string {
    switch (this.parentPane) {
      case 'sound':
        return this.parentSoundPaneTemplate();
      case 'praise':
        return this.parentPraisePaneTemplate();
      case 'games':
        return this.parentGamesPaneTemplate();
      case 'app':
        return this.parentAppPaneTemplate();
      default:
        return this.parentChildrenPaneTemplate();
    }
  }

  private parentChildrenPaneTemplate(): string {
    const children = this.profiles.children
      .map((child) => {
        const cards = buildLetterCards(child.progress.learning);
        const counts = countLetterStatuses(cards);
        const learned = cards.length - counts['не знакомится'];
        const strong = counts['закрепляет'] + counts['уверенно знает'];
        const active = child.id === this.activeChild.id;
        return `
          <button type="button" class="parent-child-card ${active ? 'is-active' : ''}"
            data-action="parent-child" data-id="${child.id}"
            aria-label="Анкета ребёнка ${this.escapeHtml(child.name)}">
            <span class="parent-child-avatar" aria-hidden="true">${child.avatar}</span>
            <span class="parent-child-copy">
              <strong>${this.escapeHtml(child.name)}</strong>
              <small>${learned} из 33 букв · ${strong} закрепляет</small>
              <small>🪙 ${child.progress.coins} · до монетки ${starsToNextCoin(child.progress)} ⭐</small>
            </span>
            <span class="parent-child-stars">🪙 ${child.progress.coins}</span>
            ${active ? '<span class="parent-child-now">сейчас</span>' : ''}
            <span class="parent-child-chevron" aria-hidden="true">${icon('next')}</span>
          </button>
        `;
      })
      .join('');
    return `
      <div class="parent-home-head">
        <div>
          <span class="parent-kicker">Дети</span>
          <h3>Анкеты детей</h3>
        </div>
        <span class="parent-home-count">${this.profiles.children.length} / ${MAX_PROFILES}</span>
      </div>
      <p class="parent-home-lead">Учебный прогресс хранится в анкете каждого ребёнка отдельно. Общие настройки устройства — в меню слева.</p>
      <div class="parent-child-grid">${children}</div>
      <div class="profile-add parent-add-child">
        <h4>Добавить ребёнка</h4>
        <input type="text" data-setting="newChildName" maxlength="20" value="${this.escapeHtml(this.newChildName)}" placeholder="Имя ребёнка">
        <div class="avatar-picker">
          ${PROFILE_AVATARS.map(
            (avatar) =>
              `<button type="button" class="avatar-choice ${this.newChildAvatar === avatar ? 'is-active' : ''}" data-action="new-child-avatar" data-avatar="${avatar}" aria-label="Аватар ${avatar}">${avatar}</button>`,
          ).join('')}
        </div>
        <button type="button" class="mini-btn" data-action="add-child" ${this.profiles.children.length >= MAX_PROFILES ? 'disabled' : ''}>Добавить ребёнка</button>
      </div>
    `;
  }

  private parentSoundPaneTemplate(): string {
    return `
      <div class="settings-pane-head">
        <h3>Звук и произношение</h3>
        <p>Голос, повторы и скорость звучания букв.</p>
      </div>
      <label class="setting-row">
        <span class="setting-copy">
          <strong>Звук и голос</strong>
          <small>Щелчки, стук, колокольчики и произношение букв</small>
        </span>
        <span class="switch-wrap">
          <input type="checkbox" data-setting="sound" ${this.settings.sound ? 'checked' : ''}>
          <span class="switch" aria-hidden="true"></span>
        </span>
      </label>
      <label class="setting-row">
        <span class="setting-copy">
          <strong>Проговаривать после пары</strong>
          <small>Буква или слог, пауза и простое слово</small>
        </span>
        <span class="switch-wrap">
          <input type="checkbox" data-setting="voice" ${this.settings.voice ? 'checked' : ''}>
          <span class="switch" aria-hidden="true"></span>
        </span>
      </label>
      <label class="setting-row">
        <span class="setting-copy">
          <strong>Просить повторить</strong>
          <small>Показать большую букву и подождать, пока ребёнок скажет её вслух</small>
        </span>
        <span class="switch-wrap">
          <input type="checkbox" data-setting="askRepeat" ${this.settings.askRepeat ? 'checked' : ''}>
          <span class="switch" aria-hidden="true"></span>
        </span>
      </label>
      <div class="setting-row setting-row-range">
        <span class="setting-copy">
          <strong>Скорость буквы</strong>
          <small>Левее — протяжнее, правее — быстрее</small>
        </span>
        <div class="range-wrap">
          <input type="range" data-setting="voiceRate" min="0.7" max="1.15" step="0.05" value="${this.settings.voiceRate.toFixed(2)}">
          <output data-voice-rate>${this.settings.voiceRate.toFixed(2)}×</output>
        </div>
      </div>
      <div class="voice-preview-row">
        <button type="button" class="mini-btn" data-action="voice-preview" data-token="А" data-kind="letter">Проверить «А»</button>
        <button type="button" class="mini-btn" data-action="voice-preview" data-token="ОН" data-kind="syllable">Проверить «ОН»</button>
      </div>
    `;
  }

  private parentPraisePaneTemplate(): string {
    return `
      <div class="settings-pane-head">
        <h3>Поощрение</h3>
        <p>Что ребёнок слышит после пары или в конце уровня.</p>
      </div>
      <div class="voice-lab">
        <label class="praise-field">
          <span class="praise-label">Фраза поощрения</span>
          <input type="text" data-setting="praiseText" maxlength="80" value="${this.escapeHtml(this.settings.praiseText)}" placeholder="Молодец!">
        </label>
        <div class="preset-row">
          <button type="button" class="mini-btn" data-action="praise-preset" data-text="Молодец!">Молодец!</button>
          <button type="button" class="mini-btn" data-action="praise-preset" data-text="Умница!">Умница!</button>
          <button type="button" class="mini-btn" data-action="praise-preset" data-text="Ты справился!">Ты справился!</button>
          <button type="button" class="mini-btn" data-action="praise-preset" data-text="Супер!">Супер!</button>
        </div>
        <div class="praise-actions">
          <button type="button" class="mini-btn" data-action="praise-preview">Прослушать</button>
          <button type="button" class="mini-btn ${this.recording ? 'is-recording' : ''}" data-action="praise-record">${this.recording ? 'Стоп' : 'Записать голос'}</button>
          ${this.settings.praiseAudio ? '<button type="button" class="mini-btn mini-btn-danger" data-action="praise-clear">Удалить запись</button>' : ''}
        </div>
        <p class="setting-note">
          ${
            this.settings.praiseAudio
              ? 'Сейчас играет ваша запись. Она хранится только на этом устройстве.'
              : 'Пока используется системный голос. Запишите своё поощрение: живой голос звучит теплее и не зависит от планшета.'
          }
        </p>
        <label class="setting-row setting-row-plain">
          <span class="setting-copy">
            <strong>Хвалить после каждой пары</strong>
            <small>Иначе поощрение звучит в конце уровня</small>
          </span>
          <span class="switch-wrap">
            <input type="checkbox" data-setting="praiseEveryPair" ${this.settings.praiseEveryPair ? 'checked' : ''}>
            <span class="switch" aria-hidden="true"></span>
          </span>
        </label>
      </div>
    `;
  }

  private parentGamesPaneTemplate(): string {
    return `
      <div class="settings-pane-head">
        <h3>Игры и подсказки</h3>
        <p>Сложность, помощь и доступность игр.</p>
      </div>
      <label class="setting-row">
        <span class="setting-copy">
          <strong>Испытание с сердечками</strong>
          <small>3 сердца. Домик без пары отнимает сердце; на нуле уровень начинается заново.</small>
        </span>
        <span class="switch-wrap">
          <input type="checkbox" data-setting="strictMode" ${this.settings.strictMode ? 'checked' : ''}>
          <span class="switch" aria-hidden="true"></span>
        </span>
      </label>
      <label class="setting-row">
        <span class="setting-copy">
          <strong>Награды за звёзды в маджонге</strong>
          <small>Подсказки и бонусы за уровни и поля. Выключите, если ребёнок зарабатывает их в азбуке.</small>
        </span>
        <span class="switch-wrap">
          <input type="checkbox" data-setting="earnHintsInMahjong" ${this.settings.earnHintsInMahjong ? 'checked' : ''}>
          <span class="switch" aria-hidden="true"></span>
        </span>
      </label>
      <label class="setting-row">
        <span class="setting-copy">
          <strong>Подсказки в азбуке</strong>
          <small>Через 3 секунды — слово, ещё через 3 — мигание буквы. Если выключить, останутся только вопросы.</small>
        </span>
        <span class="switch-wrap">
          <input type="checkbox" data-setting="alphabetHints" ${this.settings.alphabetHints ? 'checked' : ''}>
          <span class="switch" aria-hidden="true"></span>
        </span>
      </label>
      <label class="setting-row">
        <span class="setting-copy">
          <strong>Номера букв в «Порядке»</strong>
          <small>Показывать 1, 2, 3… на первом уровне. На остальных уровнях цифр нет.</small>
        </span>
        <span class="switch-wrap">
          <input type="checkbox" data-setting="alphabetOrderNumbers" ${this.settings.alphabetOrderNumbers ? 'checked' : ''}>
          <span class="switch" aria-hidden="true"></span>
        </span>
      </label>
      <label class="setting-row">
        <span class="setting-copy">
          <strong>Игра-награда «Красный шарик»</strong>
          <small>Показывать игру за очки азбуки на главном экране.</small>
        </span>
        <span class="switch-wrap">
          <input type="checkbox" data-setting="redBallEnabled" ${this.settings.redBallEnabled ? 'checked' : ''}>
          <span class="switch" aria-hidden="true"></span>
        </span>
      </label>
      <label class="setting-row">
        <span class="setting-copy">
          <strong>Режим отладки</strong>
          <small>Открыть все уровни, «Забег» и «Красный шарик» без затрат. Для проверки контента.</small>
        </span>
        <span class="switch-wrap">
          <input type="checkbox" data-setting="debugMode" ${this.settings.debugMode ? 'checked' : ''}>
          <span class="switch" aria-hidden="true"></span>
        </span>
      </label>
    `;
  }

  private parentAppPaneTemplate(): string {
    return `
      <div class="settings-pane-head">
        <h3>Приложение</h3>
        <p>Версия, обновление и локальность данных.</p>
      </div>
      <div class="update-zone">
        <button type="button" class="mini-btn" data-action="force-update">Обновить игру</button>
        <span class="version-label">Версия ${APP_VERSION}</span>
        <p class="setting-note">Если открылась старая версия — нажмите «Обновить игру». Нужен интернет; прогресс сохранится.</p>
      </div>
      <div class="about">
        <h3>Про голос</h3>
        <p>Игра использует локальные записи букв и слогов. Поощрение можно записать своим голосом — оно останется на устройстве. Системный голос зависит от планшета.</p>
        <p>Распознавания речи пока нет: игра не проверяет произношение, а даёт время сказать вслух. Следующий шаг — локальное распознавание речи.</p>
        <p>Версия ${APP_VERSION} · работает офлайн после установки.</p>
      </div>
    `;
  }

  private settingsTemplate(): string {
    const panes = [
      ['children', 'Дети', 'профили и прогресс'],
      ['sound', 'Звук и речь', 'голос и повторы'],
      ['praise', 'Поощрение', 'фраза и запись'],
      ['games', 'Игры', 'сложность и подсказки'],
      ['app', 'Приложение', 'версия и данные'],
    ] as const;
    const nav = panes
      .map(
        ([id, label, meta]) => `
          <button type="button" class="settings-nav-item ${
            this.parentPane === id ? 'is-active' : ''
          }" data-action="parent-pane" data-pane="${id}" aria-current="${
            this.parentPane === id ? 'page' : 'false'
          }">
            <span>${label}</span>
            <small>${meta}</small>
          </button>
        `,
      )
      .join('');
    return `
      <section class="screen settings-screen parent-home-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="home" aria-label="Домой">${icon('home')}</button>
          <div class="topbar-title">
            <h2>Родителям</h2>
            <span>дети, звук и настройки</span>
          </div>
          <div class="alphabet-top-actions">
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран" title="Во весь экран">${icon('expand')}</button>
            <button type="button" class="icon-btn" data-action="force-update" aria-label="Обновить игру" title="Обновить игру">${icon('replay')}</button>
          </div>
        </header>

        <div class="settings-shell parent-settings-shell">
          <nav class="settings-nav" aria-label="Разделы настроек">${nav}</nav>
          <div class="settings-pane parent-home-card">${this.parentPaneTemplate()}</div>
        </div>
      </section>
    `;
  }

  private parentChildTemplate(): string {
    const child = this.activeChild;
    const renaming = this.renameChildId === child.id;
    return `
      <section class="screen settings-screen parent-child-screen">
        <header class="topbar">
          <button type="button" class="icon-btn" data-action="settings" aria-label="К родителям">${icon('back')}</button>
          <div class="topbar-title">
            <h2>${child.avatar} ${this.escapeHtml(child.name)}</h2>
            <span>учебный прогресс ребёнка</span>
          </div>
          <div class="alphabet-top-actions">
            ${this.walletPill()}
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран" title="Во весь экран">${icon('expand')}</button>
          </div>
        </header>

        <div class="settings-card">
          <div class="parent-child-tools">
            <button type="button" class="mini-btn" data-action="rename-child" data-id="${child.id}">Переименовать</button>
            <button type="button" class="mini-btn mini-btn-danger" data-action="delete-child" data-id="${child.id}" ${this.profiles.children.length <= 1 ? 'disabled' : ''}>${this.deleteChildId === child.id ? 'Точно удалить?' : 'Удалить ребёнка'}</button>
          </div>
          ${
            renaming
              ? `<div class="profile-rename-row parent-rename-row">
                   <input type="text" data-setting="renameChildName" maxlength="20" value="${this.escapeHtml(this.renameChildName)}" placeholder="Новое имя" aria-label="Новое имя ребёнка">
                   <button type="button" class="mini-btn" data-action="save-child-name">Сохранить</button>
                   <button type="button" class="mini-btn" data-action="cancel-child-name">Отмена</button>
                 </div>`
              : ''
          }
          ${this.parentProgressTemplate()}

          <section class="parent-child-data" aria-labelledby="parent-child-data-title">
            <div class="parent-section-head">
              <h4 id="parent-child-data-title">Очки и бонусы</h4>
              <span>${child.name}</span>
            </div>
            <div class="alphabet-stats-top">
              <span>Очки: <b>${this.progress.alphabet.points}</b></span>
              <span>Бонусы: <b>${this.progress.alphabet.bonusesEarned}</b></span>
              <span>До бонуса: <b>${this.progress.alphabet.bonusProgress} / 10</b></span>
            </div>
          </section>

          <details class="settings-section">
            <summary><span>Сброс прогресса ребёнка</span><small>осторожно</small></summary>
            <div class="danger-zone">
              <button type="button" class="text-btn" data-action="reset">
                ${this.resetArmed ? 'Точно сбросить? Нажми ещё раз' : 'Сбросить прогресс ребёнка'}
              </button>
            </div>
            <p class="setting-note">Сбрасываются буквы, очки, звёзды и учебный прогресс именно этого ребёнка. Настройки устройства остаются.</p>
          </details>

        </div>
      </section>
    `;
  }

  private gameTemplate(level: LevelDef): string {
    const run = this.run;
    const hints = run ? run.hints : this.progress.hints;
    const kicker = run
      ? `Забег · ${DIFFICULTIES[run.difficulty].title} · поле ${run.field + 1} из ${run.totalFields} · ${run.score} очков`
      : `${LEVEL_GROUPS[this.mode].title} · уровень ${this.currentLevelIndex + 1} из ${this.levels.length}`;

    return `
      <section class="screen game-screen${run ? ' is-run' : ''}">
        <header class="hud">
          <button type="button" class="icon-btn" data-action="home" aria-label="Домой">${icon('home')}</button>
          <div class="hud-title">
            <span class="hud-kicker">${kicker}</span>
            <h2>${level.name}</h2>
          </div>
          <div class="hud-actions">
            <button type="button" class="icon-btn" data-action="fullscreen" aria-label="Во весь экран" title="Во весь экран">${icon('expand')}</button>
            <button type="button" class="icon-btn hint-btn" data-action="hint" aria-label="Подсказка. Осталось: ${hints} из ${MAX_HINTS}">
              ${icon('bulb')}<span class="hint-count" data-hint-count>${hints}</span>
            </button>
            <button type="button" class="icon-btn" data-action="sound" aria-label="${this.settings.sound ? 'Выключить звук' : 'Включить звук'}">${this.settings.sound ? icon('sound') : icon('soundOff')}</button>
          </div>
        </header>

        ${
          level.faceMode === 'mixed' || level.faceMode === 'word-picture'
            ? this.starRuleTemplate(
                '3 звезды = 1 монетка. Читай слова и получай монетки',
              )
            : ''
        }

        ${
          run
            ? `<div class="bonus-bar" aria-label="Бонусы забега">
                 <button type="button" class="bonus-btn" data-action="bonus-shuffle" aria-label="Перемешать поле" title="Перемешать поле">
                   ${icon('shuffle')}<span>Перемешать</span><b data-bonus-shuffle>${run.bonuses.shuffle}</b>
                 </button>
                 <button type="button" class="bonus-btn" data-action="bonus-return" aria-label="Вернуть самый старый кубик из домика" title="Вернуть самый старый кубик из домика">
                   ${icon('returnTile')}<span>Вернуть</span><b data-bonus-return>${run.bonuses.returnTile}</b>
                 </button>
               </div>`
            : ''
        }

        <div class="play-area">
          <div class="tray-wrap">
            <div class="tray" id="tray" aria-label="Домик на четыре кубика">
              <div class="tray-slot" aria-hidden="true"></div>
              <div class="tray-slot" aria-hidden="true"></div>
              <div class="tray-slot" aria-hidden="true"></div>
              <div class="tray-slot" aria-hidden="true"></div>
            </div>
          </div>
          <div class="board-stage">
            <div class="lives" id="lives" aria-label="Жизни"></div>
            <div class="board-wrap">
              <div class="board" id="board"></div>
            </div>
          </div>
        </div>

        <footer class="game-footer">
          <div class="pairs-meter" id="pairs-meter"></div>
          <p class="game-tip" id="game-tip"></p>
        </footer>
      </section>
    `;
  }
}
