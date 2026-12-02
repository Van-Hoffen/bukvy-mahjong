import { describe, expect, it } from 'vitest';
import {
  availablePairs,
  createBoard,
  isSlotFree,
  isTileFree,
  reshuffleRemaining,
} from './board';
import { Game } from './game';
import {
  ALL_LEVELS,
  LETTER_LEVELS,
  READING_LEVELS,
  SYLLABLE_LEVELS,
} from './levels';
import { LAYOUTS, floorsOf } from './layouts';
import { WORD_HINTS, WORD_VARIANTS } from './words';
import {
  DIFFICULTIES,
  createEndlessRun,
  endlessFieldScore,
  endlessFieldStars,
  generateEndlessLevel,
} from './endless';
import type { Slot, Tile } from './types';

function mulberry32(seed: number): () => number {
  let value = seed;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const slot = (id: number, x: number, y: number, z = 0): Slot => ({ id, x, y, z });

const tile = (
  id: number,
  x: number,
  y: number,
  letter: string,
  z = 0,
): Tile => ({
  id,
  x,
  y,
  z,
  letter,
  faceCase: 'upper',
  face: 'token',
  removed: false,
});

describe('раскладки', () => {
  it('у всех уровней чётное число кубиков и хватает букв', () => {
    for (const level of ALL_LEVELS) {
      const layout = LAYOUTS[level.layoutId];
      expect(layout).toBeDefined();
      expect(layout.positions.length % 2).toBe(0);
      expect(layout.positions.length).toBe(level.letters.length * 2);
    }
  });

  it('в каждом режиме ровно 50 уровней с разделами', () => {
    expect(LETTER_LEVELS).toHaveLength(50);
    expect(SYLLABLE_LEVELS).toHaveLength(50);
    expect(ALL_LEVELS).toHaveLength(150);
    for (const level of ALL_LEVELS) {
      expect(level.section).toBeTruthy();
    }
  });

  it('буквы идут 1 → 2 → 3 этажа, в конце добавляются слоги', () => {
    const floorOf = (index: number) =>
      Math.max(
        ...LAYOUTS[LETTER_LEVELS[index].layoutId].positions.map(
          (position) => position.z,
        ),
      ) + 1;

    for (let index = 0; index < 14; index += 1) {
      expect(floorOf(index), `буквы ${index + 1}`).toBe(1);
    }
    for (let index = 14; index < 30; index += 1) {
      expect(floorOf(index), `буквы ${index + 1}`).toBe(2);
    }
    for (let index = 30; index < 50; index += 1) {
      expect(floorOf(index), `буквы ${index + 1}`).toBe(3);
    }

    for (const level of LETTER_LEVELS.slice(35)) {
      const syllablePairs = level.letters.filter(
        (token) => token.length > 1,
      ).length;
      const ratio = (syllablePairs * 2) / (level.letters.length * 2);
      expect(ratio).toBeGreaterThanOrEqual(0.18);
      expect(ratio).toBeLessThanOrEqual(0.32);
    }
  });

  it('слоги: гласные → согласные → вперемешку → три буквы', () => {
    const vowels = new Set(['А', 'Е', 'Ё', 'И', 'О', 'У', 'Ы', 'Э', 'Ю', 'Я']);
    for (const level of SYLLABLE_LEVELS.slice(0, 7)) {
      for (const token of level.letters) {
        expect(vowels.has(token[0]), `${level.id} ${token}`).toBe(true);
      }
    }
    for (const level of SYLLABLE_LEVELS.slice(7, 10)) {
      expect(level.letters.some((token) => !vowels.has(token[0]))).toBe(true);
    }
    for (const level of SYLLABLE_LEVELS.slice(30)) {
      const words = level.letters.filter((token) => token.length === 3).length;
      const ratio = words / level.letters.length;
      expect(ratio).toBeGreaterThanOrEqual(0.3);
      expect(ratio).toBeLessThanOrEqual(0.4);
    }
  });

  it('чтение: картинки → половина слов → слово + картинка', () => {
    for (let index = 0; index < 8; index += 1) {
      expect(READING_LEVELS[index].faceMode).toBe('picture');
      for (const token of READING_LEVELS[index].letters) {
        expect(token.length, `${READING_LEVELS[index].id} ${token}`).toBeLessThanOrEqual(5);
      }
    }
    for (let index = 8; index < 16; index += 1) {
      expect(READING_LEVELS[index].faceMode).toBe('mixed');
    }
    for (let index = 16; index < 50; index += 1) {
      expect(READING_LEVELS[index].faceMode).toBe('word-picture');
    }
    for (const level of READING_LEVELS) {
      const floors =
        Math.max(
          ...LAYOUTS[level.layoutId].positions.map((position) => position.z),
        ) + 1;
      expect(floors).toBeGreaterThanOrEqual(3);
      expect(floors).toBeLessThanOrEqual(6);

      const pictures = Object.values(level.picturePairs ?? {});
      expect(new Set(pictures).size, `${level.id}: одинаковые картинки`).toBe(
        pictures.length,
      );
    }
  });

  it('этажность растёт от раздела к разделу', () => {
    const floors = (levelId: string) => {
      const level = LETTER_LEVELS.find((item) => item.id === levelId);
      expect(level).toBeDefined();
      const layout = LAYOUTS[level?.layoutId ?? 'sun'];
      return Math.max(...layout.positions.map((position) => position.z)) + 1;
    };
    expect(floors('l1')).toBe(1);
    expect(floors('l50')).toBe(3);
    const maxLetterFloor = Math.max(
      ...LETTER_LEVELS.map((level) =>
        Math.max(
          ...LAYOUTS[level.layoutId].positions.map((position) => position.z),
        ),
      ),
    );
    expect(maxLetterFloor).toBe(2);
    const maxReadingFloor = Math.max(
      ...READING_LEVELS.map((level) =>
        Math.max(
          ...LAYOUTS[level.layoutId].positions.map((position) => position.z),
        ),
      ),
    );
    expect(maxReadingFloor).toBe(5);
  });
});

describe('забег', () => {
  it('генерирует решаемые поля в границах сложности', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const config = DIFFICULTIES[difficulty];
      const first = { ...createEndlessRun(difficulty, 4242), field: 0 };
      const last = {
        ...createEndlessRun(difficulty, 4242),
        field: config.fields - 1,
      };
      const firstLevel = generateEndlessLevel(first);
      const lastLevel = generateEndlessLevel(last);

      for (let field = 0; field < config.fields; field += 1) {
        const run = { ...createEndlessRun(difficulty, 4242), field };
        const level = generateEndlessLevel(run);
        const layout = LAYOUTS[level.layoutId];
        const tiles = layout.positions.length;
        const floors = floorsOf(level.layoutId);

        expect(level.letters.length).toBe(tiles / 2);
        expect(tiles).toBeGreaterThanOrEqual(config.minTiles);
        expect(tiles).toBeLessThanOrEqual(config.maxTiles);
        expect(floors).toBeGreaterThanOrEqual(config.minFloors);
        expect(floors).toBeLessThanOrEqual(config.maxFloors);

        const board = createBoard(level, mulberry32(field + 1));
        expect(board.tiles).toHaveLength(tiles);
        expect(board.solution).toHaveLength(tiles / 2);
      }

      expect(LAYOUTS[lastLevel.layoutId].positions.length).toBeGreaterThanOrEqual(
        LAYOUTS[firstLevel.layoutId].positions.length,
      );
    }
  });

  it('один seed даёт одно и то же поле', () => {
    const run = createEndlessRun('normal', 777);
    const a = generateEndlessLevel(run);
    const b = generateEndlessLevel(run);
    expect(a.layoutId).toBe(b.layoutId);
    expect(a.letters).toEqual(b.letters);
  });

  it('считает звёзды и очки поля', () => {
    expect(endlessFieldStars(0, 0)).toBe(3);
    expect(endlessFieldStars(1, 2)).toBe(2);
    expect(endlessFieldStars(0, 3)).toBe(1);
    expect(endlessFieldScore(10, 0, 0, 2, 1)).toBe(150);
    expect(endlessFieldScore(10, 0, 0, 2, 1.3)).toBe(195);
  });
});

