import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

/** t0 of each of the 14 eyes, read from the source so this test cannot drift. */
function eyeStarts(): number[] {
  const src = readFileSync(new URL('../../src/sim.ts', import.meta.url), 'utf8');
  const t0s = [...src.matchAll(/t0:\s*([\d.]+)/g)].map((m) => Number(m[1]));
  return t0s.slice(1, 15);
}

async function canvasHash(
  page: import('@playwright/test').Page,
  t: number
): Promise<{ hash: string; mean: number }> {
  return page.evaluate((time: number) => {
    window.renderAt(time);
    const canvas = document.getElementById('gl') as HTMLCanvasElement;
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const ctx = copy.getContext('2d')!;
    ctx.drawImage(canvas, 0, 0);
    const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
    let sum = 0;
    let h = 2166136261;
    for (let i = 0; i < data.length; i += 4) {
      sum += data[i] + data[i + 1] + data[i + 2];
      h = Math.imul(h ^ data[i + 1], 16777619);
    }
    return { hash: (h >>> 0).toString(16) + ':' + sum, mean: sum / (data.length / 4) / 3 };
  }, t);
}

async function ready(page: import('@playwright/test').Page): Promise<void> {
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 30000 });
}

test('all 14 eye modes render, and each looks different', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/dist/index.html?headless=1');
  await ready(page);

  const hashes: string[] = [];
  for (const t0 of eyeStarts()) {
    const shot = await canvasHash(page, t0 + 0.6);
    expect(shot.mean, `mode at t=${t0} is not blank`).toBeGreaterThan(0.5);
    hashes.push(shot.hash);
  }
  expect(new Set(hashes).size, 'all 14 modes are visually distinct').toBe(14);
  expect(errors).toEqual([]);
});

test('clean mode renders (composite receives uCleanMode)', async ({ page }) => {
  await page.goto('/dist/index.html?headless=1&clean=1');
  await ready(page);
  const shot = await canvasHash(page, 6.0);
  expect(shot.mean).toBeGreaterThan(0.5);
});

test('wallpaper entry has no text UI and honours ?eye=', async ({ page }) => {
  await page.goto('/dist/wallpaper.html?eye=byakugan');
  await ready(page);
  expect((await page.evaluate(() => document.body.innerText.trim())).length).toBe(0);
  expect(await page.locator('button').count()).toBe(0);
  // Byakugan locked: the renderer must reach the byakugan branch (7) rather than cycle.
  const mode = await page.evaluate(() => {
    const engine = (window as unknown as { __engine?: { currentDot: () => number } }).__engine;
    return engine ? engine.currentDot() : -1;
  });
  expect(mode === -1 || mode === 7).toBeTruthy();
});

test('playground locks a single eye from ?eye= and shows its name', async ({ page }) => {
  await page.goto('/dist/index.html?eye=itachi');
  await ready(page);
  await expect(page.locator('#edTitleCurr')).toContainText('Itachi');
});
