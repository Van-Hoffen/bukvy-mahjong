import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4173/';
const out = '/tmp/opencode/final';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(base, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.screenshot({ path: `${out}/home.png` });

await page.click('[data-action="levels"]');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/levels.png` });
await page.click('[data-action="set-mode"][data-mode="syllables"]');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/syllables.png` });
await page.click('[data-action="set-mode"][data-mode="letters"]');
await page.waitForTimeout(200);
await page.click('.level-card[data-level="0"]');
await page.waitForSelector('.board.is-ready');
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/game.png` });

const free = await page.$$eval('.tile:not(.is-blocked)', (els) =>
  els.map((e) => ({ id: e.dataset.id, letter: e.dataset.letter })),
);
const groups = new Map();
for (const t of free) {
  if (!groups.has(t.letter)) groups.set(t.letter, []);
  groups.get(t.letter).push(t.id);
}
const pair = [...groups.values()].find((ids) => ids.length >= 2);
await page.click(`.tile[data-id="${pair[0]}"]`);
await page.waitForTimeout(520);
await page.click(`.tile[data-id="${pair[1]}"]`);
await page.waitForSelector('[data-say-gate]', { timeout: 6000 });
await page.waitForTimeout(250);
await page.screenshot({ path: `${out}/gate.png` });
await page.waitForSelector('[data-action="say-done"]:not([disabled])', { timeout: 9000 });
await page.click('[data-action="say-done"]');
await page.waitForTimeout(400);

// Добиваем уровень и снимаем победу.
let guard = 0;
while (guard < 12) {
  guard += 1;
  if ((await page.locator('[data-overlay]').count()) > 0) break;
  const tiles = await page.$$eval('.tile:not(.is-blocked)', (els) =>
    els.map((e) => ({ id: e.dataset.id, letter: e.dataset.letter })),
  );
  const byLetter = new Map();
  for (const t of tiles) {
    if (!byLetter.has(t.letter)) byLetter.set(t.letter, []);
    byLetter.get(t.letter).push(t.id);
  }
  const p = [...byLetter.values()].find((ids) => ids.length >= 2);
  if (!p) break;
  await page.click(`.tile[data-id="${p[0]}"]`);
  await page.waitForTimeout(520);
  await page.click(`.tile[data-id="${p[1]}"]`);
  await page.waitForSelector('[data-say-gate]', { timeout: 6000 });
  await page.waitForSelector('[data-action="say-done"]:not([disabled])', {
    timeout: 9000,
  });
  await page.click('[data-action="say-done"]');
  await page.waitForTimeout(400);
}
await page.waitForSelector('[data-overlay]', { timeout: 8000 });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/win.png` });

// Высокая башня: 13-й уровень.
await page.evaluate(() => {
  const completed = {};
  for (let i = 1; i <= 12; i += 1) completed[`l${i}`] = 3;
  localStorage.setItem(
    'bukvy.progress.v1',
    JSON.stringify({
      completed,
      settings: { sound: false, voice: false, askRepeat: false },
    }),
  );
});
await page.reload({ waitUntil: 'networkidle' });
await page.click('[data-action="levels"]');
await page.waitForTimeout(200);
await page.click('.level-card[data-level="12"]');
await page.waitForSelector('.board.is-ready');
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/tower.png` });

console.log({ errors: errors.length ? errors : 'none' });
await browser.close();