describe('правило свободного кубика', () => {
  it('одинокий кубик свободен', () => {
    const only = slot(1, 0, 0);
    expect(isSlotFree(only, [only])).toBe(true);
  });

  it('кубик между двумя соседями заблокирован', () => {
    const left = slot(1, 0, 0);
    const middle = slot(2, 1, 0);
    const right = slot(3, 2, 0);
    const all = [left, middle, right];
    expect(isSlotFree(middle, all)).toBe(false);
    expect(isSlotFree(left, all)).toBe(true);
    expect(isSlotFree(right, all)).toBe(true);
  });

  it('кубик под верхним слоем заблокирован', () => {
    const bottom = slot(1, 1, 1, 0);
    const top = slot(2, 1.5, 1.5, 1);
    expect(isSlotFree(bottom, [bottom, top])).toBe(false);
    expect(isSlotFree(top, [bottom, top])).toBe(true);
  });

  it('верхний кубик со сдвигом не блокирует, если не перекрывает', () => {
    const bottom = slot(1, 1, 1, 0);
    const top = slot(2, 2.5, 1, 1);
    expect(isSlotFree(bottom, [bottom, top])).toBe(true);
  });
});

describe('генерация поля', () => {
  it('каждый уровень собирается и решается по записанному порядку', () => {
    for (const level of ALL_LEVELS) {
      for (let seed = 1; seed <= 12; seed += 1) {
        const board = createBoard(level, mulberry32(seed));
        expect(board.tiles).toHaveLength(level.letters.length * 2);
        expect(board.solution).toHaveLength(level.letters.length);

        const counts = new Map<string, number>();
        for (const item of board.tiles) {
          counts.set(item.letter, (counts.get(item.letter) ?? 0) + 1);
          if (level.mixedCase) {
            expect(['upper', 'lower']).toContain(item.faceCase);
          } else {
            expect(item.faceCase).toBe('upper');
          }
        }
        for (const letter of level.letters) {
          expect(counts.get(letter), `${level.id} ${letter}`).toBe(2);
        }

        // Проверяем, что записанный порядок действительно допустим.
        const active = board.tiles.map((item) => ({ ...item }));
        for (const pair of board.solution) {
          const a = active.find((item) => item.id === pair.a);
          const b = active.find((item) => item.id === pair.b);
          expect(a).toBeDefined();
          expect(b).toBeDefined();
          if (!a || !b) continue;
          expect(a.letter).toBe(b.letter);
          expect(isTileFree(a, active)).toBe(true);
          expect(isTileFree(b, active)).toBe(true);
          a.removed = true;
          b.removed = true;
        }
        expect(active.every((item) => item.removed)).toBe(true);
      }
    }
  });

  it('в смешанном режиме буквы идут парой заглавная + строчная', () => {
    const level = ALL_LEVELS.find((item) => item.mixedCase);
    expect(level).toBeDefined();
    if (!level) return;

    const board = createBoard(level, mulberry32(7));
    for (const pair of board.solution) {
      const a = board.tiles[pair.a];
      const b = board.tiles[pair.b];
      if (pair.letter.length === 1) {
        expect([a.faceCase, b.faceCase].sort()).toEqual(['lower', 'upper']);
      } else {
        expect(a.faceCase).toBe('upper');
        expect(b.faceCase).toBe('upper');
      }
    }
  });

  it('картинки раскладываются по режимам picture / mixed / word-picture', () => {
    const pictureLevels = ALL_LEVELS.filter((item) => item.picturePairs);
    expect(pictureLevels.length).toBeGreaterThan(0);

    for (const level of pictureLevels) {
      const board = createBoard(level, mulberry32(13));
      const mode = level.faceMode ?? 'token';
      let wordPicture = 0;
      let pictureOnly = 0;

      for (const pair of board.solution) {
        const a = board.tiles[pair.a];
        const b = board.tiles[pair.b];
        const faces = [a.face, b.face].sort();
        const pictureTile = a.face === 'picture' ? a : b;
        if (faces[0] === 'picture') {
          expect(pictureTile.picture).toBe(level.picturePairs?.[pair.letter]);
        }

        if (mode === 'picture') {
          expect(faces).toEqual(['picture', 'picture']);
          pictureOnly += 1;
        } else if (mode === 'word-picture') {
          expect(faces).toEqual(['picture', 'token']);
          wordPicture += 1;
        } else if (mode === 'mixed') {
          if (faces[1] === 'token') wordPicture += 1;
          else pictureOnly += 1;
        }
      }

      if (mode === 'picture') {
        expect(pictureOnly).toBe(board.solution.length);
      }
      if (mode === 'word-picture') {
        expect(wordPicture).toBe(board.solution.length);
      }
      if (mode === 'mixed') {
        expect(wordPicture).toBeGreaterThan(0);
        expect(pictureOnly).toBeGreaterThan(0);
      }
    }
  });
});

