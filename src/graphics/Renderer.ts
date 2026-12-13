/**
 * WebGL2 back end: owns the GL context, programs, glyph atlas and render targets.
 * Knows nothing about eyes or time — it draws whatever RenderState it is given.
 */
import { QUALITY_PROFILES, type QualityName, type RenderState } from '../types';
import quadVert from '../shaders/quad.vert.glsl?raw';
import sceneFrag from '../shaders/scene.frag.glsl?raw';
import asciiFrag from '../shaders/ascii.frag.glsl?raw';
import bloomExtractFrag from '../shaders/bloom-extract.frag.glsl?raw';
import blurFrag from '../shaders/blur.frag.glsl?raw';
import compositeFrag from '../shaders/composite.frag.glsl?raw';

export class WebGLUnavailableError extends Error {
  constructor() {
    super('WebGL2 is not available in this browser.');
    this.name = 'WebGLUnavailableError';
  }
}

interface Target {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;

const DENSITY_GLYPHS = [' ', '.', ':', ';', 'i', '+', '=', 'c', 'x', 'o', 'X', '0', '8', '%', '@'];
const EDGE_GLYPHS = ['-', '/', '|', '\\'];
const ALL_GLYPHS = DENSITY_GLYPHS.concat(EDGE_GLYPHS); // 19 glyphs
const CELL_BASE_W = 8.0;
const CELL_BASE_H = 1920 / 135;

export interface Size {
  width: number;
  height: number;
  cols: number;
  rows: number;
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;

  width = 1080;
  height = 1920;
  cols = 135;
  rows = 135;
  quality: QualityName = 'balanced';
  /** Viewport asked for by the app, before the quality render scale. */
  private logical: Size | null = null;

  private programScene!: WebGLProgram;
  private programAscii!: WebGLProgram;
  private programExtract!: WebGLProgram;
  private programBlur!: WebGLProgram;
  private programComposite!: WebGLProgram;

  private uScene!: Uniforms;
  private uAscii!: Uniforms;
  private uExtract!: Uniforms;
  private uBlur!: Uniforms;
  private uComposite!: Uniforms;

  private atlas!: WebGLTexture;
  private vao!: WebGLVertexArrayObject;
  private targetScene: Target | null = null;
  private targetAscii: Target | null = null;
  private targetBloomA: Target | null = null;
  private targetBloomB: Target | null = null;

