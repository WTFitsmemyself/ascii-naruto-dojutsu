/**
 * Vite emits one self-contained HTML per entry, so each entry gets its own build:
 * a shared chunk could not be inlined and would break file:// + Lively loading.
 */
import { build } from 'vite';
import { rmSync } from 'node:fs';

const entries = ['index.html', 'wallpaper.html'];

rmSync('dist', { recursive: true, force: true });
await build({ build: { rollupOptions: { input: `index.html` } } });
await build({ build: { emptyOutDir: false, rollupOptions: { input: 'wallpaper.html' } } });
console.log(`built ${entries.join(' + ')} -> dist/`);