describe('доступные пары', () => {
  it('пара под верхним слоем недоступна', () => {
    const tiles: Tile[] = [
      tile(0, 0, 0, 'А', 0),
      tile(1, 2, 0, 'А', 0),
      tile(2, 0, 0, 'Б', 1),
      tile(3, 2, 0, 'Б', 1),
    ];

    const pairs = availablePairs(tiles).map((pair) => pair[0].letter);
    expect(pairs).toEqual(['Б']);
  });
});

describe('перемешивание', () => {
  it('сохраняет состав букв и оставляет ходы', () => {
    const level = ALL_LEVELS.find(
      (item) => item.mixedCase && item.letters.length >= 6,
    );
    expect(level).toBeDefined();
    if (!level) return;

    const game = new Game(level, mulberry32(3));

    // Убираем несколько пар, чтобы осталось поле для перемешивания.
    for (let index = 0; index < 3; index += 1) {
      const pair = availablePairs(game.tiles)[0];
      if (!pair) break;
      pair[0].removed = true;
      pair[1].removed = true;
    }

    const removedBefore = game.tiles
      .filter((item) => item.removed)
      .map((item) => `${item.id}:${item.letter}:${item.faceCase}`)
      .sort();

    const countsBefore = new Map<string, number>();
    for (const item of game.tiles) {
      if (item.removed) continue;
      countsBefore.set(item.letter, (countsBefore.get(item.letter) ?? 0) + 1);
    }

    const ok = reshuffleRemaining(game.tiles, level, mulberry32(9));
    expect(ok).toBe(true);

    const removedAfter = game.tiles
      .filter((item) => item.removed)
      .map((item) => `${item.id}:${item.letter}:${item.faceCase}`)
      .sort();
    expect(removedAfter).toEqual(removedBefore);

    const countsAfter = new Map<string, number>();
    for (const item of game.tiles) {
      if (item.removed) continue;
      countsAfter.set(item.letter, (countsAfter.get(item.letter) ?? 0) + 1);
    }
    expect(countsAfter).toEqual(countsBefore);
    expect(availablePairs(game.tiles).length).toBeGreaterThan(0);
  });
});

