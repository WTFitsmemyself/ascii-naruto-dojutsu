# ascii-naruto-dojutsu

All 14 iconic Naruto dōjutsu rendered in pure 7-bit ASCII at 60 fps by one shared WebGL2 engine, built into two self-contained HTML files.

![All 14 Naruto Eyes in Pure ASCII](preview.png)

Upstream demo (built from the original, pre-refactor HTML files):

- **1. Interactive Playground (`index.html`):** [https://deathaunter95.github.io/ascii-naruto-dojutsu/](https://deathaunter95.github.io/ascii-naruto-dojutsu/) — Pick and lock onto **any single eye** (`1-Tomoe` through `Rinne Sharingan`) or click **`⟳ Cycle All`**, replay signature awakening animations (`[REPLAY ABILITY]`), trigger blinks (`[BLINK]`) and RGB chromatic glitches (`[GLITCH]`), track with mouse/touch, toggle procedural WebAudio SFX, or hide all UI overlays (`H`).
- **2. Clean Zero-UI Live Wallpaper (`wallpaper.html`):** [https://deathaunter95.github.io/ascii-naruto-dojutsu/wallpaper.html](https://deathaunter95.github.io/ascii-naruto-dojutsu/wallpaper.html) — **100% zero text overlays** and zero external font/network dependencies for **Lively Wallpaper** and **Wallpaper Engine**, complete with `LivelyProperties.json` native customization and `?eye=...` URL locking.
- **Instagram Reel:** [@framekind.lab](https://www.instagram.com/reel/DgzVEdctds2/)

## What changed from upstream

Upstream [`deathaunter95/ascii-naruto-dojutsu`](https://github.com/deathaunter95/ascii-naruto-dojutsu)
shipped two standalone HTML files with the whole renderer inlined in each, and the
two copies had already drifted apart. This branch keeps the visual identity
byte-for-byte and rebuilds the delivery around it:

- one shared renderer (`src/graphics/Renderer.ts`) and one engine (`src/Engine.ts`)
  behind both entries;
- TypeScript, Vite, ESLint, Prettier and Playwright, including a pixel-parity test
  against the pre-refactor HTML (`tests/fixtures/legacy/`), so "no visual change"
  is measured rather than claimed;
- quality profiles, WebGL context-loss recovery, hidden-tab suspension,
  reduced-motion support and a real WebGL2 compatibility message;
- Docker/Nginx deployment and GitHub Actions CI.

Rendering itself — SDF scene, ASCII pass, bloom, composite — is unchanged; the
shaders moved verbatim into `src/shaders/`.

## Architecture

```text
src/
├── sim.ts                 pure time -> render state math (14-eye table, no DOM/GL)
├── Engine.ts              animation state machine, rAF loop, pointer + lifecycle
├── graphics/Renderer.ts   WebGL2 programs, glyph atlas, render targets, passes
├── shaders/               quad.vert + scene/ascii/bloom-extract/blur/composite
├── app/playground.ts      HUD, eye pills, keyboard, SFX   (thin: DOM only)
├── app/wallpaper.ts       Lively properties, click-to-evolve (thin: DOM only)
├── config.ts              URL parameters shared by both entries
├── audio.ts               procedural WebAudio SFX
└── dom.ts                 WebGL2 probe + unsupported-browser message
```

`sim.ts` is a set of pure functions of `t`, so a frame can be computed at any
timestamp; `?headless=1` uses that to lock a `1080×1920` render and expose
`window.renderAt(t)` for deterministic captures.

### Adding an eye mode

1. Add a segment to `EYE_SEGMENTS` in `src/sim.ts` (timing, HUD text, accent
   colours) — that array drives the cycle, the pill strip and the HUD.
2. Handle its `uEyeMode` branch in `src/shaders/scene.frag.glsl`.
3. If it needs ambient tint, extend `themeForEyeMode()`.
4. Add the slug to `EYE_SLUGS` in `src/config.ts` so `?eye=<slug>` works.
5. `npm test` — the 14-mode test asserts every mode renders and looks distinct.

## PC Live Wallpaper (Lively Wallpaper / Wallpaper Engine)

`wallpaper.html` fills `16:9`, `21:9`, `4K`, and portrait monitors edge-to-edge with zero DOM text, centered dead-center with full 360° chakra shockwaves and cursor gaze tracking.

- **Lively Wallpaper (one-step install):** Download this repository as a `.zip` from GitHub and drag-and-drop the `.zip` into **Lively Wallpaper** (`LivelyInfo.json` + `LivelyProperties.json` are included automatically). Right-click the wallpaper -> **Customize** to switch between **Auto-Cycle All 14 Eyes** or **Lock Single Eye**, toggle click-to-evolve or 3D mouse tracking, and adjust **Spin Speed**.
- **Wallpaper Engine / Web URL:** Open `wallpaper.html` directly, or lock any eye via URL query param:
  - `wallpaper.html?eye=itachi`
  - `wallpaper.html?eye=sasuke`
  - `wallpaper.html?eye=byakugan`
  - `wallpaper.html?eye=rinnegan`
  - Supported `?eye=` slugs: `1-tomoe`, `2-tomoe`, `3-tomoe`, `itachi`, `kamui`, `sasuke`, `madara`, `byakugan`, `tenseigan`, `sage`, `kurama`, `sixpaths`, `rinnegan`, `rinnesharingan` (or indices `0`–`13`).

## How it works

- **Zero dependencies:** Everything — 3D raycasted eyeball, SDF dōjutsu geometry, 4x-supersampled glyph atlas, 5-pass bloom/composite shader, full-viewport widescreen/mobile WebGL2 scaling, and optional WebAudio SFX — runs directly in the browser with no build step.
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

## Controls (`index.html`)

| Input | Action |
| --- | --- |
| Eye Selector Pills / Timeline | Lock permanently onto any single eye (`1-Tomoe` … `Rinne Sharingan`) or click `⟳ Cycle All` |
| Mouse / Touch drag | 3D gaze tracking across full viewport (blends back to autonomous saccades after 2s idle); hover/hold near pupil triggers Uchiha squint |
| Click / Tap eye | Instant blink + RGB glitch + shockwave advancing to the next eye |
| `R` (`[REPLAY ABILITY]`) | Replay the active eye's signature awakening animation + shockwave |
| `B` (`[BLINK]`) | Trigger a natural opaque eyelid blink |
| `G` (`[GLITCH]`) | Trigger RGB chromatic glitch + chakra shockwave burst |
| `Space` | Toggle between `⟳ Cycle All` and holding the current eye |
| `←` / `→` | Step to previous / next eye |
| `M` (`[SOUND: OFF/ON]`) | Toggle optional pure-JS procedural WebAudio ocular SFX (blink air, 55 Hz chakra pulse, chime) |
| `H` (`[HIDE UI: H]`) | Fade out all UI overlays (move mouse to reveal faint `SHOW UI [H]` restore pill) |

## Configuration

| Parameter | Values | Meaning |
| --- | --- | --- |
| `?eye=` | slug or `0`–`13` | Lock one eye |
| `?cycle=1` | flag | Ignore `?eye=` and cycle all 14 |
| `?quality=` | `performance` / `balanced` / `ultra` | Render profile (default `balanced`) |
| `?speed=` | `0.2`–`2.5` | Rotation speed multiplier |
| `?track=0` | flag | Disable cursor gaze tracking |
| `?click=0` | flag | Disable click-to-evolve |
| `?headless=1` | flag | Lock `1080×1920`, no rAF, deterministic `window.renderAt(t)` |

| Profile | Render scale | Blur iterations | Frame time* |
| --- | ---: | ---: | ---: |
| `performance` | 0.70 | 1 | 2.33 ms |
| `balanced` | 1.00 | 2 | 4.70 ms |
| `ultra` | 1.25 (capped at 2160 px) | 2 | 6.43 ms |

\* `tests/e2e/perf.spec.ts`, 1080×1920, Chrome/ANGLE-Metal, median of 24 samples.
Absolute numbers are machine-specific; the test enforces the profile *ratios* and
that `ultra` stays inside a 60 fps budget.

## Run locally

```bash
npm ci
npm run dev        # http://localhost:5173/index.html and /wallpaper.html
npm run build      # -> dist/index.html + dist/wallpaper.html (+ Lively sidecars)
npm test           # Playwright: parity, all 14 modes, lifecycle, perf
npm run typecheck
npm run lint
```

`npm run build` inlines each entry into a single self-contained HTML file, so
`dist/index.html` still opens from `file://` — the Lively requirement. The source
`index.html`/`wallpaper.html` are now Vite entry points and must be served
(`npm run dev`), not opened directly.

## Docker

```bash
docker compose up -d --build      # http://localhost:8080/
HTTP_PORT=9000 docker compose up -d --build
docker compose ps
docker compose down
```

The image builds the bundle in a Node stage and serves it from
`nginxinc/nginx-unprivileged` on port 8080: unprivileged user, read-only root
filesystem, all capabilities dropped, gzip on, HTML and `LivelyProperties.json`
served `no-cache`. The container renders nothing — WebGL runs in the visitor's
browser, so no GPU is needed on the host.

## License & disclaimer

Code licensed under the [MIT License](LICENSE) © 2026 Framekind Labs.

Unofficial Naruto fan art created as a shader/creative-coding study; Naruto and all dōjutsu names belong to Masashi Kishimoto / Shueisha / Pierrot.
