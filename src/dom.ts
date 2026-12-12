/** True when the browser can actually give us a WebGL2 context. */
export function hasWebGL2(): boolean {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

/** Replaces the canvas with a readable message instead of a black screen. */
export function showWebglFallback(canvas: HTMLCanvasElement): void {
  const msg = document.createElement('div');
  msg.id = 'gl-error';
  msg.setAttribute('role', 'alert');
  msg.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'padding:2rem',
    'text-align:center',
    'font:600 16px/1.6 ui-monospace,monospace',
    'color:#f2c9c9',
    'background:#05060a',
    'z-index:9999',
  ].join(';');
  msg.textContent =
    'This experience needs WebGL2, which this browser or GPU does not provide. ' +
    'Try a recent Chrome, Edge, Firefox or Safari with hardware acceleration enabled.';
  canvas.replaceWith(msg);
}