describe('бонус «Перемешать»', () => {
  it('меняет лица, сохраняет позиции и решаемость', () => {
    const game = new Game(LETTER_LEVELS[4], mulberry32(31));
    const positionsBefore = game.tiles
      .map((tile) => `${tile.id}:${tile.x}:${tile.y}:${tile.z}`)
      .sort();
    const countsBefore = new Map<string, number>();
    for (const tile of game.tiles) {
      countsBefore.set(tile.letter, (countsBefore.get(tile.letter) ?? 0) + 1);
    }

    expect(game.shuffleBoard()).toBe(true);

    const positionsAfter = game.tiles
      .map((tile) => `${tile.id}:${tile.x}:${tile.y}:${tile.z}`)
      .sort();
    expect(positionsAfter).toEqual(positionsBefore);

    const countsAfter = new Map<string, number>();
    for (const tile of game.tiles) {
      countsAfter.set(tile.letter, (countsAfter.get(tile.letter) ?? 0) + 1);
    }
    expect(countsAfter).toEqual(countsBefore);
    expect(availablePairs(game.tiles).length).toBeGreaterThan(0);
  });

  it('не перемешивает, пока в домике есть кубик', () => {
    const game = new Game(LETTER_LEVELS[4], mulberry32(32));
    const tile = game.activeTiles.find((item) => isTileFree(item, game.tiles));
    expect(tile).toBeDefined();
    if (!tile) return;
    expect(game.pick(tile.id).type).toBe('tray');
    expect(game.shuffleBoard()).toBe(false);
  });
});

