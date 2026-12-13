import { expect, test } from '@playwright/test';

type EngineHandle = { isRunning: boolean };

async function ready(page: import('@playwright/test').Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 30000 });
}

const running = (page: import('@playwright/test').Page): Promise<boolean> =>
  page.evaluate(() => Boolean((window as unknown as { __engine: EngineHandle }).__engine.isRunning));

// Drawing and reading must happen in the same task: an unpreserved WebGL buffer
// is cleared once the frame is presented.
const frameIsVisible = (page: import('@playwright/test').Page): Promise<boolean> =>
  page.evaluate(() => {
    window.renderAt(0.0);
    const canvas = document.getElementById('gl') as HTMLCanvasElement;
    const copy = document.createElement('canvas');
    copy.width = 64;
    copy.height = 64;
    const ctx = copy.getContext('2d')!;
    ctx.drawImage(canvas, 0, 0, 64, 64);
    const data = ctx.getImageData(0, 0, 64, 64).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return sum > 200;
  });

test('hidden tab stops rendering, visible tab resumes', async ({ page }) => {
  await ready(page, '/dist/index.html');
  await page.waitForTimeout(300);
  expect(await running(page)).toBe(true);

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await running(page)).toBe(false);

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(200);
  expect(await running(page)).toBe(true);
});

test('WebGL context loss stops rendering and restoration rebuilds the pipeline', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page, '/dist/index.html');
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    const canvas = document.getElementById('gl') as HTMLCanvasElement;
    const gl = canvas.getContext('webgl2')!;
    const ext = gl.getExtension('WEBGL_lose_context') as WEBGL_lose_context;
    // The extension is unreachable while the context is lost; keep the handle.
    (window as unknown as { __loseCtx: WEBGL_lose_context }).__loseCtx = ext;
    ext.loseContext();
  });
  await page.waitForTimeout(300);
  expect(await running(page), 'loop stops while the context is gone').toBe(false);

  await page.evaluate(() => {
    (window as unknown as { __loseCtx: WEBGL_lose_context }).__loseCtx.restoreContext();
  });
  await page.waitForTimeout(1500);

  expect(await running(page), 'loop resumes after restore').toBe(true);
  // The scene is drawn again (compare against a black frame).
  expect(await frameIsVisible(page)).toBe(true);

  // Renderer rebuilds programs/targets: a deterministic frame must still work.
  const mean = await page.evaluate(() => {
    window.renderAt(4.0);
    const canvas = document.getElementById('gl') as HTMLCanvasElement;
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const ctx = copy.getContext('2d')!;
    ctx.drawImage(canvas, 0, 0);
    const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
    return sum / (data.length / 4) / 3;
  });
  expect(mean).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});

test('reduced motion draws a static frame instead of animating', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page, '/dist/index.html');
  await page.waitForTimeout(300);
  expect(await running(page)).toBe(false);
  expect(await frameIsVisible(page)).toBe(true);
});

test('reduced motion repaints after a resize instead of going black', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page, '/dist/index.html');
  await page.waitForTimeout(300);
  expect(await running(page)).toBe(false);

  const drawsBefore = await page.evaluate(
    () => (window as unknown as { __engine: { drawCount: number } }).__engine.drawCount
  );
  await page.setViewportSize({ width: 720, height: 1000 });
  await page.waitForTimeout(500); // resize listener is debounced by 120 ms

  const drawsAfter = await page.evaluate(
    () => (window as unknown as { __engine: { drawCount: number } }).__engine.drawCount
  );
  // Repaint without starting the loop.
  expect(drawsAfter).toBeGreaterThan(drawsBefore);
  expect(await running(page)).toBe(false);
  expect(await frameIsVisible(page)).toBe(true);
});

test('WebGL2-less browser gets a message, not a black screen', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      id: string,
      ...rest: unknown[]
    ) {
      if (id === 'webgl2') return null;
      return (original as (...a: unknown[]) => unknown).call(this, id, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto('/dist/index.html');
  const msg = page.locator('#gl-error');
  await expect(msg).toBeVisible();
  await expect(msg).toContainText('WebGL2');
});
