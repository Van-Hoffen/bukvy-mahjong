import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALPHABET_DATA } from './alphabet';
import manifest from './voice-manifest.json';

const FILES = manifest as Record<string, string>;

describe('озвучка букв', () => {
  it('у всех 33 букв есть локальные OGG и MP3', () => {
    for (const item of ALPHABET_DATA) {
      const slug = FILES[item.letter];
      expect(slug, item.letter).toBeTruthy();
      expect(
        existsSync(`public/voice/${slug}.ogg`),
        `${item.letter}: ${slug}.ogg`,
      ).toBe(true);
      expect(
        existsSync(`public/voice/${slug}.mp3`),
        `${item.letter}: ${slug}.mp3`,
      ).toBe(true);
    }
  });
});
