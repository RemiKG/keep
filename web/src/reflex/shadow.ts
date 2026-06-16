// shadow.ts — the real, on-device shadow-puppet transform. A live camera frame
// is drawn ONLY to an offscreen canvas here, reduced to luminance, and rendered
// as a warm two-tone silhouette. The raw frame is never shown as a <video> and
// never uploaded — the silhouette is all anyone (owner included) ever sees.
// Privacy-by-construction, not by policy. Also returns a real motion metric.

const SIL = { r: 36, g: 26, b: 17 }; // #241A11

export function createSilhouette() {
  const small = document.createElement('canvas');
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  const buf = document.createElement('canvas');
  const bctx = buf.getContext('2d')!;
  let prev: Float32Array | null = null;

  /** Draw the current frame as a two-tone silhouette onto `ctx`; return motion 0..1. */
  function draw(video: HTMLVideoElement, ctx: CanvasRenderingContext2D): number {
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    if (!cw || !ch || !video.videoWidth) return 0;
    // sample at low res (privacy + speed); keep aspect by cover-cropping
    const sw = 128, sh = Math.max(1, Math.round((128 * ch) / cw));
    if (small.width !== sw || small.height !== sh) { small.width = sw; small.height = sh; buf.width = sw; buf.height = sh; }
    // cover-fit source into small
    const vr = video.videoWidth / video.videoHeight, tr = sw / sh;
    let dw = sw, dh = sh, dx = 0, dy = 0;
    if (vr > tr) { dw = sh * vr; dx = (sw - dw) / 2; } else { dh = sw / vr; dy = (sh - dh) / 2; }
    sctx.drawImage(video, dx, dy, dw, dh);
    const img = sctx.getImageData(0, 0, sw, sh);
    const d = img.data;
    const lum = new Float32Array(sw * sh);
    let mean = 0;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      lum[p] = l; mean += l;
    }
    mean /= lum.length;
    // motion = normalized mean abs luminance delta
    let motion = 0;
    if (prev) { let s = 0; for (let p = 0; p < lum.length; p++) s += Math.abs(lum[p] - prev[p]); motion = Math.min(1, s / lum.length / 42); }
    prev = lum;
    // adaptive threshold: shadows (below) → silhouette; a soft band for puppet edges
    const thr = Math.max(28, Math.min(210, mean * 0.82));
    const band = 26;
    const out = bctx.createImageData(sw, sh);
    const od = out.data;
    for (let p = 0, i = 0; p < lum.length; p++, i += 4) {
      // smoothstep: fully silhouette below thr-band, fades to 0 above thr
      const t = (thr - lum[p]) / band;
      const a = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
      od[i] = SIL.r; od[i + 1] = SIL.g; od[i + 2] = SIL.b; od[i + 3] = Math.round(a * 235);
    }
    bctx.putImageData(out, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = true;
    (ctx as any).imageSmoothingQuality = 'high';
    ctx.drawImage(buf, 0, 0, cw, ch);
    // warm floor shadow for depth
    const grd = ctx.createLinearGradient(0, ch * 0.72, 0, ch);
    grd.addColorStop(0, 'rgba(36,26,17,0)');
    grd.addColorStop(1, 'rgba(36,26,17,0.28)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, ch * 0.72, cw, ch * 0.28);
    return motion;
  }
  return { draw };
}