describe('слова-подсказки', () => {
  it('у каждого токена есть слово и корректная подсветка', () => {
    const tokens = new Set<string>();
    for (const level of ALL_LEVELS) {
      for (const token of level.letters) tokens.add(token);
    }

    for (const token of tokens) {
      const hint = WORD_HINTS[token];
      expect(hint, `нет подсказки для ${token}`).toBeDefined();
      if (!hint) continue;
      expect(hint.word.length).toBeGreaterThan(0);
      expect(hint.start).toBeGreaterThanOrEqual(0);
      expect(hint.length).toBeGreaterThan(0);
      expect(hint.start + hint.length).toBeLessThanOrEqual(hint.word.length);

      const marked = hint.word.slice(hint.start, hint.start + hint.length);
      if (token.length >= 3) {
        expect(hint.word.toLowerCase()).toBe(token.toLowerCase());
      } else if (token.length === 1) {
        if (token === 'Ъ' || token === 'Ь' || token === 'Ы') {
          expect(marked.toLowerCase()).toBe(token.toLowerCase());
        } else {
          expect(hint.word[0].toLowerCase()).toBe(token.toLowerCase());
        }
      } else {
        expect(marked.toLowerCase()).toBe(token.toLowerCase());
      }
    }
  });

  it('у многих токенов есть дополнительные слова', () => {
    expect(Object.keys(WORD_VARIANTS).length).toBeGreaterThan(30);
    for (const [token, items] of Object.entries(WORD_VARIANTS)) {
      expect(items.length).toBeGreaterThan(0);
      for (const hint of items) {
        expect(hint.word.length).toBeGreaterThan(0);
        expect(hint.start).toBeGreaterThanOrEqual(0);
        expect(hint.length).toBeGreaterThan(0);
        expect(hint.start + hint.length).toBeLessThanOrEqual(hint.word.length);
        const marked = hint.word.slice(
          hint.start,
          hint.start + hint.length,
        );
        if (token.length === 1) {
          if (token === 'Ъ' || token === 'Ь' || token === 'Ы') {
            expect(marked.toLowerCase()).toBe(token.toLowerCase());
          } else {
            expect(hint.word[0].toLowerCase()).toBe(token.toLowerCase());
          }
        } else {
          expect(marked.toLowerCase()).toBe(token.toLowerCase());
        }
      }
    }
  });
});

