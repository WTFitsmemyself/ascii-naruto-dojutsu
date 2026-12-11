# ascii-naruto-dojutsu

All 14 iconic Naruto dōjutsu rendered in pure 7-bit ASCII at 60 fps inside a single standalone WebGL2 `index.html`.

![All 14 Naruto Eyes in Pure ASCII](preview.png)

- **Live interactive demo:** [https://deathaunter95.github.io/ascii-naruto-dojutsu/](https://deathaunter95.github.io/ascii-naruto-dojutsu/)
- **Clean live wallpaper URL (zero text overlays):** [https://deathaunter95.github.io/ascii-naruto-dojutsu/wallpaper.html](https://deathaunter95.github.io/ascii-naruto-dojutsu/wallpaper.html)
- **Instagram Reel:** [@framekind.lab](https://www.instagram.com/reel/DgzVEdctds2/)

## PC Live Wallpaper (Lively Wallpaper / Wallpaper Engine — No Text Overlays)

`wallpaper.html` is a dedicated zero-HUD, zero-text-overlay widescreen build (`16:9`, `21:9`, `4K`, or portrait) with zero external font/network dependencies, centered dead-center with full 360° chakra shockwaves and cursor gaze tracking.

- **Lively Wallpaper (one-step install):** Download this repository as a `.zip` from GitHub and drag-and-drop the `.zip` straight into **Lively Wallpaper** (`LivelyInfo.json` points directly to `wallpaper.html`), or paste `https://deathaunter95.github.io/ascii-naruto-dojutsu/wallpaper.html` as a Web Wallpaper URL.
- **Wallpaper Engine:** Open `wallpaper.html` (or `index.html?wallpaper=1`) as a Web Wallpaper.

## How it works

- **Zero dependencies, single file:** Everything — 3D raycasted eyeball, SDF dōjutsu geometry, 4x-supersampled glyph atlas, 5-pass bloom/composite shader, full-viewport widescreen/mobile WebGL2 scaling, and optional WebAudio SFX — lives in [`index.html`](index.html).
- **5-pass half-float (`RGBA16F`) WebGL2 pipeline:** Scene SDF pass → dual-sampled proportional ASCII grid pass → bloom threshold extract → separable 2-iteration Gaussian blur → final composite.
- **4x-supersampled ASCII glyph atlas:** 15-level 7-bit ASCII density ramp plus 4 directional edge glyphs (`- / | \`) with a non-zero dark glyph floor so shadows retain terminal texture instead of dropping to flat black holes.
- **Analytic 3D eyeball + SDFs for all 14 dōjutsu:**
  1. `01–03` — 1-Tomoe, 2-Tomoe, and 3-Tomoe Sharingan (spin-burst condensation + curved motion wake)
  2. `04` — Mangekyō · Itachi (3-blade morph + Amaterasu blood tear)
  3. `05` — Mangekyō · Obito & Kakashi (Kamui space-time pinwheel)
  4. `06–07` — Eternal Mangekyō · Sasuke (6-point atomic star) & Madara (straight Choku-Tomoe)
  5. `08` — Byakugan (pearlescent sclera + outward-branching temple/brow/cheekbone socket nerves)
  6. `09` — Tenseigan (azure-cyan 8-petal starburst)
  7. `10–12` — Toad Sage Mode, Kurama Mode, and Six Paths Sage + Kurama Cross
  8. `13–14` — Rinnegan & Rinne Sharingan (9-tomoe crimson ripples)
- **Dithering & glitch transitions:** Triangular-PDF Interleaved Gradient Noise (IGN) eliminates 8-bit dark Mach banding, paired with ASCII-column-snapped RGB chromatic glitch bursts and expanding chakra shockwaves.

## Controls

| Input | Action |
| --- | --- |
| Mouse / Touch drag | 3D gaze tracking across full viewport (smoothly blends back to autonomous saccades after 2s idle); hover/hold near pupil triggers Uchiha squint |
| Click / Tap eye | Instant blink + RGB glitch + shockwave evolving to the next eye |
| Click / Tap timeline segment | Jump directly to any of the 14 eyes (enters `[HOLD]` mode) |
| `Space` (or `[AUTO]` / `[HOLD]`) | Toggle between 32s auto-cycle and holding the current eye |
| `←` / `→` | Step to previous / next eye |
| `G` (or `[GLITCH]`) | Trigger RGB chromatic glitch + chakra shockwave burst |
| `H` (or `[CLEAN: H]`) | Fade out all text/HUD overlays for pure clean view (`index.html`; `?wallpaper=1` or `wallpaper.html` starts permanently clean) |
| `[SOUND: OFF/ON]` (`M` in `wallpaper.html`) | Toggle optional pure-JS procedural WebAudio ocular SFX (blink air, 55 Hz chakra pulse, chime) |

## Run locally

No build step and no `npm install`:

```bash
open index.html
```

Or double-click `index.html` (or `wallpaper.html` for zero overlays) in any WebGL2-capable browser. Pass `?headless=1` to lock `1080×1920` and drive deterministic frames via `window.renderAt(t)`.

## License & disclaimer

Code licensed under the [MIT License](LICENSE) © 2026 Framekind Labs.

Unofficial Naruto fan art created as a shader/creative-coding study; Naruto and all dōjutsu names belong to Masashi Kishimoto / Shueisha / Pierrot.
