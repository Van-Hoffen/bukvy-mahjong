import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4173/';
const out = '/tmp/opencode';

const browser = await chromium.launch();
const errors = [];

async function newPage(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return page;
}

async function fresh(page) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
}

async function setProgress(page, completedCount) {
  await page.evaluate((count) => {
    const completed = {};
    for (let index = 1; index <= count; index += 1) {
      completed[`l${index}`] = 3;
    }
    window.localStorage.setItem(
      'bukvy.progress.v1',
      JSON.stringify({
        completed,
        settings: { sound: false, classicRules: false },
      }),
    );
  }, completedCount);
  await page.reload({ waitUntil: 'networkidle' });
}

async function solveLevel(page) {
  for (let step = 0; step < 40; step += 1) {
    const remaining = await page.$$eval('.tile', (els) =>
      els.map((el) => ({ id: el.dataset.id, letter: el.dataset.letter })),
    );
    if (remaining.length === 0) break;
    const groups = new Map();
    for (const item of remaining) {
      if (!groups.has(item.letter)) groups.set(item.letter, []);
      groups.get(item.letter).push(item.id);
    }
    const pair = [...groups.values()].find((ids) => ids.length >= 2);
    if (!pair) break;
    await page.click(`.tile[data-id="${pair[0]}"]`);
    await page.click(`.tile[data-id="${pair[1]}"]`);
    await page.waitForTimeout(520);
  }
}

const page = await newPage(1280, 800);
await fresh(page);
await page.screenshot({ path: `${out}/mahjong-home-landscape.png` });

await page.click('[data-action="play"]');
await page.waitForSelector('.board.is-ready');
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/mahjong-game-landscape.png` });

await solveLevel(page);
await page.waitForSelector('[data-overlay]');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/mahjong-win-landscape.png` });
console.log('win stars:', await page.getAttribute('[data-overlay]', 'data-stars'));

await page.click('[data-overlay] [data-action="home"]');
await page.waitForTimeout(350);
await page.click('[data-action="levels"]');
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/mahjong-levels-landscape.png` });

// 20 кубиков: Бабочка (уровень 7).
await setProgress(page, 6);
await page.click('[data-action="play"]');
await page.waitForSelector('.board.is-ready');
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/mahjong-game-20.png` });

// 20 кубиков: Цветок (уровень 8).
await setProgress(page, 7);
await page.click('[data-action="play"]');
await page.waitForSelector('.board.is-ready');
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/mahjong-game-flower.png` });

// 24 кубика: Кристалл (уровень 12).
await setProgress(page, 11);
await page.click('[data-action="play"]');
await page.waitForSelector('.board.is-ready');
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/mahjong-game-24.png` });

await page.click('[data-action="home"]');
await page.waitForTimeout(250);
await page.click('[data-action="settings"]');
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/mahjong-settings-landscape.png` });

const portrait = await newPage(800, 1280);
await fresh(portrait);
await portrait.screenshot({ path: `${out}/mahjong-home-portrait.png` });
await portrait.click('[data-action="play"]');
await portrait.waitForSelector('.board.is-ready');
await portrait.waitForTimeout(350);
await portrait.screenshot({ path: `${out}/mahjong-game-portrait.png` });

const phone = await newPage(390, 844);
await fresh(phone);
await phone.click('[data-action="levels"]');
await phone.waitForTimeout(350);
await phone.screenshot({ path: `${out}/mahjong-levels-phone.png` });

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
