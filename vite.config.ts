import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

// Lively Wallpaper needs its sidecars next to wallpaper.html inside the build.
const livelySidecars = ['LivelyInfo.json', 'LivelyProperties.json', 'preview.png'];

export default defineConfig({
  // Relative asset URLs keep the built HTML usable straight from file://.
  base: './',
  plugins: [
    viteSingleFile({ removeViteModuleLoader: true }),
    {
      name: 'copy-lively-sidecars',
      closeBundle() {
        for (const file of livelySidecars) {
          copyFileSync(here(file), here(`dist/${file}`));
        }
      },
    },
  ],
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 1024 * 1024,
    // One entry per build (see scripts/build.mjs) so each page inlines into a
    // single self-contained file that also works from file://.
    rollupOptions: { input: here('index.html') },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
