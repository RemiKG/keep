// palette.ts — Keep's locked design tokens. ONE source of truth so nothing drifts.
// "Lantern Shadow-Puppet Theatre": hand-cut paper toy-theatre, warm lantern light.
// Cream + walnut-espresso ink + amber-gold. NO RED, EVER. (mirrored to CSS vars in styles.css)

export const PAL = {
  cream: '#F5F3EF', // base paper
  creamHi: '#FCFBF7', // lit paper highlight
  paper2: '#ECE6DB', // card paper (one layer down)
  paper3: '#E2DACB', // recessed paper
  edge: '#D7CDBA', // paper deckle edge
  ink: '#2B2119', // walnut-espresso — primary ink
  ink2: '#5B4A37', // secondary warm brown
  inkSoft: '#8C7A63', // faint labels
  amber: '#E8A33D', // accent — lantern gold
  amberHi: '#F5C871', // lantern highlight
  amberDp: '#C57C22', // amber shadow
  sil: '#241A11', // shadow-puppet silhouette (deepest)
  stage: '#37281B', // lantern-stage backdrop (deep walnut)
  stage2: '#483623', // stage mid
  glow: '#F7D68F', // soft lantern bloom
  furBack: '#C79A5E', // keeper fur (back / darker tan)
  furBelly: '#EAD9B8', // keeper fur (belly / light)
  mask: '#3A2A1B', // keeper eye-mask + tail tip
};

export type PaletteKey = keyof typeof PAL;

// canonical demo strings + numbers (matches step-2 copy.mjs)
export const COPY = {
  name: 'Keep',
  tagline: 'Keep an eye on the ones who keep you company.',
  coined: "Your pet has been telling you things all day. Now you'll finally hear them.",
  triad: 'You watch nothing. It watches everything. It tells you only what matters.',
  pet: 'Biscuit',
  spoken: "I'm coming home soon, Biscuit.",
} as const;

export const VOICES = ['You (cloned)', 'Hearth', 'Willow', 'Pebble'] as const;
export const ZONES = ['Door', 'Bed', 'Bowl', 'Window'] as const;
export const SOUNDS = ['bark', 'whine', 'meow', 'crash', 'alarm', 'doorbell'] as const;
export type SoundClass = (typeof SOUNDS)[number];
