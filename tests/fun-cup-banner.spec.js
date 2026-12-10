import { test, expect } from '@playwright/test';

test.use({ baseURL: process.env.BANNER_TEST_URL || 'http://127.0.0.1:5173' });

async function ready(page) {
  await page.goto('/fun-cup-banner.html');
  await page.evaluate(async () => { await document.fonts.ready; await document.querySelector('.banner-logo').decode(); });
}

async function checkLayout(page, { print = false } = {}) {
  const result = await page.evaluate(() => {
    const board = document.querySelector('.banner-artboard').getBoundingClientRect();
    const parts = ['.banner-title', '.banner-event time', '.banner-event p', '.banner-footer'].map(selector => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    return { ratio: board.width / board.height, board: { left: board.left, right: board.right, top: board.top, bottom: board.bottom }, parts, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, logoWidth: document.querySelector('.banner-logo').naturalWidth };
  });
  expect(result.ratio).toBeCloseTo(4 / 3, 3);
  if (!print) expect(result.overflow).toBe(false);
  expect(result.logoWidth).toBeGreaterThan(0);
  for (const part of result.parts) {
    expect(part.left).toBeGreaterThanOrEqual(result.board.left - 1);
    expect(part.right).toBeLessThanOrEqual(result.board.right + 1);
    expect(part.top).toBeGreaterThanOrEqual(result.board.top - 1);
    expect(part.bottom).toBeLessThanOrEqual(result.board.bottom + 1);
  }
  for (let i = 0; i < result.parts.length; i++) for (let j = i + 1; j < result.parts.length; j++) {
    const a = result.parts[i], b = result.parts[j];
    expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
  }
}

test('content and proportional screen layouts', async ({ page }) => {
  await ready(page);
  await expect(page.getByRole('heading', { name: 'El Muna Fun Cup' })).toBeVisible();
  for (const text of ['Selamat Datang', 'Minggu, 13 Desember 2026', 'GOR Balerejo']) await expect(page.getByText(text, { exact: true })).toBeVisible();
  await expect(page.locator('#banner')).not.toContainText(/Botoran|HTM|Pendaftaran|Kuota|30K|usia/i);
  for (const [width, height] of [[1440, 1000], [390, 844], [320, 800]]) {
    await page.setViewportSize({ width, height });
    await checkLayout(page);
  }
});

test('print is one correctly sized page at desktop and mobile widths', async ({ page }) => {
  await ready(page);
  await page.emulateMedia({ media: 'print' });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(page.locator('.banner-tools')).toBeHidden();
    await checkLayout(page, { print: true });
    const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
    expect([...pdf.matchAll(/\/Type\s*\/Page\b/g)]).toHaveLength(1);
    const mediaBox = pdf.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
    expect(mediaBox).not.toBeNull();
    expect(Math.abs(Number(mediaBox[1]) - 566.93)).toBeLessThan(1);
    expect(Math.abs(Number(mediaBox[2]) - 425.20)).toBeLessThan(1);
  }
});

test('keyboard opens print and restores button', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => { window.print = () => { window.printCalls = (window.printCalls || 0) + 1; }; });
  const button = page.getByRole('button', { name: 'Cetak / Simpan PDF' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.printCalls)).toBe(1);
  await expect(button).toBeEnabled();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('banner content remains available', async ({ page }) => {
    await page.goto('/fun-cup-banner.html');
    await expect(page.getByRole('heading', { name: 'El Muna Fun Cup' })).toBeVisible();
    await expect(page.getByText('GOR Balerejo', { exact: true })).toBeVisible();
  });
});
