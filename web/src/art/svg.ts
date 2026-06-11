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
