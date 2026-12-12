/** Базовые типы игры «Буквы — маджонг-азбука». */

export type FaceCase = 'upper' | 'lower';

export type LearningTokenKind = 'letter' | 'syllable' | 'word';
export type LearningOutcome = 'success' | 'mistake' | 'attempt';
export type LearningMastery = 'none' | 'direct' | 'hard';

export interface LearningEvidence {
  token: string;
  kind: LearningTokenKind;
  source: string;
  activity: string;
  outcome: LearningOutcome;
  /** Вклад события в освоение буквы. Без поля выводится из activity. */
  mastery?: LearningMastery;
  quality?: number;
  metadata?: Record<string, string | number | boolean>;
  occurredAt: string;
}

export interface LearningSourceProgress {
  attempts: number;
  successes: number;
  mistakes: number;
  bestQuality: number;
  lastSeen: string;
}

export interface LearningTokenProgress {
  token: string;
  kind: LearningTokenKind;
  attempts: number;
  successes: number;
  mistakes: number;
  bestQuality: number;
  lastSeen: string;
  bySource: Record<string, LearningSourceProgress>;
  readingSuccesses: number;
  /** Успехи прямого узнавания буквы (только letter + direct activity). */
  directSuccesses: number;
  /** Сложные успехи: чтение слова и «Порядок» уровней 3–4. */
  hardSuccesses: number;
}

export interface LearningProgress {
  /** Kind-aware keys (`letter:М`, `syllable:МА`, `word:МА`). */
  tokens: Record<string, LearningTokenProgress>;
  successfulWordPictureMatches: string[];
  /** Буквы, за которые уже начислены +5 звёзд; не больше 33. */
  rewardedLetters: string[];
}

/** Позиция кубика на сетке. Кубик занимает квадрат [x, x+1] × [y, y+1]. */
export interface Position {
  x: number;
  y: number;
  z: number;
}

export interface Slot extends Position {
  id: number;
}

export interface Tile extends Slot {
  letter: string;
  faceCase: FaceCase;
  /** Что нарисовано на лице: слово/буква или картинка. */
  face: 'token' | 'picture';
  /** Эмодзи-картинка для пар «слово — картинка». */
  picture?: string;
  removed: boolean;
}

export interface LayoutDef {
  id: string;
  name: string;
  /** Кубики раскладки. Количество должно быть чётным. */
  positions: Position[];
}

export interface LevelDef {
  id: string;
  name: string;
  layoutId: string;
  /** По одной букве/слову на пару. */
  letters: string[];
  /** true — в паре заглавная и строчная (только для одиночных букв). */
  mixedCase: boolean;
  /**
   * Что нарисовано на кубиках:
   * token — буква/слог/слово, picture — только картинки,
   * mixed — половина пар слово+картинка, остальные картинка+картинка,
   * word-picture — в каждой паре слово и картинка.
   */
  faceMode?: 'token' | 'picture' | 'mixed' | 'word-picture';
  /**
   * Для уровней с картинками: ключ пары → эмодзи.
   */
  picturePairs?: Record<string, string>;
  /** Название раздела в списке уровней. */
  section?: string;
}

export interface Pair {
  letter: string;
  a: number;
  b: number;
}

export interface GeneratedBoard {
  tiles: Tile[];
  /** Один из возможных порядков решения (в обратном порядке удаления). */
  solution: Pair[];
}

export type PickResult =
  | { type: 'blocked'; tile: Tile }
  | { type: 'tray'; tile: Tile; returned?: Tile }
  | { type: 'pair'; pair: [Tile, Tile] }
  | { type: 'ignored' };

export interface AlphabetLetterStats {
  attempts: number;
  correct: number;
  lastSeen: string;
}

export interface AlphabetProgress {
  points: number;
  bonusProgress: number;
  bonusesEarned: number;
  stats: Record<string, AlphabetLetterStats>;
}

export type LastGame = 'alphabet' | 'mahjong' | 'order' | 'redball' | 'dots';

export interface OrderResume {
  levelId: string;
  target: string[];
  anchorIndex: number;
  order: string[];
  mistakes: number;
  moves: number;
}

export interface OrderProgress {
  bestStars: Record<string, number>;
  current: OrderResume | null;
}

export interface Progress {
  /** id уровня → максимум звёзд (1–3). */
  completed: Record<string, number>;
  /** Заработанные подсказки. Тратятся по одной, максимум 9. */
  hints: number;
  /** Бонусы «Вернуть» и «Перемешать», заработанные в азбуке; забираются в забег. */
  runBonuses: {
    returnTile: number;
    shuffle: number;
  };
  /** Очки и статистика азбуки (пока один профиль). */
  alphabet: AlphabetProgress;
  /** Центральный агрегат учебного прогресса по буквам, слогам и словам. */
  learning: LearningProgress;
  /** Звёзды по уровням игры-награды «Красный шарик»: id уровня → 1–3. */
  redball: Record<string, number>;
  /** Оставшиеся сердечки (жизни) текущего забега «Красного шарика», 0..3.
   *  Покупаются за 5 монеток; пока есть сердечки, уровни открываются бесплатно. */
  redBallHearts: number;
  /** Звёзды «Точек» по буквам: буква → 1–3. */
  dots: Record<string, number>;
  /** Монетки — валюта для входа в «Красный шарик». */
  coins: number;
  /** Остаток накопленных экономических звёзд (0..2). */
  econStars: number;
  /** Текущая серия правильных ответов азбуки без подсказок. */
  coinStreak: number;
  /** Прогресс игры «Порядок»: рекорд звёзд и сохранённая партия. */
  order: OrderProgress;
  /** Последняя открытая игра — для аккордеона главного экрана. */
  lastGame: LastGame;
  /** Последний запущенный уровень маджонга — для «Продолжить». */
  lastMahjongLevel: {
    mode: 'letters' | 'syllables' | 'reading';
    index: number;
  } | null;
  /** Последний запущенный уровень «Красного шарика». */
  lastRedBallLevel: number | null;
  settings: {
    sound: boolean;
    /** Проговаривать букву/слог после собранной пары. */
    voice: boolean;
    /** Показывать карточку «Повтори» и ждать подтверждения. */
    askRepeat: boolean;
    /** Скорость воспроизведения буквы/слога (0.7–1.15). */
    voiceRate: number;
    /** Текст поощрения для системного голоса. */
    praiseText: string;
    /** Своя запись поощрения (data URL) или null. */
    praiseAudio: string | null;
    /** Хвалить после каждой пары, а не только в конце уровня. */
    praiseEveryPair: boolean;
    /** Испытание: 3 сердечка, переполнение лотка отнимает сердечко. */
    strictMode: boolean;
    /** Режим отладки: открыть все уровни для выбора. */
    debugMode: boolean;
    /** Первое обучение уже показано. */
    seenIntro: boolean;
    /** Подсказки в азбуке: слово через 3 с и мигание через 6 с. */
    alphabetHints: boolean;
    /** Показывать порядковые номера букв в режиме «Порядок». */
    alphabetOrderNumbers: boolean;
    /** Начислять подсказки и бонусы за звёзды в маджонге. */
    earnHintsInMahjong: boolean;
    /** Показывать игру-награду «Красный шарик». */
    redBallEnabled: boolean;
  };
}
