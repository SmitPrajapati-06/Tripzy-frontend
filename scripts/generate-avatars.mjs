/**
 * Generates the 25 Tripzy avatar illustrations as local SVG assets in
 * src/assets/avatars/. Run with: node scripts/generate-avatars.mjs
 * The output is committed; this script exists so the set can be regenerated
 * or extended consistently. IDs must stay in sync with backend AVATAR_IDS.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'avatars');

const SKIN = ['#FDE2CF', '#F6C7A3', '#E3A97C', '#C88A5C', '#9D6440', '#6F4429'];
const BG = [
  ['#C4B5FD', '#F0ABFC'], ['#A5F3FC', '#C4B5FD'], ['#FDE68A', '#FCA5A5'], ['#BBF7D0', '#A5F3FC'],
  ['#FBCFE8', '#DDD6FE'], ['#FED7AA', '#FDE68A'], ['#DDD6FE', '#A5B4FC'], ['#99F6E4', '#BBF7D0'],
];
const INK = '#2A1E3F';

// --- Hair (back layer drawn behind the head, front layer over it) --------------
const hair = {
  short: (c) => ({
    front: `<path d="M37 56 C35 35 47 27 60 27 C74 27 86 35 83 56 C80 46 71 39 60 40 C49 40 40 46 37 56Z" fill="${c}"/>`,
  }),
  side: (c) => ({
    front: `<path d="M36 58 C33 34 50 25 65 27 C80 29 87 41 84 57 C79 45 63 37 45 50 C41 53 38 55 36 58Z" fill="${c}"/>`,
  }),
  long: (c) => ({
    back: `<path d="M33 58 C32 33 46 25 60 25 C75 25 88 33 87 58 L89 97 C82 101 74 98 72 92 L48 92 C46 98 38 101 31 97Z" fill="${c}"/>`,
    front: `<path d="M37 55 C37 36 48 29 60 29 C73 29 84 37 83 55 C77 44 67 39 56 41 C48 43 42 48 37 55Z" fill="${c}"/>`,
  }),
  bob: (c) => ({
    back: `<path d="M32 62 C30 33 46 25 60 25 C74 25 90 33 88 62 C88 74 84 80 80 82 L40 82 C36 80 32 74 32 62Z" fill="${c}"/>`,
    front: `<path d="M37 56 C38 37 49 30 61 30 C73 30 83 38 83 56 C74 50 70 42 64 39 C58 46 47 52 37 56Z" fill="${c}"/>`,
  }),
  curly: (c) => {
    const pts = [[38, 50], [41, 39], [49, 31], [60, 28], [71, 31], [79, 39], [82, 50], [44, 44], [60, 36], [76, 44]];
    return {
      back: pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9.5" fill="${c}"/>`).join(''),
      front: `<path d="M39 52 C42 40 52 35 60 35 C68 35 78 40 81 52 C74 45 67 43 60 43 C53 43 46 45 39 52Z" fill="${c}"/>`,
    };
  },
  afro: (c) => ({
    back: `<circle cx="60" cy="48" r="31" fill="${c}"/>`,
    front: `<path d="M38 52 C40 41 50 36 60 36 C70 36 80 41 82 52 C75 47 68 45 60 45 C52 45 45 47 38 52Z" fill="${c}"/>`,
  }),
  bun: (c) => ({
    back: `<circle cx="60" cy="23" r="11" fill="${c}"/>`,
    front: `<path d="M37 56 C35 36 47 29 60 29 C73 29 85 36 83 56 C78 45 70 40 60 40 C50 40 42 45 37 56Z" fill="${c}"/>`,
  }),
  puffs: (c) => ({
    back: `<circle cx="35" cy="38" r="12" fill="${c}"/><circle cx="85" cy="38" r="12" fill="${c}"/>`,
    front: `<path d="M37 55 C36 37 47 30 60 30 C73 30 84 37 83 55 C78 45 70 41 60 41 C50 41 42 45 37 55Z" fill="${c}"/>`,
  }),
  spiky: (c) => ({
    front: `<path d="M37 56 C35 44 38 36 40 33 L44 37 L46 27 L52 33 L56 23 L61 32 L66 23 L70 33 L76 27 L77 37 L81 33 C84 38 85 46 83 56 C78 46 70 41 60 41 C50 41 42 46 37 56Z" fill="${c}"/>`,
  }),
  buzz: (c) => ({
    front: `<path d="M38 54 C37 38 48 31 60 31 C72 31 83 38 82 54 C78 45 70 41 60 41 C50 41 42 45 38 54Z" fill="${c}" opacity="0.85"/>`,
  }),
};

// --- Headwear (drawn last) ----------------------------------------------------
const hats = {
  beanie: (c) =>
    `<path d="M35 50 C35 31 47 22 60 22 C73 22 85 31 85 50Z" fill="${c}"/><rect x="33" y="45" width="54" height="10" rx="5" fill="${c}" opacity="0.8"/><rect x="33" y="45" width="54" height="10" rx="5" fill="#fff" opacity="0.18"/><circle cx="60" cy="20" r="5" fill="${c}"/>`,
  cap: (c) =>
    `<path d="M36 50 C36 32 47 25 60 25 C73 25 84 32 84 50Z" fill="${c}"/><path d="M60 47 L95 50 C95 54 88 55 80 54 L60 52Z" fill="${c}"/><path d="M36 50 L84 50 L84 52 L36 52Z" fill="#000" opacity="0.15"/>`,
  headphones: (c) =>
    `<path d="M33 62 C31 36 45 24 60 24 C75 24 89 36 87 62" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/><rect x="28" y="56" width="10" height="17" rx="5" fill="${c}"/><rect x="82" y="56" width="10" height="17" rx="5" fill="${c}"/>`,
};

// --- Face parts --------------------------------------------------------------------
const eyes = {
  dot: `<circle cx="51" cy="60" r="2.8" fill="${INK}"/><circle cx="69" cy="60" r="2.8" fill="${INK}"/><circle cx="52" cy="59" r="0.9" fill="#fff"/><circle cx="70" cy="59" r="0.9" fill="#fff"/>`,
  happy: `<path d="M47 61 Q51 56 55 61" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><path d="M65 61 Q69 56 73 61" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`,
  wink: `<circle cx="51" cy="60" r="2.8" fill="${INK}"/><path d="M65 61 Q69 56 73 61" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`,
  lash: `<circle cx="51" cy="60" r="2.8" fill="${INK}"/><circle cx="69" cy="60" r="2.8" fill="${INK}"/><path d="M47 57 L49 58.5 M73 57 L71 58.5" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`,
};
const mouths = {
  smile: `<path d="M52 70 Q60 77 68 70" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`,
  grin: `<path d="M51 69 Q60 81 69 69Z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  open: `<ellipse cx="60" cy="72" rx="4.5" ry="3.5" fill="${INK}"/><ellipse cx="60" cy="73.6" rx="2.6" ry="1.5" fill="#F87171"/>`,
  smirk: `<path d="M53 71 Q61 75 68 68" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`,
};

const extras = {
  glasses: `<g fill="none" stroke="${INK}" stroke-width="2"><circle cx="51" cy="60" r="7"/><circle cx="69" cy="60" r="7"/><path d="M58 60 L62 60"/></g>`,
  shades: `<path d="M42 55 H58 V61 C58 65 55 67 51 67 C46 67 42 65 42 61Z M62 55 H78 V61 C78 65 75 67 70 67 C65 67 62 65 62 61Z" fill="${INK}"/><path d="M58 57 L62 57" stroke="${INK}" stroke-width="2"/><path d="M45 57 L49 57" stroke="#fff" stroke-width="1.5" opacity="0.6" stroke-linecap="round"/>`,
  earrings: `<circle cx="37.5" cy="71" r="2.6" fill="#FBBF24"/><circle cx="82.5" cy="71" r="2.6" fill="#FBBF24"/>`,
  freckles: `<g fill="#9A5B3C" opacity="0.55"><circle cx="46" cy="66" r="0.9"/><circle cx="49" cy="68" r="0.9"/><circle cx="44" cy="69" r="0.9"/><circle cx="74" cy="66" r="0.9"/><circle cx="71" cy="68" r="0.9"/><circle cx="76" cy="69" r="0.9"/></g>`,
  beard: (c) => `<path d="M38 64 C40 82 50 88 60 88 C70 88 80 82 82 64 C78 74 72 78 60 78 C48 78 42 74 38 64Z" fill="${c}"/>`,
  sparkle: `<path d="M95 24 L97 30 L103 32 L97 34 L95 40 L93 34 L87 32 L93 30Z" fill="#fff" opacity="0.9"/>`,
};

// prettier-ignore
const AVATARS = [
  { name: 'Nova',   skin: 1, bg: 0, hair: 'long',   hc: '#3B2219', eyes: 'dot',   mouth: 'smile', shirt: '#7C3AED', extra: ['earrings'] },
  { name: 'Kai',    skin: 3, bg: 1, hair: 'short',  hc: '#1F1A24', eyes: 'happy', mouth: 'grin',  shirt: '#0EA5E9', extra: [] },
  { name: 'Zuri',   skin: 4, bg: 2, hair: 'afro',   hc: '#1F1A24', eyes: 'lash',  mouth: 'smile', shirt: '#F97316', extra: ['earrings'] },
  { name: 'Leo',    skin: 0, bg: 3, hair: 'side',   hc: '#D8A25E', eyes: 'dot',   mouth: 'smirk', shirt: '#10B981', extra: ['freckles'] },
  { name: 'Maya',   skin: 2, bg: 4, hair: 'bun',    hc: '#4A2C1D', eyes: 'happy', mouth: 'smile', shirt: '#EC4899', extra: ['glasses'] },
  { name: 'Ravi',   skin: 3, bg: 5, hair: 'short',  hc: '#2B1B17', eyes: 'dot',   mouth: 'smile', shirt: '#6366F1', extra: ['beard'] },
  { name: 'Sky',    skin: 1, bg: 6, hair: 'bob',    hc: '#8B5CF6', eyes: 'wink',  mouth: 'grin',  shirt: '#14B8A6', extra: ['sparkle'] },
  { name: 'Theo',   skin: 0, bg: 7, hair: 'curly',  hc: '#B45309', eyes: 'dot',   mouth: 'open',  shirt: '#F43F5E', extra: ['freckles'] },
  { name: 'Amara',  skin: 5, bg: 0, hair: 'puffs',  hc: '#1F1A24', eyes: 'happy', mouth: 'grin',  shirt: '#FBBF24', extra: [] },
  { name: 'Jun',    skin: 1, bg: 1, hair: 'spiky',  hc: '#111827', eyes: 'dot',   mouth: 'smirk', shirt: '#8B5CF6', extra: ['headphones'] },
  { name: 'Isla',   skin: 0, bg: 4, hair: 'long',   hc: '#E8C77D', eyes: 'lash',  mouth: 'smile', shirt: '#22D3EE', extra: [] },
  { name: 'Omar',   skin: 4, bg: 5, hair: 'buzz',   hc: '#1F1A24', eyes: 'dot',   mouth: 'grin',  shirt: '#7C3AED', extra: ['shades'] },
  { name: 'Priya',  skin: 3, bg: 2, hair: 'long',   hc: '#1F1A24', eyes: 'happy', mouth: 'smile', shirt: '#DB2777', extra: ['earrings'] },
  { name: 'Finn',   skin: 1, bg: 3, hair: 'short',  hc: '#C2410C', eyes: 'wink',  mouth: 'grin',  shirt: '#2563EB', extra: ['beanie'] },
  { name: 'Lola',   skin: 2, bg: 6, hair: 'bob',    hc: '#BE185D', eyes: 'dot',   mouth: 'open',  shirt: '#F59E0B', extra: ['glasses'] },
  { name: 'Dante',  skin: 5, bg: 7, hair: 'curly',  hc: '#1F1A24', eyes: 'dot',   mouth: 'smile', shirt: '#0D9488', extra: ['beard'] },
  { name: 'Mei',    skin: 0, bg: 0, hair: 'bun',    hc: '#111827', eyes: 'lash',  mouth: 'smirk', shirt: '#A855F7', extra: ['sparkle'] },
  { name: 'Ezra',   skin: 2, bg: 1, hair: 'side',   hc: '#3B2219', eyes: 'happy', mouth: 'grin',  shirt: '#F43F5E', extra: ['cap'] },
  { name: 'Ayo',    skin: 4, bg: 3, hair: 'afro',   hc: '#4A2C1D', eyes: 'dot',   mouth: 'grin',  shirt: '#6366F1', extra: ['headphones'] },
  { name: 'Rosa',   skin: 3, bg: 4, hair: 'puffs',  hc: '#7C2D12', eyes: 'wink',  mouth: 'smile', shirt: '#10B981', extra: ['freckles', 'earrings'] },
  // Five boys added on 2026-12-09, in the same style.
  { name: 'Arjun',  skin: 3, bg: 6, hair: 'side',   hc: '#1F1A24', eyes: 'happy', mouth: 'grin',  shirt: '#7C3AED', extra: [] },
  { name: 'Rohan',  skin: 2, bg: 2, hair: 'short',  hc: '#2B1B17', eyes: 'dot',   mouth: 'smile', shirt: '#0EA5E9', extra: ['glasses'] },
  { name: 'Kabir',  skin: 4, bg: 7, hair: 'buzz',   hc: '#1F1A24', eyes: 'dot',   mouth: 'smirk', shirt: '#334155', extra: ['beard'] },
  { name: 'Vihaan', skin: 1, bg: 5, hair: 'spiky',  hc: '#6B3F1F', eyes: 'wink',  mouth: 'grin',  shirt: '#F97316', extra: ['shades'] },
  { name: 'Aarav',  skin: 2, bg: 1, hair: 'curly',  hc: '#1F1A24', eyes: 'dot',   mouth: 'open',  shirt: '#10B981', extra: ['cap'] },
];

function svgFor(a, index) {
  const id = `a${index}`;
  const skin = SKIN[a.skin];
  const [bg1, bg2] = BG[a.bg];
  const h = hair[a.hair](a.hc);
  const hatKey = a.extra.find((e) => e in hats);
  const hatColor = a.shirt;
  const under = a.extra.includes('beard') ? extras.beard(a.hc) : '';
  const faceExtras = a.extra
    .filter((e) => !(e in hats) && e !== 'beard')
    .map((e) => (typeof extras[e] === 'function' ? extras[e](a.hc) : extras[e]))
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="${a.name} avatar">
<defs>
<linearGradient id="${id}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient>
<clipPath id="${id}c"><circle cx="60" cy="60" r="60"/></clipPath>
</defs>
<g clip-path="url(#${id}c)">
<rect width="120" height="120" fill="url(#${id}bg)"/>
<circle cx="18" cy="22" r="14" fill="#fff" opacity="0.25"/>
${h.back ?? ''}
<path d="M18 122 C20 99 38 90 60 90 C82 90 100 99 102 122Z" fill="${a.shirt}"/>
<path d="M50 90 Q60 99 70 90" fill="#fff" opacity="0.25"/>
<rect x="52" y="76" width="16" height="16" rx="6" fill="${skin}"/>
<rect x="52" y="80" width="16" height="6" fill="#000" opacity="0.08"/>
<ellipse cx="37.5" cy="62" rx="4.5" ry="6" fill="${skin}"/>
<ellipse cx="82.5" cy="62" rx="4.5" ry="6" fill="${skin}"/>
<ellipse cx="60" cy="58" rx="22.5" ry="25" fill="${skin}"/>
${h.front}
<circle cx="45" cy="67" r="4.2" fill="#FB7185" opacity="0.35"/>
<circle cx="75" cy="67" r="4.2" fill="#FB7185" opacity="0.35"/>
${under}
${eyes[a.eyes]}
${mouths[a.mouth]}
${faceExtras}
${hatKey ? hats[hatKey](hatColor) : ''}
</g>
</svg>
`;
}

mkdirSync(outDir, { recursive: true });
AVATARS.forEach((avatar, i) => {
  const fileId = `avatar-${String(i + 1).padStart(2, '0')}`;
  writeFileSync(join(outDir, `${fileId}.svg`), svgFor(avatar, i + 1));
});
writeFileSync(
  join(outDir, 'catalog.json'),
  JSON.stringify(
    AVATARS.map((a, i) => ({ id: `avatar-${String(i + 1).padStart(2, '0')}`, name: a.name })),
    null,
    2,
  ) + '\n',
);
console.log(`Generated ${AVATARS.length} avatars in ${outDir}`);
