import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ALPHABET_DATA,
  alphabetHint,
  pickAlphabetWord,
  wordLetterIndex,
} from './alphabet';

describe('азбука: данные', () => {
  it('33 буквы, у каждой 1–5 слов', () => {
    expect(ALPHABET_DATA).toHaveLength(33);
    const letters = ALPHABET_DATA.map((item) => item.letter);
    expect(letters).toEqual([
      'А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'И', 'Й',
      'К', 'Л', 'М', 'Н', 'О', 'П', 'Р', 'С', 'Т', 'У', 'Ф',
      'Х', 'Ц', 'Ч', 'Ш', 'Щ', 'Ъ', 'Ы', 'Ь', 'Э', 'Ю', 'Я',
    ]);
    for (const item of ALPHABET_DATA) {
      expect(item.words.length, item.letter).toBeGreaterThanOrEqual(1);
      expect(item.words.length, item.letter).toBeLessThanOrEqual(5);
      const words = item.words.map((word) => word.word);
      const pictures = item.words.map((word) => word.emoji);
      expect(new Set(words).size, item.letter).toBe(words.length);
      expect(new Set(pictures).size, item.letter).toBe(pictures.length);
    }
  });

  it('слово связано с буквой, а аудиофайлы существуют', () => {
    const contains = new Set(['Ъ', 'Ы', 'Ь']);
    for (const item of ALPHABET_DATA) {
      for (const word of item.words) {
        const upper = word.word.toLocaleUpperCase('ru-RU');
        if (contains.has(item.letter)) {
          expect(upper.includes(item.letter), `${item.letter}: ${word.word}`).toBe(
            true,
          );
        } else {
          expect(upper.startsWith(item.letter), `${item.letter}: ${word.word}`).toBe(
            true,
          );
        }
        const ogg = existsSync(`public/voice/words/${word.audio}.ogg`);
        const mp3 = existsSync(`public/voice/words/${word.audio}.mp3`);
        // Новые слова могут ещё не иметь локальной озвучки — тогда Voice
        // уходит в speechSynthesis. Если файл есть, он должен быть в обоих форматах.
        if (ogg || mp3) {
          expect(ogg, `ogg ${word.audio}`).toBe(true);
          expect(mp3, `mp3 ${word.audio}`).toBe(true);
        } else {
          expect(word.audio.length, `audio slug ${word.word}`).toBeGreaterThan(0);
        }
        if (word.art) {
          for (const size of ['card-256', 'card-512']) {
            expect(
              existsSync(`public/art/words/${word.art}-${size}.webp`),
              `art ${word.art}-${size}`,
            ).toBe(true);
          }
        }
      }
    }
  });

  it('подсветка буквы корректна, включая Ъ/Ы/Ь', () => {
    expect(wordLetterIndex('АРБУЗ', 'А')).toBe(0);
    expect(wordLetterIndex('ПОДЪЕЗД', 'Ъ')).toBe(3);
    expect(wordLetterIndex('СЫР', 'Ы')).toBe(1);
    expect(wordLetterIndex('МЕДВЕДЬ', 'Ь')).toBe(6);

    const hint = alphabetHint('А', {
      word: 'АРБУЗ',
      emoji: '🍉',
      audio: 'arbuz',
    });
    expect(hint.word).toBe('арбуз');
    expect(hint.start).toBe(0);
    expect(hint.length).toBe(1);
    expect(hint.audio).toBe('arbuz');
  });

  it('картинка выбирается из набора буквы', () => {
    const word = pickAlphabetWord('А', () => 0);
    expect(word).not.toBeNull();
    expect(['АРБУЗ', 'АНАНАС', 'АПЕЛЬСИН', 'АВТОБУС']).toContain(word?.word);
  });
});
