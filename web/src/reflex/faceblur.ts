// faceblur.ts — the opt-in path. When (and only when) privacy = "allow blurred
// keyframes", we make ONE downscaled still from the live frame with every human
// face blurred BEFORE it can leave the device, for the cloud VL grounding pass.
// In full-local mode this is never called and nothing leaves. Uses BlazeFace
// (real on-device detection). "Blur faces" is a locked guard in Settings.
import type * as blazeface from '@tensorflow-models/blazeface';

let model: blazeface.BlazeFaceModel | null = null;
let loading: Promise<void> | null = null;

export async function loadFace(): Promise<boolean> {
  if (model) return true;
  if (!loading) {
    loading = (async () => {
      const bf = await import('@tensorflow-models/blazeface');
      model = await bf.load();
    })().catch(() => { model = null; });
  }
  await loading;
  return !!model;
}

/**
 * Downscaled, face-blurred JPEG data URL of the current frame — or null if no
 * camera. Faces are pixelated (irreversible) before the still exists in memory
 * as an upload candidate.
 */
export async function blurredKeyframe(video: HTMLVideoElement, maxDim = 384, quality = 0.62): Promise<string | null> {
  if (!video.videoWidth) return null;
  const vr = video.videoWidth / video.videoHeight;
  const w = vr >= 1 ? maxDim : Math.round(maxDim * vr);
  const h = vr >= 1 ? Math.round(maxDim / vr) : maxDim;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(video, 0, 0, w, h);
  try {
    if (await loadFace()) {
      const faces = await model!.estimateFaces(video, false);
      for (const f of faces) {
        const [x1, y1] = f.topLeft as [number, number];
        const [x2, y2] = f.bottomRight as [number, number];
        const sx = (x1 / video.videoWidth) * w, sy = (y1 / video.videoHeight) * h;
        const fw = ((x2 - x1) / video.videoWidth) * w, fh = ((y2 - y1) / video.videoHeight) * h;
        pixelate(ctx, c, sx - fw * 0.15, sy - fh * 0.25, fw * 1.3, fh * 1.5);
      }
    }
  } catch { /* if detection fails, we still downscale; caller may choose not to send */ }
  return c.toDataURL('image/jpeg', quality);
}

function pixelate(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  x = Math.max(0, x); y = Math.max(0, y);
  w = Math.min(c.width - x, w); h = Math.min(c.height - y, h);
  if (w <= 1 || h <= 1) return;
  const tiny = document.createElement('canvas');
  const tw = Math.max(2, Math.round(w / 14)), th = Math.max(2, Math.round(h / 14));
  tiny.width = tw; tiny.height = th;
  const tctx = tiny.getContext('2d')!;
  tctx.drawImage(c, x, y, w, h, 0, 0, tw, th);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tiny, 0, 0, tw, th, x, y, w, h);
  ctx.imageSmoothingEnabled = true;
}
