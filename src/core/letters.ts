/** Русский алфавит и данные о буквах. */

export const ALPHABET = [
  'А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'И', 'Й',
  'К', 'Л', 'М', 'Н', 'О', 'П', 'Р', 'С', 'Т', 'У', 'Ф',
  'Х', 'Ц', 'Ч', 'Ш', 'Щ', 'Ъ', 'Ы', 'Ь', 'Э', 'Ю', 'Я',
] as const;

export type Letter = (typeof ALPHABET)[number];

/** Названия букв — понадобятся голосовому режиму. */
export const LETTER_NAMES: Record<string, string> = {
  А: 'а', Б: 'бэ', В: 'вэ', Г: 'гэ', Д: 'дэ', Е: 'е', Ё: 'ё',
  Ж: 'жэ', З: 'зэ', И: 'и', Й: 'и краткое', К: 'ка', Л: 'эль',
  М: 'эм', Н: 'эн', О: 'о', П: 'пэ', Р: 'эр', С: 'эс', Т: 'тэ',
  У: 'у', Ф: 'эф', Х: 'ха', Ц: 'цэ', Ч: 'че', Ш: 'ша', Щ: 'ща',
  Ъ: 'твёрдый знак', Ы: 'ы', Ь: 'мягкий знак', Э: 'э', Ю: 'ю', Я: 'я',
};

export type LetterKind = 'vowel' | 'consonant' | 'sign' | 'syllable';

const VOWELS = new Set(['А', 'Е', 'Ё', 'И', 'О', 'У', 'Ы', 'Э', 'Ю', 'Я']);
const SIGNS = new Set(['Ъ', 'Ь']);

export function letterKind(letter: string): LetterKind {
  if (letter.length > 1) return 'syllable';
  if (VOWELS.has(letter)) return 'vowel';
  if (SIGNS.has(letter)) return 'sign';
  return 'consonant';
}

/** Акцентный цвет группы: гласные, согласные, знаки, слоги. */
export function letterAccent(letter: string): string {
  switch (letterKind(letter)) {
    case 'vowel':
      return '#b23a2e';
    case 'sign':
      return '#a06a1f';
    case 'syllable':
      return '#2e6f9e';
    default:
      return '#1f6b4f';
  }
}

export function lowercase(letter: string): string {
  return letter.toLocaleLowerCase('ru-RU');
}

export function displayLetter(letter: string, faceCase: 'upper' | 'lower'): string {
  return faceCase === 'lower' ? lowercase(letter) : letter;
}

/** Разбивает длинное слово на строки для кубика. */
export function tokenLines(token: string): string[] {
  if (token.length <= 2) return [token];
  if (token.length === 3) return token.split('');
  if (token.length === 4) return [token.slice(0, 2), token.slice(2)];
  const middle = Math.ceil(token.length / 2);
  return [token.slice(0, middle), token.slice(middle)];
}

/** Проверка, что строка — одна из 33 букв. */
export function isLetter(value: string): value is Letter {
  return (ALPHABET as readonly string[]).includes(value);
}
