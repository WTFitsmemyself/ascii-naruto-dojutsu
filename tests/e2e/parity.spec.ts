import { expect, test } from '@playwright/test';

/**
 * The refactor's hard gate: the new shared renderer must reproduce the legacy
 * build's pixels. The legacy files are frozen fixtures (git history, pre-refactor).
 */
const TIMES = [0, 1.2, 3.4, 5.0, 7.7, 11.1, 14.5, 17.2, 19.9, 22.3, 25.5, 27.8, 31.9];

interface Diff {
  t: number;
  maxDelta: number;
  diffRatio: number;
  sizeA: string;
  sizeB: string;
}

async function compare(
  page: import('@playwright/test').Page,
  a: string,
  b: string,
  viewport: { width: number; height: number }
): Promise<Diff[]> {
  await page.setViewportSize(viewport);
  await page.goto(
    `/tests/fixtures/parity-harness.html?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}` +
      `&w=${viewport.width}&h=${viewport.height}`
  );
  return page.evaluate(
    (times: number[]) =>
      (
        window as unknown as {
          compareAll: (t: number[]) => Promise<Diff[]>;
        }
      ).compareAll(times),
    TIMES
  );
}

function assertParity(diffs: Diff[]): void {
  for (const d of diffs) {
    expect(d.sizeA, `render size at t=${d.t}`).toBe(d.sizeB);
    // 1 LSB of rounding is allowed; anything visible is a regression.
    expect(d.maxDelta, `max channel delta at t=${d.t}`).toBeLessThanOrEqual(1);
    expect(d.diffRatio, `fraction of channels off by >2 at t=${d.t}`).toBeLessThan(0.001);
  }
}

test('playground: shared engine matches legacy HTML pixel-for-pixel', async ({ page }) => {
  const diffs = await compare(
    page,
    '/tests/fixtures/legacy/index.html?headless=1',
    '/dist/index.html?headless=1',
    { width: 1080, height: 1920 }
  );
  assertParity(diffs);
});

test('wallpaper: shared engine matches legacy HTML pixel-for-pixel', async ({ page }) => {
  const diffs = await compare(
    page,
    '/tests/fixtures/legacy/wallpaper.html?headless=1',
    '/dist/wallpaper.html?headless=1',
    { width: 1920, height: 1080 }
  );
  assertParity(diffs);
});
