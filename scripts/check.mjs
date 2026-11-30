import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4173/';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

await page.goto(base, { waitUntil: 'networkidle' });
await page.evaluate(() => window.localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });

await page.click('[data-action="settings"]');
await page.check('[data-setting="classic"]');
await page.reload({ waitUntil: 'networkidle' });
await page.click('[data-action="settings"]');
const classicPersisted = await page.isChecked('[data-setting="classic"]');

await page.click('[data-action="home"]');
await page.click('[data-action="play"]');
await page.waitForSelector('.board.is-ready');
await page.click('[data-action="hint"]');
await page.waitForTimeout(120);
const hintTiles = await page.locator('.tile.is-hint').count();

// Снимаем классические правила обратно, чтобы не мешать дальнейшим проверкам.
await page.click('[data-action="home"]');
await page.click('[data-action="settings"]');
await page.uncheck('[data-setting="classic"]');

// Офлайн-режим PWA.
await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
const sw = await page.evaluate(async () => {
  const registration = await navigator.serviceWorker.getRegistration();
  return Boolean(registration?.active);
});
await page.reload({ waitUntil: 'networkidle' });
await context.setOffline(true);
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(500);
const offlineHome = await page.locator('.home-screen').count();
await context.setOffline(false);

// Короткий ландшафт телефона.
const short = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
await short.goto(base, { waitUntil: 'networkidle' });
await short.screenshot({ path: '/tmp/opencode/mahjong-home-short-landscape.png' });

console.log({
  classicPersisted,
  hintTiles,
  serviceWorker: sw,
  offlineHome,
  errors: errors.length ? errors : 'none',
});
await browser.close();
