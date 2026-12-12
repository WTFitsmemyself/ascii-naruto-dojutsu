import { expect, test } from '@playwright/test';

/**
 * Quality profiles must do real work reduction, not just relabel themselves.
 * Resolution + rendered output are checked everywhere; wall-clock timings need a
 * real GPU, because CI runs on a software rasterizer where the numbers are noise.
 */
const PROFILES = ['performance', 'balanced', 'ultra'] as const;
type Profile = (typeof PROFILES)[number];

const EXPECTED_WIDTH: Record<Profile, number> = {
  performance: Math.round(1080 * 0.7),
  balanced: 1080,
  ultra: Math.min(2160, Math.round(1080 * 1.25)),
};

type EngineHandle = { setQuality: (q: string) => void; renderAt: (t: number) => void };

async function boot(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/dist/index.html?headless=1');
  await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 30000 });
}

/** Renders one frame per profile; draw and read happen in the same task. */
async function renderProfiles(
  page: import('@playwright/test').Page
): Promise<{ quality: Profile; width: number; luma: number }[]> {
  return page.evaluate(
    (profiles: readonly string[]) => {
      const engine = (window as unknown as { __engine: EngineHandle }).__engine;
      const canvas = document.getElementById('gl') as HTMLCanvasElement;
      const copy = document.createElement('canvas');
      const ctx = copy.getContext('2d')!;
      return profiles.map((quality): { quality: string; width: number; luma: number } => {
        engine.setQuality(quality);
        engine.renderAt(3.0);
        copy.width = canvas.width;
        copy.height = canvas.height;
        ctx.drawImage(canvas, 0, 0);
        const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
        return { quality, width: canvas.width, luma: sum / (data.length / 4) / 3 };
      });
    },
    PROFILES as readonly string[]
  ) as Promise<{ quality: Profile; width: number; luma: number }[]>;
}

test('each quality profile renders the frame at its own scale', async ({ page }) => {
  await boot(page);
  const results = await renderProfiles(page);
  expect(results.map((r) => r.quality)).toEqual([...PROFILES]);
  for (const r of results) {
    expect(r.width, `${r.quality} render scale`).toBe(EXPECTED_WIDTH[r.quality as Profile]);
    // A profile that breaks the pipeline renders a black frame.
    expect(r.luma, `${r.quality} renders content`).toBeGreaterThan(0.5);
  }
});

test.describe('profile timings', () => {
  test.skip(
    Boolean(process.env.CI),
    'wall-clock frame times are meaningless on CI software rendering; run locally'
  );

  test('quality profiles trade resolution and bloom passes for speed', async ({ page }) => {
    await boot(page);

    const time = async (quality: Profile): Promise<{ width: number; medianMs: number }> =>
      page.evaluate(
        ({ quality, frames }) => {
          const engine = (window as unknown as { __engine: EngineHandle }).__engine;
          engine.setQuality(quality);
          const canvas = document.getElementById('gl') as HTMLCanvasElement;
          const gl = canvas.getContext('webgl2')!;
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
          return { width: canvas.width, medianMs: samples[Math.floor(samples.length / 2)] };
        },
        { quality, frames: 24 }
      );

    const perf = await time('performance');
    const balanced = await time('balanced');
    const ultra = await time('ultra');
    console.log('perf profile timings', { perf, balanced, ultra });

    // Fewer pixels + one blur iteration instead of two must be measurably cheaper.
    expect(perf.medianMs).toBeLessThan(balanced.medianMs * 0.95);
    // Ultra is allowed to be slower, but must stay well inside the 60 fps budget on
    // this reference machine (1080x1920 headless lock).
    expect(ultra.medianMs).toBeLessThan(1000 / 60);
  });
});
