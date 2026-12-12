import { expect, test } from '@playwright/test';

/**
 * Quality profiles must do real work reduction, not just relabel themselves.
 * renderAt() flushes the pipeline, so these are wall-clock GPU+CPU frame times.
 */
interface Timing {
  quality: string;
  width: number;
  medianMs: number;
  mean: number;
}

async function timeProfile(
  page: import('@playwright/test').Page,
  quality: 'performance' | 'balanced' | 'ultra',
  frames = 24
): Promise<Timing> {
  return page.evaluate(
    async ({ quality, frames }) => {
      const engine = (
        window as unknown as {
          __engine: { setQuality: (q: string) => void; renderAt: (t: number) => void };
        }
      ).__engine;
      engine.setQuality(quality);
      const gl = (document.getElementById('gl') as HTMLCanvasElement).getContext('webgl2')!;
      const pixel = new Uint8Array(4);
      // gl.finish() is a no-op in Chrome, so force a real sync with readPixels.
      const sync = (): void => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      };
      for (let i = 0; i < 3; i++) engine.renderAt(2.0); // warm up / reallocate
      sync();
      const samples: number[] = [];
      const BATCH = 8;
      for (let i = 0; i < frames; i++) {
        const t = performance.now();
        for (let k = 0; k < BATCH; k++) engine.renderAt(2.0 + (i * BATCH + k) * 0.01);
        sync();
        samples.push((performance.now() - t) / BATCH);
      }
      samples.sort((a, b) => a - b);
      const canvas = document.getElementById('gl') as HTMLCanvasElement;
      return {
        quality,
        width: canvas.width,
        medianMs: samples[Math.floor(samples.length / 2)],
        mean: samples.reduce((a, b) => a + b, 0) / samples.length,
      };
    },
    { quality, frames }
  );
}

test('quality profiles trade resolution and bloom passes for speed', async ({ page }) => {
  await page.goto('/dist/index.html?headless=1');
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 30000 });

  const perf = await timeProfile(page, 'performance');
  const balanced = await timeProfile(page, 'balanced');
  const ultra = await timeProfile(page, 'ultra');
  console.log('perf profile timings', { perf, balanced, ultra });

  // Render scale is applied to the internal render target.
  expect(perf.width).toBe(Math.round(1080 * 0.7));
  expect(balanced.width).toBe(1080);
  expect(ultra.width).toBe(Math.min(2160, Math.round(1080 * 1.25)));

  // Fewer pixels + one blur iteration instead of two must be measurably cheaper.
  expect(perf.medianMs).toBeLessThan(balanced.medianMs * 0.95);
  // Ultra is allowed to be slower, but must stay well inside the 60 fps budget on
  // this reference machine (1080x1920 headless lock).
  expect(ultra.medianMs).toBeLessThan(1000 / 60);
});
