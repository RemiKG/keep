// pieces.tsx — React wrappers around the hand-vector art. The illustrative
// pieces are pixel-faithful ports; live numerals + stage host real data.
import { forwardRef } from 'react';
import { keeper, shadowPet, wordmark, appMark, eyesMark, dayNightWheel, stageParts } from './svg';

type KeeperPose = 'watch' | 'raise' | 'ask' | 'settle';
type PetPose = 'stand' | 'sit' | 'nap' | 'door';

/** The keeper (meerkat), sized by height; native 220×330 with padding for the raised lantern glow. */
export function Keeper({ pose = 'watch', height = 120, className = '', style }: { pose?: KeeperPose; height?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      className={`keeper ${className}`}
      viewBox="-56 -64 340 448"
      style={{ height, width: 'auto', display: 'block', ...style }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: keeper(pose, { x: 0, y: 0, scale: 1 }) }}
    />
  );
}

/** A shadow-puppet pet on amber (used for demo/thumbnail/no-camera). */
export function ShadowPet({ pose = 'stand', width = 120, height = 100, className = '' }: { pose?: PetPose; width?: number; height?: number; className?: string }) {
  const inner = `<rect x="0" y="0" width="${width}" height="${height}" fill="url(#scrimR)"/>${shadowPet(pose, width / 2, height - 6, (height / 300) * 0.9)}`;
  return <svg className={className} viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" dangerouslySetInnerHTML={{ __html: inner }} />;
}

export function Wordmark({ height = 60, underline = true, className = '' }: { height?: number; underline?: boolean; className?: string }) {
  // wordmark native box roughly x[0..414] y[-120..40]; pad a little
  return (
    <svg className={className} viewBox="-8 -132 430 184" style={{ height, width: 'auto', display: 'block' }} role="img" aria-label="Keep"
      dangerouslySetInnerHTML={{ __html: wordmark(0, 0, 1, { underline }) }} />
  );
}

export function EyesMark({ size = 20, className = '' }: { size?: number; className?: string }) {
  return <svg className={className} viewBox="-12 -12 44 24" style={{ height: size, width: 'auto', display: 'block' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: eyesMark(0, 0, 1) }} />;
}

export function AppMark({ size = 96, className = '' }: { size?: number; className?: string }) {
  return <svg className={className} viewBox="0 0 512 512" width={size} height={size} role="img" aria-label="Keep app icon" dangerouslySetInnerHTML={{ __html: appMark(0, 0, 512) }} />;
}

export function DayNightWheel({ frac = 0.8, size = 30 }: { frac?: number; size?: number }) {
  return <svg className="wheel" viewBox="-2 -2 34 34" style={{ width: size, height: size, display: 'block' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: dayNightWheel(15, 15, 15, frac) }} />;
}

/**
 * The lit stage. Renders the proscenium/scrim/apron in SVG and slots the pet in
 * the clip group: a live <canvas> silhouette (real camera) or the SVG shadow-pet
 * (demo / no camera). Raw frames are only ever drawn to the canvas here — never
 * shown as a video element, never uploaded.
 */
export const Stage = forwardRef<HTMLCanvasElement, {
  w?: number; h?: number; glow?: number; props?: string[]; id?: string;
  pet?: PetPose | 'live' | 'none'; className?: string;
}>(function Stage({ w = 352, h = 296, glow = 1, props = ['door', 'window'], id = 's', pet = 'none', className = '' }, canvasRef) {
  const { cid, scrimInner, dim, frame, scrim } = stageParts(w, h, { glow, props, id });
  return (
    <svg className={`stage-svg ${className}`} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <clipPath id={cid}>
        <rect x={scrim.x} y={scrim.y} width={scrim.w} height={scrim.h} rx={14} />
      </clipPath>
      <g clipPath={`url(#${cid})`}>
        <g dangerouslySetInnerHTML={{ __html: scrimInner }} />
        {pet === 'live' ? (
          <foreignObject x={scrim.x} y={scrim.y} width={scrim.w} height={scrim.h}>
            <canvas ref={canvasRef} width={Math.round(scrim.w)} height={Math.round(scrim.h)} style={{ width: '100%', height: '100%', display: 'block' }} />
          </foreignObject>
        ) : pet !== 'none' ? (
          <g dangerouslySetInnerHTML={{ __html: shadowPet(pet as PetPose, scrim.x + scrim.w * (pet === 'door' ? 0.4 : pet === 'nap' ? 0.52 : 0.46), scrim.y + scrim.h * 0.88, (scrim.h / 300) * 0.92) }} />
        ) : null}
        <g dangerouslySetInnerHTML={{ __html: dim }} />
      </g>
      <g dangerouslySetInnerHTML={{ __html: frame }} />
    </svg>
  );
});

/** Split-flap numerals — dark walnut tiles, cream mono glyphs, a seam across. */
export function SplitFlap({ value, h = 34, className = '' }: { value: string | number; h?: number; className?: string }) {
  const chars = String(value).split('');
  const tw = Math.round(h * 0.66);
  const fs = Math.round(h * 0.62);
  const dw = Math.round(tw * 0.5);
  return (
    <span className={`flap ${className}`} style={{ height: h }}>
      {chars.map((ch, i) => {
        const isDot = ch === '.' || ch === ':' || ch === ' ';
        return (
          <span key={i} className={`tile${isDot ? ' dot' : ''}`} style={{ width: isDot ? dw : tw, height: h, fontSize: fs }}>
            <span className="g" key={ch + '-' + i}>{ch === ' ' ? ' ' : ch}</span>
          </span>
        );
      })}
    </span>
  );
}

/** The amber TTS waveform (money shot). Bars animate; count fixed to match art. */
export function Waveform({ bars = 34, active = true }: { bars?: number; active?: boolean }) {
  return (
    <div className="wave" aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const base = 6 + Math.abs(Math.sin(i * 0.9) * 22) + (i % 3) * 3;
        return <i key={i} style={{ height: base, animationDelay: `${(i % 7) * 0.08}s`, animationPlayState: active ? 'running' : 'paused' }} />;
      })}
    </div>
  );
}