describe('игровой цикл и лоток', () => {
  it('свободная пара проходит через лоток', () => {
    const game = new Game(LETTER_LEVELS[0], mulberry32(1));
    const pair = availablePairs(game.tiles)[0];
    expect(pair).toBeDefined();
    if (!pair) return;

    const first = game.pick(pair[0].id);
    expect(first.type).toBe('tray');
    expect(game.tray).toHaveLength(1);
    const second = game.pick(pair[1].id);
    expect(second.type).toBe('pair');
    expect(game.tray).toHaveLength(0);
    expect(game.matchedPairs).toBe(1);
    expect(pair[0].removed).toBe(true);
    expect(pair[1].removed).toBe(true);
  });

  it('слоги соединяются как целые токены', () => {
    const game = new Game(SYLLABLE_LEVELS[1], mulberry32(11));
    const pair = availablePairs(game.tiles)[0];
    expect(pair).toBeDefined();
    if (!pair) return;
    expect(pair[0].letter.length).toBeGreaterThan(1);
    expect(pair[0].letter).toBe(pair[1].letter);

    expect(game.pick(pair[0].id).type).toBe('tray');
    expect(game.pick(pair[1].id).type).toBe('pair');
  });

  it('закрытый кубик нельзя выбрать', () => {
    const game = new Game(LETTER_LEVELS[0], mulberry32(6));
    const blocked = game.tiles.find((item) => !isTileFree(item, game.tiles));
    expect(blocked).toBeDefined();
    if (!blocked) return;
    expect(game.pick(blocked.id).type).toBe('blocked');
    expect(game.tray).toHaveLength(0);
  });

  it('разные буквы ждут в лотке', () => {
    const game = new Game(LETTER_LEVELS[0], mulberry32(2));
    const free = game.tiles.filter((item) => isTileFree(item, game.tiles));
    const a = free[0];
    const o = free.find((item) => item.letter !== a?.letter);
    expect(a).toBeDefined();
    expect(o).toBeDefined();
    if (!a || !o) return;

    expect(game.pick(a.id).type).toBe('tray');
    expect(game.pick(o.id).type).toBe('tray');
    expect(game.tray).toHaveLength(2);
  });

  it('кубик можно вернуть из лотка', () => {
    const game = new Game(LETTER_LEVELS[0], mulberry32(7));
    const tile = game.activeTiles.find((item) => isTileFree(item, game.tiles));
    expect(tile).toBeDefined();
    if (!tile) return;

    expect(game.pick(tile.id).type).toBe('tray');
    expect(tile.removed).toBe(true);
    expect(game.returnFromTray(tile.id)).toBe(tile);
    expect(tile.removed).toBe(false);
    expect(game.tray).toHaveLength(0);
  });

  it('домик на 4: четвёртая плитка без пары — потеря сердечка', () => {
    const game = new Game(LETTER_LEVELS[4], mulberry32(21));
    const letters = new Set<string>();
    const picked: Tile[] = [];

    while (game.tray.length < 3) {
      const free = game.activeTiles.filter((item) => isTileFree(item, game.tiles));
      const tile = free.find((item) => !letters.has(item.letter));
      expect(tile).toBeDefined();
      if (!tile) return;
      letters.add(tile.letter);
      picked.push(tile);
      expect(game.pick(tile.id).type).toBe('tray');
    }

    const free = game.activeTiles.filter((item) => isTileFree(item, game.tiles));
    const fourth = free.find(
      (item) => !game.tray.some((trayTile) => trayTile.letter === item.letter),
    );
    expect(fourth).toBeDefined();
    if (!fourth) return;

    const result = game.pick(fourth.id);
    expect(result.type).toBe('tray');
    if (result.type === 'tray') {
      expect(result.returned).toBeDefined();
      expect(result.returned?.id).toBe(picked[0].id);
      expect(result.returned?.removed).toBe(false);
      expect(game.tray).toHaveLength(3);
      expect(game.misses).toBe(1);
      expect(game.stars()).toBe(2);
      expect(game.stars(false)).toBe(3);
    }
  });

  it('подсказка уменьшает максимум звёзд', () => {
    const game = new Game(LETTER_LEVELS[0], mulberry32(4));
    const hint = game.hint();
    expect(hint.boardIds.length).toBeGreaterThan(0);
    expect(game.hintsUsed).toBe(1);
    expect(game.stars()).toBe(2);
  });

  it('поле можно пройти до победы', () => {
    const game = new Game(LETTER_LEVELS[0], mulberry32(5));
    let guard = 0;
    while (game.status === 'playing' && guard < 100) {
      guard += 1;
      const pair = availablePairs(game.tiles)[0];
      if (!pair) {
        expect(game.ensurePlayable()).toBe(true);
        continue;
      }
      expect(game.pick(pair[0].id).type).toBe('tray');
      expect(game.pick(pair[1].id).type).toBe('pair');
    }
    expect(game.status).toBe('won');
    expect(game.tray).toHaveLength(0);
  });
});
