// svg.ts — hand-vector art, ported verbatim from the step-2 render harness
// (kit.mjs / scene.mjs / brand.mjs) so the live app is pixel-faithful to the
// approved mockups. These return SVG-markup strings; React wrappers in art.tsx
// drop them into <svg> nodes. Everything is deterministic hand-cut vector —
// never diffusion — which is why it never reads as AI.
import { PAL as P } from './palette';

export const esc = (s: unknown) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---- shared defs (rendered once, hidden, at app root) ---------------------
export const DEFS = `
  <filter id="cut" x="-8%" y="-8%" width="116%" height="116%">
    <feTurbulence type="fractalNoise" baseFrequency="0.013 0.015" numOctaves="2" seed="7" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="3.1" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="cut2" x="-8%" y="-8%" width="116%" height="116%">
    <feTurbulence type="fractalNoise" baseFrequency="0.009 0.011" numOctaves="2" seed="12" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="5.0" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="drop" x="-30%" y="-30%" width="160%" height="160%">
    <feDropShadow dx="0" dy="3" stdDeviation="4.2" flood-color="${P.ink}" flood-opacity="0.20"/>
  </filter>
  <filter id="drop2" x="-40%" y="-40%" width="180%" height="180%">
    <feDropShadow dx="0" dy="7" stdDeviation="10" flood-color="${P.ink}" flood-opacity="0.18"/>
  </filter>
  <filter id="bloom" x="-120%" y="-120%" width="340%" height="340%"><feGaussianBlur stdDeviation="16"/></filter>
  <filter id="bloomS" x="-120%" y="-120%" width="340%" height="340%"><feGaussianBlur stdDeviation="7"/></filter>
  <filter id="grainF"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" stitchTiles="stitch"/>
    <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.7 0"/></filter>
  <radialGradient id="lantern" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="${P.glow}"/>
    <stop offset="42%" stop-color="${P.amber}" stop-opacity="0.62"/>
    <stop offset="100%" stop-color="${P.amber}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${P.glow}"/><stop offset="0.5" stop-color="${P.amber}"/><stop offset="1" stop-color="${P.amberDp}"/>
  </linearGradient>
  <radialGradient id="scrimR" cx="50%" cy="38%" r="72%">
    <stop offset="0" stop-color="${P.glow}"/><stop offset="55%" stop-color="${P.amber}"/><stop offset="100%" stop-color="${P.amberDp}"/>
  </radialGradient>
  <linearGradient id="paperV" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${P.creamHi}"/><stop offset="1" stop-color="${P.cream}"/>
  </linearGradient>
  <linearGradient id="cap" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${P.amber}"/><stop offset="1" stop-color="${P.amberDp}"/>
  </linearGradient>
  <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="6" stroke="${P.ink}" stroke-width="1" stroke-opacity="0.5"/>
  </pattern>
  <pattern id="weave" width="7" height="7" patternUnits="userSpaceOnUse">
    <path d="M0 3.5H7M3.5 0V7" stroke="${P.amberDp}" stroke-width="0.6" stroke-opacity="0.18"/>
  </pattern>
  <pattern id="stipple" width="7" height="7" patternUnits="userSpaceOnUse">
    <circle cx="1.6" cy="1.6" r="0.9" fill="${P.ink}" fill-opacity="0.35"/>
    <circle cx="5" cy="4.6" r="0.7" fill="${P.ink}" fill-opacity="0.28"/>
  </pattern>`;

export const grain = (w: number, h: number, op = 0.05) =>
  `<rect x="0" y="0" width="${w}" height="${h}" filter="url(#grainF)" opacity="${op}" style="mix-blend-mode:multiply"/>`;