  constructor(canvas: HTMLCanvasElement, opts: { preserveDrawingBuffer?: boolean } = {}) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: Boolean(opts.preserveDrawingBuffer),
      powerPreference: 'high-performance',
    });
    if (!gl) throw new WebGLUnavailableError();
    this.gl = gl;
  }

  /** (Re)build every GPU resource. Safe to call again after context restore. */
  init(): void {
    const gl = this.gl;
    this.programScene = this.link(quadVert, sceneFrag);
    this.programAscii = this.link(quadVert, asciiFrag);
    this.programExtract = this.link(quadVert, bloomExtractFrag);
    this.programBlur = this.link(quadVert, blurFrag);
    this.programComposite = this.link(quadVert, compositeFrag);

    this.uScene = this.uniforms(this.programScene, [
      'uRes',
      'uTime',
      'uGaze',
      'uBlink',
      'uSquint',
      'uCleanMode',
      'uEyeMode',
      'uTomoeCount',
      'uRot',
      'uWake',
      'uMangekyo',
      'uTearProg',
      'uCrossExt',
      'uByakuganSpread',
      'uByakuganPulse',
      'uBloomPulse',
      'uShockwaves[0]',
      'uShockwaves[1]',
      'uShockB[0]',
      'uShockB[1]',
    ]);
    this.uAscii = this.uniforms(this.programAscii, [
      'uScene',
      'uAtlas',
      'uRes',
      'uGrid',
      'uDarkTint',
      'uCleanMode',
      'uTime',
    ]);
    this.uExtract = this.uniforms(this.programExtract, ['uAscii']);
    this.uBlur = this.uniforms(this.programBlur, ['uTex', 'uDir']);
    this.uComposite = this.uniforms(this.programComposite, [
      'uAscii',
      'uBloom',
      'uRes',
      'uGrid',
      'uAuraTint',
      'uBloomGain',
      'uGlitch',
      'uCleanMode',
      'uTime',
    ]);

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.atlas = this.buildGlyphAtlas();
  }

  /** Allocate render targets for a viewport. Cheap no-op when nothing changed. */
  setSize(size: Size): void {
    this.logical = { ...size };
    const scale = QUALITY_PROFILES[this.quality].renderScale;
    const width = Math.min(2160, Math.round(size.width * scale));
    const height = Math.min(2160, Math.round(size.height * scale));
    this.width = width;
    this.height = height;
    this.cols = size.cols;
    this.rows = size.rows;

    this.canvas.width = width;
    this.canvas.height = height;
    this.destroyTargets();
    this.targetScene = this.makeTarget(width, height);
    this.targetAscii = this.makeTarget(width, height);
    this.targetBloomA = this.makeTarget(Math.max(64, width >> 1), Math.max(64, height >> 1));
    this.targetBloomB = this.makeTarget(Math.max(64, width >> 1), Math.max(64, height >> 1));
  }

  setQuality(quality: QualityName): void {
    if (quality === this.quality) return;
    this.quality = quality;
    if (this.logical) this.setSize(this.logical);
  }

  render(state: RenderState, cleanMode: boolean): void {
    const gl = this.gl;
    const { width: W, height: H, cols: GRID_COLS, rows: GRID_ROWS } = this;
    const cleanVal = cleanMode ? 1.0 : 0.0;
    const scene = this.targetScene!;
    const ascii = this.targetAscii!;
    const bloomA = this.targetBloomA!;
    const bloomB = this.targetBloomB!;

    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo);
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.programScene);
    gl.uniform2f(this.uScene.uRes, W, H);
    gl.uniform1f(this.uScene.uTime, state.t);
    gl.uniform2f(this.uScene.uGaze, state.yaw, state.pitch);
    gl.uniform1f(this.uScene.uBlink, state.blink);
    gl.uniform1f(this.uScene.uSquint, state.squint);
    gl.uniform1f(this.uScene.uCleanMode, cleanVal);
    gl.uniform1i(this.uScene.uEyeMode, state.eyeMode);
    gl.uniform1f(this.uScene.uTomoeCount, state.tomoeCount);
    gl.uniform1f(this.uScene.uRot, state.rot);
    gl.uniform1f(this.uScene.uWake, state.wake);
    gl.uniform1f(this.uScene.uMangekyo, state.mangekyo);
    gl.uniform1f(this.uScene.uTearProg, state.tearProg);
    gl.uniform1f(this.uScene.uCrossExt, state.crossExt);
    gl.uniform1f(this.uScene.uByakuganSpread, state.byakuganSpread);
    gl.uniform1f(this.uScene.uByakuganPulse, state.byakuganPulse);
    gl.uniform1f(this.uScene.uBloomPulse, state.bloomPulse);
    const s0 = state.activeShocks[0];
    const s1 = state.activeShocks[1];
    gl.uniform4f(this.uScene['uShockwaves[0]'], s0.age, s0.str, s0.tint[0], s0.tint[1]);
    gl.uniform4f(this.uScene['uShockwaves[1]'], s1.age, s1.str, s1.tint[0], s1.tint[1]);
    gl.uniform2f(this.uScene['uShockB[0]'], s0.tint[2], 0);
    gl.uniform2f(this.uScene['uShockB[1]'], s1.tint[2], 0);
    this.drawQuad();

    gl.bindFramebuffer(gl.FRAMEBUFFER, ascii.fbo);
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.programAscii);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, scene.tex);
    gl.uniform1i(this.uAscii.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(this.uAscii.uAtlas, 1);
    gl.uniform2f(this.uAscii.uRes, W, H);
    gl.uniform2f(this.uAscii.uGrid, GRID_COLS, GRID_ROWS);
    gl.uniform3f(this.uAscii.uDarkTint, state.darkTint[0], state.darkTint[1], state.darkTint[2]);
    gl.uniform1f(this.uAscii.uCleanMode, cleanVal);
    gl.uniform1f(this.uAscii.uTime, state.t);
    this.drawQuad();

    gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
    gl.viewport(0, 0, bloomA.w, bloomA.h);
    gl.useProgram(this.programExtract);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ascii.tex);
    gl.uniform1i(this.uExtract.uAscii, 0);
    this.drawQuad();

    gl.useProgram(this.programBlur);
    const iterations = QUALITY_PROFILES[this.quality].bloomIterations;
    for (let i = 0; i < iterations; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomB.fbo);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
      gl.uniform1i(this.uBlur.uTex, 0);
      gl.uniform2f(this.uBlur.uDir, 1.0 / bloomA.w, 0.0);
      this.drawQuad();

      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bloomB.tex);
      gl.uniform1i(this.uBlur.uTex, 0);
      gl.uniform2f(this.uBlur.uDir, 0.0, 1.0 / bloomA.h);
      this.drawQuad();
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.programComposite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ascii.tex);
    gl.uniform1i(this.uComposite.uAscii, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
    gl.uniform1i(this.uComposite.uBloom, 1);
    gl.uniform2f(this.uComposite.uRes, W, H);
    gl.uniform2f(this.uComposite.uGrid, GRID_COLS, GRID_ROWS);
    gl.uniform3f(this.uComposite.uAuraTint, state.auraTint[0], state.auraTint[1], state.auraTint[2]);
    gl.uniform1f(this.uComposite.uBloomGain, 1.0 + state.bloomPulse * 0.45);
    gl.uniform1f(this.uComposite.uGlitch, state.glitch);
    gl.uniform1f(this.uComposite.uCleanMode, cleanVal);
    gl.uniform1f(this.uComposite.uTime, state.t);
    this.drawQuad();
  }

  flush(): void {
    this.gl.finish();
  }

  dispose(): void {
    const gl = this.gl;
    this.destroyTargets();
    for (const p of [
      this.programScene,
      this.programAscii,
      this.programExtract,
      this.programBlur,
      this.programComposite,
    ]) {
      if (p) gl.deleteProgram(p);
    }
    if (this.atlas) gl.deleteTexture(this.atlas);
    if (this.vao) gl.deleteVertexArray(this.vao);
  }

  private drawQuad(): void {
    this.gl.bindVertexArray(this.vao);
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
  }

  private compile(type: number, src: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) + '\n' + src);
    }
    return shader;
  }

  private link(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const program = gl.createProgram()!;
    gl.attachShader(program, this.compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(program, this.compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'program link failed');
    }
    return program;
  }

  private uniforms(program: WebGLProgram, names: string[]): Uniforms {
    const map: Uniforms = {};
    for (const name of names) map[name] = this.gl.getUniformLocation(program, name);
    return map;
  }

  private buildGlyphAtlas(): WebGLTexture {
    const gl = this.gl;
    const ss = 4;
    const gw = Math.round(CELL_BASE_W * ss);
    const gh = Math.round(CELL_BASE_H * ss);
    const cols = ALL_GLYPHS.length;
    const c = document.createElement('canvas');
    c.width = gw * cols;
    c.height = gh;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 44px "JetBrains Mono", "Cascadia Mono", "Consolas", "Courier New", monospace';
    for (let i = 0; i < cols; i++) {
      const ch = ALL_GLYPHS[i];
      if (ch === ' ') continue;
      ctx.fillText(ch, i * gw + gw * 0.5, gh * 0.52);
    }
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  private makeTarget(w: number, h: number): Target {
    const gl = this.gl;
    const useHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_float'));
    gl.getExtension('OES_texture_float_linear');
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (useHalfFloat) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (useHalfFloat && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    }
    return { fbo, tex, w, h };
  }

  private destroyTargets(): void {
    const gl = this.gl;
    for (const t of [this.targetScene, this.targetAscii, this.targetBloomA, this.targetBloomB]) {
      if (!t) continue;
      gl.deleteFramebuffer(t.fbo);
      gl.deleteTexture(t.tex);
    }
    this.targetScene = this.targetAscii = this.targetBloomA = this.targetBloomB = null;
  }
}
