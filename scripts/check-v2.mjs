import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4173/';
const out = '/tmp/opencode';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const errors = [];
const voiceRequests = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('request', (r) => {
  if (r.url().includes('/voice/')) voiceRequests.push(r.url().split('/voice/')[1]);
});

async function fresh() {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
}

async function setProgress(completed, settings = {}) {
  await page.evaluate(
    ({ completed, settings }) => {
      const map = {};
      for (const id of completed) map[id] = 3;
      window.localStorage.setItem(
        'bukvy.progress.v1',
        JSON.stringify({
          completed: map,
          settings: { sound: false, voice: true, askRepeat: true, ...settings },
        }),
      );
    },
    { completed, settings },
  );
  await page.reload({ waitUntil: 'networkidle' });
}

function freePairs(tiles) {
  const groups = new Map();
  for (const t of tiles) {
    if (!groups.has(t.letter)) groups.set(t.letter, []);
    groups.get(t.letter).push(t.id);
  }
  return [...groups.values()].filter((ids) => ids.length >= 2);
}

async function freeTiles() {
  return page.$$eval('.tile:not(.is-blocked)', (els) =>
    els.map((e) => ({ id: e.dataset.id, letter: e.dataset.letter })),
  );
}

async function passGate() {
  await page.waitForSelector('[data-say-gate]', { timeout: 6000 });
  await page.waitForSelector('[data-action="say-done"]:not([disabled])', {
    timeout: 9000,
  });
  await page.click('[data-action="say-done"]');
  await page.waitForTimeout(350);
}

await fresh();
await page.screenshot({ path: `${out}/v2-home.png` });

await page.click('[data-action="levels"]');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/v2-levels-letters.png` });
await page.click('[data-action="set-mode"][data-mode="syllables"]');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/v2-levels-syllables.png` });

// Полный набор букв → 13-й уровень «Колодец» (3 слоя).
await setProgress(Array.from({ length: 12 }, (_, i) => `l${i + 1}`));
await page.click('[data-action="levels"]');
await page.waitForTimeout(200);
await page.click('.level-card[data-level="12"]');
await page.waitForSelector('.board.is-ready');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/v2-well.png` });
const wellBlocked = await page.locator('.tile.is-blocked').count();
const blockedBox = await page.locator('.tile.is-blocked').first().boundingBox();
await page.evaluate(() => {
  document.querySelector('.tile.is-blocked')?.click();
});
await page.waitForTimeout(150);
const selectedAfterBlocked = await page.locator('.tile.is-selected').count();

// Уровень 1: полёт, стык, голос, победа.
await fresh();
await page.click('[data-action="play"]');
await page.waitForSelector('.board.is-ready');
const firstPair = freePairs(await freeTiles())[0];
await page.click(`.tile[data-id="${firstPair[0]}"]`);
await page.click(`.tile[data-id="${firstPair[1]}"]`);
await page.waitForTimeout(260);
await page.screenshot({ path: `${out}/v2-flight.png` });
await passGate();
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/v2-after-match.png` });

let guard = 0;
while (guard < 20) {
  guard += 1;
  if ((await page.locator('[data-overlay]').count()) > 0) break;
  const pairs = freePairs(await freeTiles());
  if (!pairs.length) {
    await page.click('[data-action="hint"]');
    await page.waitForTimeout(900);
    continue;
  }
  const pair = pairs[0];
  await page.click(`.tile[data-id="${pair[0]}"]`);
  await page.waitForTimeout(520);
  await page.click(`.tile[data-id="${pair[1]}"]`);
  await passGate();
}

await page.waitForSelector('[data-overlay]', { timeout: 8000 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/v2-win.png` });

console.log({
  wellBlocked,
  blockedBox,
  selectedAfterBlocked,
  voiceRequests: [...new Set(voiceRequests)],
  errors: errors.length ? errors : 'none',
  stars: await page.getAttribute('[data-overlay]', 'data-stars'),
});
await browser.close();
