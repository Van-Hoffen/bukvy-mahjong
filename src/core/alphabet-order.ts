function shuffle<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [out[index], out[swap]] = [out[swap], out[index]];
  }
  return out;
}

/**
 * Перемешивает алфавит для режима «Порядок».
 * Первая буква остаётся на месте как якорь, остальные — без совпадений,
 * чтобы не было «случайно уже правильно».
 */
export function shuffleAlphabetOrder(
  letters: string[],
  random: () => number = Math.random,
): string[] {
  const target = [...letters];
  if (target.length <= 1) return target;
  const rest = target.slice(1);
  let shuffled = [...rest];
  for (let attempt = 0; attempt < 80; attempt += 1) {
    shuffled = shuffle(rest, random);
    if (shuffled.every((letter, index) => letter !== rest[index])) break;
  }
  return [target[0], ...shuffled];
}

export function orderPlacedCount(order: string[], target: string[]): number {
  return order.reduce(
    (count, letter, index) => count + (letter === target[index] ? 1 : 0),
    0,
  );
}

export function orderNextIndex(order: string[], target: string[]): number {
  return order.findIndex((letter, index) => letter !== target[index]);
}

export function swapOrderAt(
  order: string[],
  first: number,
  second: number,
): string[] {
  const next = [...order];
  [next[first], next[second]] = [next[second], next[first]];
  return next;
}