// ---- the KEEPER (parametric meerkat) — one body, posed ---------------------
type Pose = 'watch' | 'raise' | 'ask' | 'settle';
const POSES: Record<Pose, { tilt: number; lx: number; ly: number; glow: number; gr: number; eye: string }> = {
  watch: { tilt: -3, lx: 186, ly: 232, glow: 0.52, gr: 44, eye: 'alert' },
  raise: { tilt: 9, lx: 200, ly: 64, glow: 1.0, gr: 84, eye: 'warm' },
  ask: { tilt: 15, lx: 192, ly: 150, glow: 0.72, gr: 54, eye: 'ask' },
  settle: { tilt: 10, lx: 154, ly: 250, glow: 0.3, gr: 32, eye: 'soft' },
};
function eyes(kind: string) {
  const L = 88, R = 128, y = 97;
  const look = kind === 'warm' ? 1.6 : 0;
  const dn = kind === 'ask' ? 1.4 : 0;
  if (kind === 'soft') {
    return `<path d="M${L - 7} ${y} q7 5 14 0" stroke="${P.ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
            <path d="M${R - 7} ${y} q7 5 14 0" stroke="${P.ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  }
  const eye = (cx: number) => `<circle cx="${cx}" cy="${y}" r="6.4" fill="${P.creamHi}"/>
     <circle cx="${cx + look}" cy="${y + dn}" r="3.2" fill="${P.ink}"/>
     <circle cx="${cx + look + 1.4}" cy="${y + dn - 1.7}" r="1.15" fill="#fff" opacity="0.92"/>`;
  return eye(L) + eye(R);
}
function lantern(x: number, y: number, r: number, glow: number) {
  return `
  <ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r}" fill="url(#lantern)" opacity="${glow}" filter="url(#bloom)"/>
  <line x1="${x}" y1="${y - r * 0.42}" x2="${x}" y2="${y - 22}" stroke="${P.ink}" stroke-width="2"/>
  <path d="M${x - 5} ${y - 22} a5 5 0 0 1 10 0" fill="none" stroke="${P.ink}" stroke-width="2"/>
  <path d="M${x - 9} ${y - 12} h18 l-2 21 a7 5 0 0 1 -14 0 Z" fill="${P.amber}" stroke="${P.ink}" stroke-width="1.6"/>
  <rect x="${x - 11}" y="${y - 14}" width="22" height="4" rx="2" fill="${P.ink}"/>
  <ellipse cx="${x}" cy="${y - 1}" rx="4.2" ry="6" fill="${P.glow}"/>
  <rect x="${x - 11}" y="${y + 7}" width="22" height="3.4" rx="1.7" fill="${P.ink}"/>`;
}
export function keeper(pose: Pose = 'watch', { x = 0, y = 0, scale = 1 } = {}) {
  const p = POSES[pose] || POSES.watch;
  const brad = (bx: number, by: number) =>
    `<circle cx="${bx}" cy="${by}" r="3" fill="${P.mask}"/><circle cx="${bx}" cy="${by}" r="1.1" fill="${P.furBelly}"/>`;
  const body = `
    <path d="M150 232 C 178 250, 180 288, 166 313" fill="none" stroke="${P.furBack}" stroke-width="15" stroke-linecap="round"/>
    <path d="M158 256 l12 5 M162 280 l9 4" stroke="${P.mask}" stroke-width="2" opacity="0.4"/>
    <circle cx="166" cy="310" r="8.5" fill="${P.mask}"/>
    <g filter="url(#cut)">
      <path d="M98 248 C 92 276, 92 300, 96 310 H112 C 114 288, 116 266, 118 250 Z" fill="${P.furBack}"/>
      <path d="M120 250 C 122 272, 124 292, 128 310 H144 C 146 288, 144 266, 138 248 Z" fill="${P.furBack}"/>
    </g>
    <ellipse cx="102" cy="311" rx="16" ry="6" fill="${P.mask}"/><ellipse cx="138" cy="311" rx="16" ry="6" fill="${P.mask}"/>
    <g filter="url(#cut2)"><path d="M108 112 C 84 112, 74 142, 74 192 C 74 234, 82 260, 108 262 C 134 260, 150 234, 150 192 C 150 142, 132 112, 108 112 Z" fill="${P.furBack}"/></g>
    <path d="M108 128 C 92 128, 84 152, 84 194 C 84 228, 90 250, 108 250 C 126 250, 132 228, 132 194 C 132 152, 124 128, 108 128 Z" fill="${P.furBelly}" filter="url(#cut)"/>
    <path d="M118 150 C 126 172, 126 210, 120 236 M130 158 C 136 178, 134 206, 128 228" stroke="${P.furBack}" stroke-width="1.8" opacity="0.3" fill="none"/>
    <g filter="url(#cut)"><path d="M72 128 C 58 140, 56 172, 60 196 C 62 206, 72 206, 72 194 C 70 170, 74 148, 82 138 Z" fill="${P.furBack}"/></g>
    ${brad(76, 130)}
    <g filter="url(#cut)"><path d="M76 110 C 96 126, 120 126, 140 110 C 144 120, 140 128, 132 132 C 116 140, 100 140, 84 132 C 76 128, 72 120, 76 110 Z" fill="${P.amber}"/></g>
    <path d="M104 130 C 114 150, 112 184, 104 206 C 98 210, 90 208, 88 202 C 96 180, 96 150, 92 132 Z" fill="${P.amberDp}" filter="url(#cut)"/>
    <path d="M80 118 C 100 132, 118 132, 136 118" stroke="${P.amberDp}" stroke-width="2" fill="none" opacity="0.5"/>
    <g transform="rotate(${p.tilt} 108 112)">
      <g filter="url(#cut2)"><path d="M108 50 C 136 50, 148 74, 144 100 C 141 116, 124 126, 108 128 C 92 126, 75 116, 72 100 C 68 74, 80 50, 108 50 Z" fill="${P.furBack}"/></g>
      <path d="M108 62 C 130 62, 140 82, 137 104 C 134 116, 122 122, 108 124 C 94 122, 82 116, 79 104 C 76 82, 86 62, 108 62 Z" fill="${P.furBelly}" filter="url(#cut)"/>
      <g filter="url(#cut)"><ellipse cx="72" cy="92" rx="11" ry="9" fill="${P.furBack}"/><ellipse cx="144" cy="92" rx="11" ry="9" fill="${P.furBack}"/></g>
      <ellipse cx="73" cy="93" rx="5.5" ry="4.4" fill="${P.mask}"/><ellipse cx="143" cy="93" rx="5.5" ry="4.4" fill="${P.mask}"/>
      <g transform="rotate(-14 88 97)"><ellipse cx="88" cy="97" rx="15" ry="8.4" fill="${P.mask}" opacity="0.85"/></g>
      <g transform="rotate(14 128 97)"><ellipse cx="128" cy="97" rx="15" ry="8.4" fill="${P.mask}" opacity="0.85"/></g>
      ${eyes(p.eye)}
      <path d="M100 114 C 103 123, 113 123, 116 114 C 116 123, 112 128, 108 128 C 104 128, 100 123, 100 114 Z" fill="${P.furBelly}"/>
      <ellipse cx="108" cy="116" rx="4.6" ry="3.4" fill="${P.ink}"/>
      <path d="M108 119 C 108 125, 104 127, 101 126 M108 119 C 108 125, 112 127, 115 126" stroke="${P.ink}" stroke-width="1.4" fill="none"/>
      <g filter="url(#cut)"><path d="M70 82 C 74 44, 142 44, 146 82 C 132 74, 120 72, 108 72 C 96 72, 84 74, 70 82 Z" fill="url(#cap)"/>
        <rect x="68" y="76" width="80" height="12" rx="6" fill="${P.amberDp}"/></g>
      <circle cx="108" cy="42" r="7.5" fill="${P.amberHi}" stroke="${P.ink}" stroke-width="1.4"/>
    </g>`;
  const sx = 146, sy = 124;
  const mx = (sx + p.lx) / 2, my = (sy + p.ly) / 2;
  const near = `
    <g filter="url(#cut)"><path d="M${sx} ${sy - 6} Q${mx + 9} ${my - 8} ${p.lx} ${p.ly + 7}
      q10 6 3 16 Q${mx + 3} ${my + 9} ${sx - 8} ${sy + 10} Z" fill="${P.furBack}"/></g>
    <ellipse cx="${p.lx}" cy="${p.ly + 11}" rx="7.5" ry="6.5" fill="${P.furBelly}"/>
    ${brad(sx, sy)}`;
  const extra =
    pose === 'ask'
      ? `<g filter="url(#drop)"><circle cx="182" cy="60" r="17" fill="${P.creamHi}"/></g>
         <text x="182" y="68" font-family="Fraunces" font-weight="700" font-size="24" fill="${P.amberDp}" text-anchor="middle" style="font-variation-settings:'opsz' 40">?</text>`
      : '';
  const behind = p.glow > 0.6 ? `<ellipse cx="120" cy="312" rx="${92 * p.glow}" ry="19" fill="url(#lantern)" opacity="${0.5 * p.glow}"/>` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale})"><g>${behind}${body}${near}${lantern(p.lx, p.ly, p.gr, p.glow)}${extra}</g></g>`;
}
export const KEEPER_W = 220, KEEPER_H = 330; // native design box

// ---- the shadow-puppet pet (hand-cut silhouette) --------------------------
type PetPose = 'stand' | 'sit' | 'nap' | 'door';
export function shadowPet(pose: PetPose = 'stand', bx: number, by: number, s = 1, { fill = P.sil, op = 0.95 } = {}) {
  const E = (cx: number, cy: number, rx: number, ry: number) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
  const leg = (x: number, top: number, w = 13) =>
    `<path d="M${x - w / 2} ${top} h${w} v${-top - 2} q0 5 -3 6 h${-(w - 6)} q-3 -1 -3 -6 Z" fill="${fill}"/><path d="M${x - w / 2 - 3} 0 h${w + 8} q2 3 -1 5 h${-(w + 6)} q-3 -2 -2 -5Z" fill="${fill}"/>`;
  const hind = (x: number) =>
    `${E(x, -54, 23, 30)}<path d="M${x - 7} -42 h13 v40 q0 5 -3 6 h-7 q-3 -1 -3 -6 Z" fill="${fill}"/><path d="M${x - 9} 0 h20 q2 3 -1 5 h-18 q-3 -2 -1 -5Z" fill="${fill}"/>`;
  const headGrp = (hy: number, earKind: string) => {
    const ear =
      earKind === 'perk'
        ? `<path d="M86 ${hy - 18} C 78 ${hy - 40} 92 ${hy - 50} 104 ${hy - 44} C 100 ${hy - 26} 96 ${hy - 14} 94 ${hy - 8} Z" fill="${fill}"/>`
        : `<path d="M84 ${hy - 14} C 74 ${hy - 24} 72 ${hy - 44} 82 ${hy - 50} C 94 ${hy - 42} 96 ${hy - 20} 96 ${hy - 4} Z" fill="${fill}"/>`;
    return `
      ${ear}
      ${E(98, hy, 25, 24)}
      <path d="M116 ${hy - 12} C 144 ${hy - 14} 156 ${hy - 6} 154 ${hy + 4} C 154 ${hy + 14} 142 ${hy + 16} 122 ${hy + 14} C 114 ${hy + 8} 112 ${hy - 4} 116 ${hy - 12} Z" fill="${fill}"/>
      <path d="M150 ${hy + 2} q6 1 6 6 q-4 2 -8 0 Z" fill="${fill}"/>`;
  };
  let inner: string;
  if (pose === 'nap') {
    inner = `${E(4, -30, 84, 34)}${E(-54, -30, 30, 28)}
      <path d="M-74 -26 C -92 -22 -100 -30 -96 -40 C -88 -34 -80 -34 -72 -38 Z" fill="${fill}"/>
      <path d="M-40 -50 C -44 -62 -32 -70 -22 -64 C -26 -50 -34 -44 -40 -40 Z" fill="${fill}"/>
      <path d="M78 -44 C 104 -60 108 -30 92 -18 C 100 -34 92 -44 74 -40 Z" fill="${fill}"/>
      ${E(-30, -2, 16, 8)}${E(2, -2, 16, 8)}`;
  } else if (pose === 'sit') {
    inner = `${E(-40, -40, 40, 44)}<path d="M-64 0 C -66 -30 -50 -44 -34 -40 C -30 -14 -34 0 -40 2 Z" fill="${fill}"/>
      ${E(20, -46, 42, 40)}${E(46, -52, 26, 30)}
      <path d="M40 -66 C 56 -88 76 -96 96 -92 C 100 -78 92 -64 76 -58 Z" fill="${fill}"/>
      ${headGrp(-96, 'perk')}
      ${leg(40, -40)}${leg(56, -44)}
      <path d="M-56 -50 C -76 -58 -86 -46 -84 -34 C -78 -46 -68 -50 -58 -50 Z" fill="${fill}"/>`;
  } else {
    const hy = pose === 'door' ? -96 : -104;
    const ear = pose === 'door' ? 'flop' : 'perk';
    const tail =
      pose === 'door'
        ? `<path d="M-84 -50 C -108 -46 -120 -34 -116 -20 C -108 -34 -96 -42 -84 -44 Z" fill="${fill}"/>`
        : `<path d="M-84 -66 C -108 -80 -122 -70 -120 -52 C -112 -66 -98 -70 -84 -62 Z" fill="${fill}"/>`;
    inner = `${tail}
      ${E(-52, -66, 38, 32)}${E(-4, -68, 72, 31)}${E(56, -62, 29, 31)}
      <path d="M44 -80 C 56 -104 76 -114 ${pose === 'door' ? 96 : 98} ${hy - 4} C 100 ${hy + 6} 92 ${hy + 18} 78 -82 C 64 -76 52 -76 44 -80 Z" fill="${fill}"/>
      ${headGrp(hy, ear)}
      ${hind(-54)}${hind(-38)}
      ${leg(44, -52)}${leg(60, -54)}`;
  }
  return `<g transform="translate(${bx} ${by}) scale(${s})" opacity="${op}"><g filter="url(#cut)">${inner}</g></g>`;
}

export function shadowProp(kind: string, x: number, y: number, s: number, { fill = P.sil } = {}) {
  const op = 0.8;
  const props: Record<string, string> = {
    door: `<g transform="translate(${x} ${y})" opacity="${op}"><g filter="url(#cut)">
      <rect x="0" y="0" width="${s}" height="${s * 2.3}" rx="4" fill="${fill}"/>
      <rect x="${s * 0.1}" y="${s * 0.12}" width="${s * 0.8}" height="${s * 0.9}" rx="3" fill="${P.amberDp}" opacity="0.5"/>
      <circle cx="${s * 0.82}" cy="${s * 1.2}" r="${s * 0.06}" fill="${P.glow}" opacity="0.7"/></g></g>`,
    window: `<g transform="translate(${x} ${y})" opacity="${op}"><g filter="url(#cut)">
      <rect x="0" y="0" width="${s}" height="${s * 1.15}" rx="4" fill="${fill}"/>
      <path d="M${s * 0.5} 4 V${s * 1.1} M4 ${s * 0.55} H${s - 4}" stroke="${P.amberDp}" stroke-width="${s * 0.05}"/>
      <path d="M${s * 0.12} ${s * 1.3} l${s * 0.16} ${s * 0.5} M${s * 0.5} ${s * 1.3} l${s * 0.16} ${s * 0.5}" stroke="${P.glow}" stroke-width="1.5" opacity="0.5"/></g></g>`,
    bowl: `<g transform="translate(${x} ${y})" opacity="${op}"><g filter="url(#cut)">
      <path d="M0 0 C 0 ${s * 0.7} ${s} ${s * 0.7} ${s} 0 C ${s * 0.7} ${s * 0.22} ${s * 0.3} ${s * 0.22} 0 0 Z" fill="${fill}"/></g></g>`,
    bed: `<g transform="translate(${x} ${y})" opacity="${op}"><g filter="url(#cut)">
      <path d="M0 ${s * 0.3} C 0 0 ${s} 0 ${s} ${s * 0.3} C ${s} ${s * 0.5} 0 ${s * 0.5} 0 ${s * 0.3} Z" fill="${fill}"/>
      <ellipse cx="${s * 0.5}" cy="${s * 0.3}" rx="${s * 0.42}" ry="${s * 0.12}" fill="${P.amberDp}" opacity="0.4"/></g></g>`,
  };
  return props[kind] || '';
}

// ---- the proscenium stage, split into balanced parts so React can slot the
// live <canvas> silhouette (or the SVG shadow-pet) inside the clip group. ----
export function stageParts(w: number, h: number, { glow = 1, props = ['door', 'window'] as string[], id = 's' } = {}) {
  const x = 0, y = 0;
  const iw = w - 40, ih = h - 46, ix = x + 20, iy = y + 18;
  let shad = '';
  if (props.includes('window')) shad += shadowProp('window', ix + iw * 0.12, iy + ih * 0.14, iw * 0.2);
  if (props.includes('door')) shad += shadowProp('door', ix + iw * 0.7, iy + ih * 0.1, iw * 0.26);
  if (props.includes('bowl')) shad += shadowProp('bowl', ix + iw * 0.2, iy + ih * 0.78, iw * 0.12);
  if (props.includes('bed')) shad += shadowProp('bed', ix + iw * 0.62, iy + ih * 0.8, iw * 0.3);
  const cid = `scrimClip_${id}`;
  const scrimInner = `
    <rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="url(#scrimR)" opacity="${0.55 + 0.45 * glow}"/>
    <rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="url(#weave)"/>
    <rect x="${ix}" y="${iy + ih * 0.66}" width="${iw}" height="${ih * 0.34}" fill="${P.amberDp}" opacity="0.5"/>
    ${shad}`;
  const dim = `<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="${P.sil}" opacity="${(1 - glow) * 0.35}"/>`;
  const frame = `
    <g filter="url(#cut2)">
      <path d="M${x} ${y + h} V${y + 14} a14 14 0 0 1 14 -14 H${x + w - 14} a14 14 0 0 1 14 14 V${y + h} h-20 V${y + 30} a10 10 0 0 0 -10 -10 H${x + 30} a10 10 0 0 0 -10 10 V${y + h} Z" fill="${P.ink}"/>
    </g>
    <path d="M${ix} ${iy + 2} H${ix + iw}" stroke="${P.amber}" stroke-width="2" opacity="0.5"/>
    <rect x="${ix - 2}" y="${iy - 2}" width="${iw + 4}" height="${ih + 4}" rx="15" fill="none" stroke="${P.amberDp}" stroke-width="1.5" opacity="0.6"/>
    <g filter="url(#cut)"><path d="M${x} ${y + h - 14} h${w} v14 a8 8 0 0 1 -8 8 H${x + 8} a8 8 0 0 1 -8 -8 Z" fill="${P.stage}"/></g>`;
  return { cid, scrimInner, dim, frame, scrim: { x: ix, y: iy, w: iw, h: ih } };
}

// ---- brand: the eye-'e', the wordmark, the app mark -----------------------
function eyeE(cx: number, cy: number, R: number, { look = 0, cream = P.creamHi, plain = false } = {}) {
  const r = R * 0.58;
  const iy = cy - R * 0.15;
  const iris = `
    <circle cx="${cx + look}" cy="${iy}" r="${R * 0.3}" fill="${P.amber}"/>
    <circle cx="${cx + look}" cy="${iy}" r="${R * 0.15}" fill="${P.ink}"/>
    <circle cx="${cx + look + R * 0.11}" cy="${iy - R * 0.11}" r="${R * 0.07}" fill="${cream}"/>`;
  if (plain) {
    return `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${P.ink}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${cream}"/>${iris}`;
  }
  const barY = cy + R * 0.3, barH = R * 0.26;
  const ax = cx + (R - 2) * Math.cos(0.34), ay = cy + (R - 2) * Math.sin(0.34);
  return `
  <circle cx="${cx}" cy="${cy}" r="${R}" fill="${P.ink}"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${cream}"/>
  <rect x="${cx - R}" y="${barY - barH / 2}" width="${2 * R}" height="${barH}" fill="${P.ink}"/>
  <circle cx="${ax}" cy="${ay}" r="${R * 0.26}" fill="${cream}"/>
  ${iris}`;
}
export function wordmark(x: number, y: number, s = 1, { underline = true } = {}) {
  const ink = P.ink;
  const K = `
    <rect x="0" y="-120" width="30" height="120" rx="10" fill="${ink}"/>
    <path d="M26 -62 L86 -120" stroke="${ink}" stroke-width="30" stroke-linecap="round"/>
    <path d="M24 -58 L92 2" stroke="${ink}" stroke-width="30" stroke-linecap="round"/>`;
  const eye1 = eyeE(158, -48, 47, { look: 3 });
  const eye2 = eyeE(262, -48, 47, { look: 3 });
  const p = `
    <g transform="translate(322 0)">
      <rect x="0" y="-92" width="29" height="150" rx="12" fill="${ink}"/>
      <circle cx="46" cy="-46" r="46" fill="${ink}"/>
      <circle cx="52" cy="-46" r="21" fill="${P.creamHi}"/>
    </g>`;
  const und = underline ? `<path d="M4 26 q210 -12 414 0" stroke="${P.amber}" stroke-width="9" fill="none" stroke-linecap="round" filter="url(#cut)"/>` : '';
  return `<g transform="translate(${x} ${y}) scale(${s})"><g filter="url(#cut)">${K}${p}</g>${eye1}${eye2}${und}</g>`;
}
export function appMark(x: number, y: number, sz: number) {
  const r = sz * 0.22;
  return `<g transform="translate(${x} ${y})">
    <g filter="url(#drop2)"><g filter="url(#cut2)"><rect x="0" y="0" width="${sz}" height="${sz}" rx="${sz * 0.24}" fill="${P.ink}"/></g></g>
    <rect x="${sz * 0.08}" y="${sz * 0.08}" width="${sz * 0.84}" height="${sz * 0.84}" rx="${sz * 0.18}" fill="none" stroke="${P.amberDp}" stroke-width="${sz * 0.015}" opacity="0.6"/>
    ${eyeE(sz * 0.34, sz * 0.44, r, { look: sz * 0.02, cream: P.cream, plain: true })}
    ${eyeE(sz * 0.66, sz * 0.44, r, { look: sz * 0.02, cream: P.cream, plain: true })}
    <path d="M${sz * 0.28} ${sz * 0.72} q${sz * 0.22} ${sz * 0.12} ${sz * 0.44} 0" stroke="${P.amber}" stroke-width="${sz * 0.035}" fill="none" stroke-linecap="round"/>
  </g>`;
}
// the two amber watching eyes = the "ee" of Keep (chrome mark)
export function eyesMark(x: number, y: number, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <circle cx="0" cy="0" r="9" fill="${P.creamHi}" stroke="${P.ink}" stroke-width="1.6"/>
    <circle cx="20" cy="0" r="9" fill="${P.creamHi}" stroke="${P.ink}" stroke-width="1.6"/>
    <circle cx="1.5" cy="0" r="4" fill="${P.amber}"/><circle cx="21.5" cy="0" r="4" fill="${P.amber}"/>
    <circle cx="1.5" cy="0" r="1.8" fill="${P.ink}"/><circle cx="21.5" cy="0" r="1.8" fill="${P.ink}"/></g>`;
}

// ---- day/night paper wheel; frac 0..1 across the day ----------------------
export function dayNightWheel(cx: number, cy: number, r: number, frac: number) {
  const ang = frac * 360 - 90;
  const rad = (ang * Math.PI) / 180;
  const sx = cx + Math.cos(rad) * (r - 8), sy = cy + Math.sin(rad) * (r - 8);
  const night = frac > 0.5;
  return `
  <g filter="url(#drop)"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${night ? P.stage : P.paper2}"/></g>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${P.ink2}" stroke-width="1.5" stroke-dasharray="2 4" opacity="0.5"/>
  <circle cx="${cx}" cy="${cy}" r="${r - 1}" fill="none" stroke="${P.ink}" stroke-width="1"/>
  <circle cx="${sx}" cy="${sy}" r="6" fill="${night ? P.glow : P.amber}" filter="url(#bloomS)"/>
  <circle cx="${sx}" cy="${sy}" r="4.5" fill="${night ? P.creamHi : P.amberHi}"/>
  ${night ? `<path d="M${sx + 3} ${sy - 3} a4 4 0 1 0 0 6 a3 3 0 0 1 0 -6Z" fill="${P.stage}"/>` : ''}`;
}

// a small shadow-pet thumbnail on amber (for timeline / alert)
export function shadowThumb(pose: PetPose, w = 72, h = 72, s = 0.24) {
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${w}" height="${h}" fill="url(#scrimR)"/>${shadowPet(pose, w / 2, h - 6, s)}</svg>`;
}
