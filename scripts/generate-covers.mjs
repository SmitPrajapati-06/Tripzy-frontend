/**
 * Generates the 15 predefined trip cover illustrations as optimised local SVGs
 * in src/assets/covers/ (+ catalog.json). Run: node scripts/generate-covers.mjs
 * IDs must stay in sync with backend/app/core/trip_covers.py (a backend test
 * compares the two catalogues).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'covers');
const W = 1200;
const H = 675;

// Deterministic PRNG so regenerated files are identical.
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const r1 = (n) => Math.round(n * 10) / 10;

const grad = (id, stops, vertical = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops
    .map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`)
    .join('')}</linearGradient>`;

const cloud = (x, y, s = 1, o = 0.9) =>
  `<g fill="#fff" opacity="${o}" transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="60" ry="26"/><ellipse cx="-38" cy="8" rx="36" ry="20"/><ellipse cx="40" cy="8" rx="40" ry="20"/><ellipse cx="6" cy="-16" rx="34" ry="24"/></g>`;

const stars = (seed, count, maxY) => {
  const rand = rng(seed);
  let out = '';
  for (let i = 0; i < count; i += 1) {
    out += `<circle cx="${r1(rand() * W)}" cy="${r1(rand() * maxY)}" r="${r1(0.8 + rand() * 2)}" fill="#fff" opacity="${r1(0.4 + rand() * 0.6)}"/>`;
  }
  return out;
};

const pine = (x, y, s, c) =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><path d="M0-90 L28-40 H14 L36 0 H-36 L-14-40 H-28Z"/><rect x="-5" y="0" width="10" height="14"/></g>`;

const COVERS = [
  {
    id: 'cover-beach',
    name: 'Sunny Beach',
    category: 'Beach',
    svg: () => `<defs>${grad('sky', [[0, '#38bdf8'], [0.55, '#a5f3fc'], [1, '#fef3c7']])}${grad('sea', [[0, '#06b6d4'], [1, '#0369a1']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="930" cy="170" r="88" fill="#fde047"/><circle cx="930" cy="170" r="130" fill="#fde047" opacity="0.25"/>
${cloud(260, 120, 1.1)}${cloud(560, 80, 0.8, 0.8)}
<rect y="360" width="${W}" height="150" fill="url(#sea)"/>
<path d="M0 395 Q75 380 150 395 T300 395 T450 395 T600 395 T750 395 T900 395 T1050 395 T1200 395" fill="none" stroke="#fff" stroke-width="5" opacity="0.5"/>
<path d="M0 440 Q75 425 150 440 T300 440 T450 440 T600 440 T750 440 T900 440 T1050 440 T1200 440" fill="none" stroke="#fff" stroke-width="4" opacity="0.35"/>
<path d="M0 480 Q300 450 600 478 T1200 470 V${H} H0Z" fill="#fcd34d"/><path d="M0 520 Q400 490 800 520 T1200 515 V${H} H0Z" fill="#fbbf24"/>
<path d="M210 560 C230 470 250 380 300 300" fill="none" stroke="#92400e" stroke-width="18" stroke-linecap="round"/>
<g fill="#16a34a"><path d="M300 300 C250 260 190 270 150 300 C200 290 250 300 300 300Z"/><path d="M300 300 C330 240 390 230 440 250 C390 255 340 280 300 300Z"/><path d="M300 300 C270 250 280 200 320 170 C310 220 305 260 300 300Z"/><path d="M300 300 C360 290 410 320 430 370 C390 330 340 310 300 300Z"/><path d="M300 300 C250 310 210 350 200 400 C230 350 260 320 300 300Z"/></g>
<line x1="860" y1="600" x2="900" y2="440" stroke="#7c2d12" stroke-width="7"/>
<path d="M790 450 Q900 360 1010 450Z" fill="#ec4899"/><path d="M845 450 Q900 360 955 450Z" fill="#fff" opacity="0.85"/>
<rect x="880" y="590" width="140" height="22" rx="11" fill="#8b5cf6"/>`,
  },
  {
    id: 'cover-mountains',
    name: 'Misty Peaks',
    category: 'Mountains',
    svg: () => `<defs>${grad('sky', [[0, '#c4b5fd'], [0.6, '#fbcfe8'], [1, '#fde68a']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="820" cy="250" r="80" fill="#fff7ed" opacity="0.9"/>
${cloud(250, 140, 0.9, 0.7)}${cloud(1020, 110, 0.7, 0.6)}
<path d="M0 470 L210 230 L330 340 L520 150 L700 360 L860 220 L1200 480 V${H} H0Z" fill="#8b5cf6" opacity="0.55"/>
<path d="M520 150 L470 210 L500 205 L520 230 L545 200 L575 215Z" fill="#fff"/><path d="M210 230 L180 265 L205 262 L222 280 L245 255Z" fill="#fff"/><path d="M860 220 L830 255 L860 250 L880 268 L900 250Z" fill="#fff"/>
<path d="M0 520 L160 360 L300 460 L460 300 L640 470 L820 330 L1000 450 L1200 380 V${H} H0Z" fill="#6d28d9"/>
<path d="M460 300 L430 335 L458 330 L475 348 L492 325Z" fill="#ede9fe"/><path d="M820 330 L795 360 L820 355 L838 372 L852 352Z" fill="#ede9fe"/>
<ellipse cx="300" cy="520" rx="420" ry="40" fill="#fff" opacity="0.35"/><ellipse cx="950" cy="540" rx="380" ry="36" fill="#fff" opacity="0.3"/>
<path d="M0 590 Q300 540 600 580 T1200 560 V${H} H0Z" fill="#4c1d95"/>
${pine(110, 600, 1, '#2e1065')}${pine(170, 615, 0.75, '#2e1065')}${pine(1040, 590, 1.1, '#2e1065')}${pine(1110, 610, 0.8, '#2e1065')}${pine(980, 615, 0.7, '#2e1065')}`,
  },
  {
    id: 'cover-road-trip',
    name: 'Open Road',
    category: 'Road Trip',
    svg: () => `<defs>${grad('sky', [[0, '#7c3aed'], [0.5, '#ec4899'], [1, '#fb923c']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="600" cy="400" r="150" fill="#fde047"/>
<g fill="#7c3aed" opacity="0.35"><rect x="450" y="330" width="300" height="10"/><rect x="450" y="360" width="300" height="12"/><rect x="450" y="392" width="300" height="14"/></g>
<path d="M0 420 L180 330 L320 400 L470 340 L620 420 L790 320 L960 390 L1200 300 V${H} H0Z" fill="#9d174d" opacity="0.6"/>
<rect y="420" width="${W}" height="255" fill="#f59e0b"/>
<path d="M0 420 H${W} V470 Q600 440 0 470Z" fill="#d97706"/>
<path d="M560 420 H640 L1000 ${H} H200Z" fill="#374151"/>
<g fill="#fde68a"><path d="M597 430 H603 L606 460 H594Z"/><path d="M593 490 H607 L612 540 H588Z"/><path d="M586 580 H614 L622 ${H} H578Z"/></g>
<g fill="#15803d"><rect x="150" y="470" width="22" height="110" rx="11"/><rect x="118" y="500" width="18" height="50" rx="9"/><rect x="118" y="532" width="40" height="18" rx="9"/><rect x="188" y="485" width="18" height="45" rx="9"/><rect x="164" y="512" width="40" height="18" rx="9"/>
<rect x="1030" y="455" width="18" height="90" rx="9"/><rect x="1004" y="480" width="16" height="40" rx="8"/><rect x="1004" y="505" width="34" height="15" rx="7"/></g>
<g transform="translate(700 560)"><rect x="0" y="0" width="180" height="56" rx="18" fill="#8b5cf6"/><path d="M30 0 L60 -40 H130 L160 0Z" fill="#a78bfa"/><path d="M68 -32 H100 V-4 H50Z" fill="#e0f2fe"/><path d="M108 -32 H126 L148 -4 H108Z" fill="#e0f2fe"/><circle cx="42" cy="58" r="20" fill="#1f2937"/><circle cx="142" cy="58" r="20" fill="#1f2937"/><circle cx="42" cy="58" r="8" fill="#d1d5db"/><circle cx="142" cy="58" r="8" fill="#d1d5db"/><rect x="40" y="-58" width="100" height="16" rx="5" fill="#f472b6"/></g>`,
  },
  {
    id: 'cover-camping',
    name: 'Starry Campsite',
    category: 'Camping',
    svg: () => `<defs>${grad('sky', [[0, '#0f172a'], [0.6, '#312e81'], [1, '#6d28d9']])}<radialGradient id="glow"><stop offset="0" stop-color="#fbbf24" stop-opacity="0.8"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${stars(7, 140, 420)}
<circle cx="980" cy="140" r="60" fill="#fef9c3"/><circle cx="1005" cy="125" r="56" fill="#1e1b4b"/>
<path d="M0 470 Q200 380 420 450 T820 420 T1200 440 V${H} H0Z" fill="#1e1b4b"/>
<path d="M0 540 Q300 480 600 530 T1200 510 V${H} H0Z" fill="#14532d"/>
${pine(90, 560, 1.4, '#052e16')}${pine(180, 575, 1.1, '#052e16')}${pine(1080, 560, 1.5, '#052e16')}${pine(1150, 590, 1, '#052e16')}
<circle cx="760" cy="590" r="170" fill="url(#glow)"/>
<path d="M330 600 L480 380 L630 600Z" fill="#f59e0b"/><path d="M480 380 L555 600 H630Z" fill="#d97706"/><path d="M480 470 L450 600 H510Z" fill="#78350f"/>
<g transform="translate(760 600)"><path d="M-40 10 L40 -6 M-40 -6 L40 10" stroke="#78350f" stroke-width="12" stroke-linecap="round"/><path d="M0 -10 C-30 -40 -10 -70 0 -100 C10 -70 30 -40 0 -10Z" fill="#f97316"/><path d="M0 -12 C-14 -30 -4 -50 0 -64 C6 -48 14 -30 0 -12Z" fill="#fde047"/></g>`,
  },
  {
    id: 'cover-family',
    name: 'Family Getaway',
    category: 'Family Vacation',
    svg: () => `<defs>${grad('sky', [[0, '#7dd3fc'], [1, '#e0f2fe']])}${grad('lake', [[0, '#38bdf8'], [1, '#0284c7']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="180" cy="140" r="70" fill="#fde047"/>
${cloud(520, 110, 1)}${cloud(900, 160, 0.8, 0.85)}
<path d="M0 360 Q300 280 600 340 T1200 320 V420 H0Z" fill="#86efac"/>
<rect y="410" width="${W}" height="140" fill="url(#lake)"/>
<g stroke="#fff" stroke-width="4" opacity="0.4"><path d="M120 450 h90 M400 480 h120 M760 460 h80 M980 500 h110"/></g>
<g transform="translate(330 470)"><path d="M-70 0 H70 L50 26 H-50Z" fill="#f43f5e"/><path d="M0 -6 V-110" stroke="#78350f" stroke-width="5"/><path d="M4 -106 L60 -14 H4Z" fill="#fff"/><path d="M-4 -96 L-46 -14 H-4Z" fill="#fde68a"/></g>
<path d="M0 540 Q400 500 800 540 T1200 530 V${H} H0Z" fill="#4ade80"/>
<g transform="translate(820 420)"><rect x="0" y="40" width="200" height="120" fill="#fef3c7"/><path d="M-20 50 L100 -30 L220 50Z" fill="#ec4899"/><rect x="80" y="90" width="44" height="70" rx="6" fill="#8b5cf6"/><rect x="22" y="70" width="40" height="36" rx="5" fill="#7dd3fc"/><rect x="142" y="70" width="40" height="36" rx="5" fill="#7dd3fc"/><path d="M100 2 C92 -10 76 -4 86 10 L100 22 L114 10 C124 -4 108 -10 100 2Z" fill="#fff"/></g>
${pine(1100, 590, 1.2, '#15803d')}${pine(740, 590, 1, '#15803d')}
<g transform="translate(150 470)"><circle cx="0" cy="0" r="80" fill="#22c55e"/><circle cx="-50" cy="30" r="55" fill="#16a34a"/><circle cx="55" cy="30" r="55" fill="#16a34a"/><rect x="-10" y="50" width="20" height="70" fill="#78350f"/></g>`,
  },
  {
    id: 'cover-picnic',
    name: 'Park Picnic',
    category: 'Picnic',
    svg: () => {
      let checks = '';
      for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 8; col += 1) {
          if ((row + col) % 2 === 0) checks += `<rect x="${col * 50}" y="${row * 30}" width="50" height="30"/>`;
        }
      }
      return `<defs>${grad('sky', [[0, '#bae6fd'], [1, '#fef9c3']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="1020" cy="130" r="70" fill="#fde047"/>${cloud(300, 120, 1)}${cloud(700, 90, 0.7, 0.8)}
<path d="M0 360 Q300 300 600 350 T1200 330 V${H} H0Z" fill="#86efac"/>
<path d="M0 430 Q400 380 800 430 T1200 420 V${H} H0Z" fill="#4ade80"/>
<g transform="translate(230 420)"><rect x="-16" y="-40" width="32" height="200" fill="#92400e"/><circle cx="0" cy="-110" r="110" fill="#16a34a"/><circle cx="-80" cy="-60" r="70" fill="#22c55e"/><circle cx="85" cy="-60" r="75" fill="#22c55e"/><circle cx="-30" cy="-150" r="40" fill="#f472b6" opacity="0.6"/><circle cx="50" cy="-120" r="10" fill="#f43f5e"/><circle cx="-60" cy="-80" r="10" fill="#f43f5e"/></g>
<g transform="translate(560 480) skewX(-20)"><rect width="400" height="120" fill="#fff"/><g fill="#ef4444">${checks}</g></g>
<g transform="translate(760 450)"><path d="M-60 0 H60 L48 70 H-48Z" fill="#b45309"/><path d="M-60 0 H60" stroke="#78350f" stroke-width="8"/><path d="M-40 0 C-40 -60 40 -60 40 0" fill="none" stroke="#78350f" stroke-width="8"/><g stroke="#92400e" stroke-width="3"><path d="M-54 22 H54 M-52 44 H52"/></g></g>
<circle cx="640" cy="520" r="18" fill="#f43f5e"/><path d="M640 502 q4 -10 12 -12" stroke="#15803d" stroke-width="4" fill="none"/>
<rect x="880" y="505" width="26" height="42" rx="6" fill="#a78bfa"/><rect x="886" y="495" width="14" height="14" rx="3" fill="#7c3aed"/>`;
    },
  },
  {
    id: 'cover-adventure',
    name: 'Sky Adventure',
    category: 'Adventure',
    svg: () => {
      const balloon = (x, y, s, c1, c2) =>
        `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -80 C55 -80 70 -20 40 30 L14 62 H-14 L-40 30 C-70 -20 -55 -80 0 -80Z" fill="${c1}"/><path d="M0 -80 C22 -80 28 -20 16 30 L8 62 H-8 L-16 30 C-28 -20 -22 -80 0 -80Z" fill="${c2}"/><path d="M-12 62 L-12 80 M12 62 L12 80" stroke="#78350f" stroke-width="3"/><rect x="-16" y="78" width="32" height="24" rx="4" fill="#92400e"/></g>`;
      return `<defs>${grad('sky', [[0, '#22d3ee'], [0.6, '#a78bfa'], [1, '#f9a8d4']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${cloud(180, 160, 1.2)}${cloud(1000, 260, 1)}${cloud(640, 420, 0.8, 0.7)}
${balloon(380, 230, 1.5, '#f43f5e', '#fde047')}${balloon(760, 170, 1.1, '#8b5cf6', '#f472b6')}${balloon(1010, 120, 0.7, '#f97316', '#fff')}${balloon(580, 360, 0.6, '#10b981', '#a7f3d0')}
<path d="M0 560 L180 430 L330 520 L500 400 L700 540 L880 440 L1050 520 L1200 450 V${H} H0Z" fill="#6d28d9"/>
<path d="M0 610 Q300 560 600 600 T1200 590 V${H} H0Z" fill="#4c1d95"/>`;
    },
  },
  {
    id: 'cover-city',
    name: 'City Lights',
    category: 'City Tour',
    svg: () => {
      const rand = rng(42);
      let city = '';
      let back = '';
      for (let x = -20; x < W; x += 70 + Math.floor(rand() * 30)) {
        const h = 160 + rand() * 220;
        back += `<rect x="${x}" y="${r1(560 - h - 60)}" width="80" height="${r1(h + 60)}" fill="#4338ca" opacity="0.6"/>`;
      }
      for (let x = 0; x < W; x += 90 + Math.floor(rand() * 40)) {
        const w = 70 + Math.floor(rand() * 40);
        const h = 120 + rand() * 260;
        const top = r1(600 - h);
        city += `<rect x="${x}" y="${top}" width="${w}" height="${r1(h + 80)}" fill="#1e1b4b"/>`;
        for (let wy = top + 18; wy < 590; wy += 28) {
          for (let wx = x + 12; wx < x + w - 14; wx += 22) {
            if (rand() > 0.45) city += `<rect x="${wx}" y="${r1(wy)}" width="10" height="14" rx="2" fill="${rand() > 0.3 ? '#fde047' : '#f9a8d4'}" opacity="0.9"/>`;
          }
        }
      }
      return `<defs>${grad('sky', [[0, '#1e1b4b'], [0.55, '#7c3aed'], [1, '#f472b6']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars(11, 60, 260)}
<circle cx="200" cy="130" r="54" fill="#fef9c3"/>
${back}${city}
<rect y="600" width="${W}" height="75" fill="#0f0a2e"/>
<g stroke="#fde047" stroke-width="4" stroke-dasharray="30 26" opacity="0.7"><path d="M0 640 H${W}"/></g>`;
    },
  },
  {
    id: 'cover-party',
    name: 'Party Night',
    category: 'Party',
    svg: () => {
      const rand = rng(99);
      const colors = ['#f472b6', '#fde047', '#34d399', '#60a5fa', '#c084fc', '#fb923c'];
      let confetti = '';
      for (let i = 0; i < 90; i += 1) {
        const c = colors[Math.floor(rand() * colors.length)];
        const x = r1(rand() * W);
        const y = r1(rand() * H);
        confetti +=
          rand() > 0.5
            ? `<rect x="${x}" y="${y}" width="14" height="6" rx="2" fill="${c}" transform="rotate(${Math.floor(rand() * 180)} ${x} ${y})"/>`
            : `<circle cx="${x}" cy="${y}" r="${r1(3 + rand() * 4)}" fill="${c}"/>`;
      }
      const balloon = (x, y, c) =>
        `<g transform="translate(${x} ${y})"><ellipse rx="46" ry="58" fill="${c}"/><ellipse cx="-16" cy="-20" rx="10" ry="16" fill="#fff" opacity="0.35"/><path d="M-6 58 L6 58 L0 66Z" fill="${c}"/><path d="M0 66 C-20 110 20 140 0 200" stroke="#fff" stroke-width="2" fill="none" opacity="0.6"/></g>`;
      let disco = '';
      for (let row = -3; row <= 3; row += 1) {
        for (let col = -3; col <= 3; col += 1) {
          if (row * row + col * col <= 10) disco += `<rect x="${col * 16 - 7}" y="${row * 16 - 7}" width="14" height="14" fill="${(row + col) % 2 ? '#e5e7eb' : '#94a3b8'}"/>`;
        }
      }
      return `<defs>${grad('sky', [[0, '#2e1065'], [1, '#86198f']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<g opacity="0.25"><path d="M600 120 L200 ${H} H360Z" fill="#f472b6"/><path d="M600 120 L840 ${H} H1000Z" fill="#60a5fa"/><path d="M600 120 L560 ${H} H680Z" fill="#fde047"/></g>
<path d="M600 0 V70" stroke="#e5e7eb" stroke-width="3"/><g transform="translate(600 120)"><circle r="56" fill="#cbd5e1"/>${disco}<circle r="56" fill="none" stroke="#f8fafc" stroke-width="3"/></g>
${confetti}
${balloon(170, 220, '#f472b6')}${balloon(270, 300, '#fde047')}${balloon(980, 230, '#34d399')}${balloon(1080, 320, '#60a5fa')}
<path d="M0 600 Q300 560 600 600 T1200 590 V${H} H0Z" fill="#1e0b3a"/>`;
    },
  },
  {
    id: 'cover-travel',
    name: 'Wanderlust',
    category: 'General Travel',
    svg: () => `<defs>${grad('sky', [[0, '#8b5cf6'], [1, '#38bdf8']], false)}<clipPath id="globe"><circle cx="600" cy="420" r="210"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${cloud(160, 140, 1)}${cloud(1050, 120, 0.9, 0.8)}${cloud(980, 520, 0.8, 0.6)}${cloud(220, 540, 0.7, 0.6)}
<circle cx="600" cy="420" r="210" fill="#22d3ee"/>
<g clip-path="url(#globe)"><path d="M420 300 C470 260 560 280 560 340 C560 400 480 390 470 450 C460 520 400 520 380 470Z" fill="#34d399"/><path d="M640 250 C720 230 800 280 790 340 C780 400 700 380 690 430 C680 480 720 560 660 600 C620 560 640 500 610 460 C580 420 600 300 640 250Z" fill="#34d399"/><path d="M720 520 C760 500 800 520 790 560 C770 580 730 570 720 520Z" fill="#34d399"/>
<g fill="none" stroke="#fff" stroke-width="2" opacity="0.35"><ellipse cx="600" cy="420" rx="210" ry="70"/><ellipse cx="600" cy="420" rx="210" ry="150"/><ellipse cx="600" cy="420" rx="70" ry="210"/><ellipse cx="600" cy="420" rx="150" ry="210"/></g></g>
<circle cx="600" cy="420" r="210" fill="none" stroke="#fff" stroke-width="5" opacity="0.6"/>
<path d="M230 330 C330 120 700 60 920 180" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="4 18" stroke-linecap="round"/>
<g transform="translate(940 190) rotate(28)"><path d="M-60 0 C-60 -10 50 -12 64 -2 C70 2 70 6 64 8 C50 14 -60 10 -60 0Z" fill="#fff"/><path d="M-10 -6 L-40 -50 H-22 L20 -6Z" fill="#f472b6"/><path d="M-10 8 L-40 52 H-22 L20 8Z" fill="#f472b6"/><path d="M-56 -2 L-70 -26 H-60 L-44 -4Z" fill="#f472b6"/></g>
<g transform="translate(600 200)"><path d="M0 -60 C-34 -60 -50 -34 -50 -12 C-50 20 0 60 0 60 C0 60 50 20 50 -12 C50 -34 34 -60 0 -60Z" fill="#f43f5e"/><circle cy="-14" r="18" fill="#fff"/></g>`,
  },
  {
    id: 'cover-heritage',
    name: 'Royal Heritage',
    category: 'Heritage',
    svg: () => {
      const minaret = (x) =>
        `<g transform="translate(${x} 0)"><rect x="-11" y="250" width="22" height="270" fill="#fff7ed"/><rect x="-15" y="300" width="30" height="8" fill="#fed7aa"/><rect x="-15" y="380" width="30" height="8" fill="#fed7aa"/><rect x="-15" y="460" width="30" height="8" fill="#fed7aa"/><path d="M-16 252 C-16 228 0 214 0 206 C0 214 16 228 16 252Z" fill="#fff7ed"/><rect x="-1.5" y="192" width="3" height="16" fill="#f59e0b"/></g>`;
      const smallDome = (x) =>
        `<g transform="translate(${x} 0)"><rect x="-34" y="318" width="68" height="26" fill="#ffedd5"/><path d="M-36 320 C-36 280 -10 268 0 250 C10 268 36 280 36 320Z" fill="#fff7ed"/><rect x="-1.5" y="236" width="3" height="16" fill="#f59e0b"/></g>`;
      return `<defs>${grad('sky', [[0, '#7c3aed'], [0.45, '#f472b6'], [0.8, '#fdba74'], [1, '#fde68a']])}${grad('pool', [[0, '#a78bfa'], [1, '#6d28d9']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="600" cy="330" r="190" fill="#fde68a" opacity="0.35"/>
${cloud(170, 130, 0.9, 0.5)}${cloud(1030, 100, 1, 0.45)}
<g fill="#fb923c" opacity="0.5"><path d="M0 520 C120 470 230 500 330 480 L330 520Z"/><path d="M870 480 C980 460 1080 490 1200 470 V520 H870Z"/></g>
${minaret(330)}${minaret(870)}
<rect x="400" y="340" width="400" height="180" fill="#fff7ed"/>
<rect x="400" y="340" width="400" height="14" fill="#fed7aa"/>
<path d="M545 520 V420 C545 384 570 366 600 366 C630 366 655 384 655 420 V520Z" fill="#c2410c" opacity="0.85"/>
<path d="M560 520 V424 C560 398 578 384 600 384 C622 384 640 398 640 424 V520Z" fill="#7c2d12"/>
<g fill="#fdba74"><path d="M430 470 V420 C430 404 440 396 452 396 C464 396 474 404 474 420 V470Z"/><path d="M726 470 V420 C726 404 736 396 748 396 C760 396 770 404 770 420 V470Z"/><path d="M486 470 V430 C486 418 494 410 504 410 C514 410 522 418 522 430 V470Z"/><path d="M678 470 V430 C678 418 686 410 696 410 C706 410 714 418 714 430 V470Z"/></g>
<rect x="520" y="300" width="160" height="44" fill="#ffedd5"/>
<path d="M500 304 C490 220 560 190 600 150 C640 190 710 220 700 304Z" fill="#fff7ed"/>
<path d="M600 150 C640 190 710 220 700 304 L660 304 C668 230 630 196 600 150Z" fill="#fed7aa" opacity="0.6"/>
<rect x="597" y="110" width="6" height="42" fill="#f59e0b"/><circle cx="600" cy="108" r="6" fill="#f59e0b"/>
${smallDome(462)}${smallDome(738)}
<rect y="520" width="${W}" height="155" fill="#fdba74"/>
<path d="M500 535 H700 L760 675 H440Z" fill="url(#pool)"/>
<g stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.45"><path d="M560 565 H640"/><path d="M540 605 H660"/><path d="M520 645 H680"/></g>
<g fill="#166534">${[150, 230, 970, 1050].map((x) => `<path d="M${x} 560 C${x - 22} 500 ${x - 10} 420 ${x} 390 C${x + 10} 420 ${x + 22} 500 ${x} 560Z"/>`).join('')}</g>
<g fill="#15803d">${[400, 800].map((x) => `<path d="M${x} 560 C${x - 16} 520 ${x - 8} 470 ${x} 450 C${x + 8} 470 ${x + 16} 520 ${x} 560Z"/>`).join('')}</g>
<g fill="#fff" opacity="0.8"><path d="M250 180 l8 -6 l8 6 M266 180 l8 -6 l8 6"/></g>
<path d="M240 190 q10 -8 20 0 q10 -8 20 0 M900 220 q8 -6 16 0 q8 -6 16 0" fill="none" stroke="#4c1d95" stroke-width="3" stroke-linecap="round"/>`;
    },
  },
  {
    id: 'cover-friends',
    name: 'Squad Goals',
    category: 'Friends Trip',
    svg: () => {
      const friend = (x, skin, shirt, hair, pose) => {
        const arms =
          pose === 'up'
            ? `<path d="M-22 -96 L-46 -150 M22 -96 L46 -150" stroke="${shirt}" stroke-width="16" stroke-linecap="round"/><circle cx="-48" cy="-154" r="9" fill="${skin}"/><circle cx="48" cy="-154" r="9" fill="${skin}"/>`
            : pose === 'wave'
              ? `<path d="M-22 -96 L-40 -40 M22 -96 L50 -150" stroke="${shirt}" stroke-width="16" stroke-linecap="round"/><circle cx="-41" cy="-36" r="9" fill="${skin}"/><circle cx="52" cy="-154" r="9" fill="${skin}"/>`
              : `<path d="M-22 -96 L-52 -96 M22 -96 L52 -96" stroke="${shirt}" stroke-width="16" stroke-linecap="round"/><circle cx="-56" cy="-96" r="9" fill="${skin}"/><circle cx="56" cy="-96" r="9" fill="${skin}"/>`;
        return `<g transform="translate(${x} 560)"><path d="M-12 -30 L-14 0 M12 -30 L14 0" stroke="#1e1b4b" stroke-width="16" stroke-linecap="round"/>${arms}<rect x="-28" y="-112" width="56" height="86" rx="24" fill="${shirt}"/><circle cy="-140" r="28" fill="${skin}"/><path d="M-28 -142 C-30 -172 30 -176 28 -142 C20 -158 -20 -158 -28 -142Z" fill="${hair}"/><path d="M-10 -136 a3 3 0 1 0 0.1 0 M10 -136 a3 3 0 1 0 0.1 0" fill="#1e1b4b"/><path d="M-10 -124 Q0 -114 10 -124" fill="none" stroke="#1e1b4b" stroke-width="3" stroke-linecap="round"/></g>`;
      };
      const flags = ['#f43f5e', '#fbbf24', '#34d399', '#38bdf8', '#a78bfa'];
      let bunting = '';
      for (let i = 0; i < 16; i += 1) {
        const x = 40 + i * 74;
        const y = 70 + Math.sin((i / 15) * Math.PI) * 50;
        bunting += `<path d="M${x} ${y} L${x + 50} ${y + 4} L${x + 24} ${y + 46}Z" fill="${flags[i % flags.length]}"/>`;
      }
      return `<defs>${grad('sky', [[0, '#a78bfa'], [0.55, '#f9a8d4'], [1, '#fed7aa']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="600" cy="360" r="150" fill="#fde68a" opacity="0.8"/>
${cloud(200, 220, 0.9, 0.7)}${cloud(1000, 240, 0.8, 0.7)}
<path d="M20 72 Q600 160 1180 72" fill="none" stroke="#7c3aed" stroke-width="3"/>${bunting}
<path d="M0 470 C200 420 420 450 600 430 C800 410 1000 440 1200 420 V${H} H0Z" fill="#86efac"/>
<path d="M0 540 C300 500 900 500 1200 540 V${H} H0Z" fill="#4ade80"/>
${friend(420, '#f6c7a3', '#f43f5e', '#3b2219', 'up')}${friend(540, '#a26842', '#fbbf24', '#1f1a24', 'side')}${friend(660, '#e8ae82', '#38bdf8', '#7c2d12', 'wave')}${friend(780, '#cb8c5e', '#8b5cf6', '#111827', 'up')}
<g transform="translate(210 600)"><rect x="-60" y="-50" width="120" height="70" rx="14" fill="#7c3aed"/><rect x="-44" y="-40" width="36" height="26" rx="6" fill="#ddd6fe"/><rect x="8" y="-40" width="36" height="26" rx="6" fill="#ddd6fe"/><circle cx="-34" cy="22" r="14" fill="#1e1b4b"/><circle cx="34" cy="22" r="14" fill="#1e1b4b"/><rect x="-44" y="-74" width="88" height="22" rx="6" fill="#fb923c"/></g>
<g fill="#fff" opacity="0.9"><path d="M930 300 L936 316 L952 322 L936 328 L930 344 L924 328 L908 322 L924 316Z"/><path d="M300 320 L304 330 L314 334 L304 338 L300 348 L296 338 L286 334 L296 330Z"/></g>`;
    },
  },
  {
    id: 'cover-trekking',
    name: 'Summit Trail',
    category: 'Trekking',
    svg: () => `<defs>${grad('sky', [[0, '#0ea5e9'], [0.6, '#7dd3fc'], [1, '#e0f2fe']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${cloud(220, 120, 1, 0.85)}${cloud(980, 150, 0.8, 0.8)}
<path d="M140 520 L520 110 L900 520Z" fill="#6366f1"/>
<path d="M520 110 L600 196 L566 186 L540 214 L512 180 L478 210 L452 184Z" fill="#fff"/>
<path d="M520 110 L900 520 L700 520 L560 260Z" fill="#4f46e5" opacity="0.6"/>
<path d="M620 520 L930 200 L1200 470 V520Z" fill="#818cf8"/>
<path d="M930 200 L990 262 L962 254 L944 274 L920 252 L900 270 L880 232Z" fill="#fff"/>
<rect x="518" y="60" width="4" height="54" fill="#1e1b4b"/><path d="M522 62 L566 74 L522 88Z" fill="#f43f5e"/>
<path d="M0 470 C200 430 420 460 640 440 C860 420 1040 450 1200 430 V${H} H0Z" fill="#22c55e"/>
<path d="M0 560 C300 520 860 530 1200 560 V${H} H0Z" fill="#15803d"/>
<path d="M600 ${H} C560 620 700 600 640 560 C580 520 470 530 520 490 C560 460 700 470 660 440" fill="none" stroke="#fde68a" stroke-width="14" stroke-linecap="round" stroke-dasharray="2 22"/>
${pine(90, 600, 1.2, '#14532d')}${pine(170, 620, 0.9, '#166534')}${pine(1080, 610, 1.3, '#14532d')}${pine(1150, 630, 0.9, '#166534')}${pine(980, 640, 0.8, '#166534')}
<g transform="translate(700 470)"><path d="M-6 0 L-14 56 M6 0 L16 56" stroke="#1e1b4b" stroke-width="12" stroke-linecap="round"/><rect x="-22" y="-62" width="44" height="66" rx="18" fill="#f97316"/><rect x="-44" y="-58" width="30" height="54" rx="10" fill="#7c3aed"/><path d="M18 -40 L40 10" stroke="#f97316" stroke-width="11" stroke-linecap="round"/><path d="M40 -10 L52 60" stroke="#1e1b4b" stroke-width="4"/><circle cy="-82" r="20" fill="#e8ae82"/><path d="M-22 -86 C-22 -112 22 -112 22 -86Z" fill="#fbbf24"/><rect x="-26" y="-90" width="52" height="7" rx="3" fill="#f59e0b"/></g>
<path d="M300 220 q10 -8 20 0 q10 -8 20 0 M820 120 q8 -6 16 0 q8 -6 16 0" fill="none" stroke="#1e3a8a" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    id: 'cover-train',
    name: 'Rail Journey',
    category: 'By Train',
    svg: () => {
      const coach = (x, c) =>
        `<g transform="translate(${x} 330)"><rect width="180" height="78" rx="16" fill="${c}"/><rect y="56" width="180" height="10" fill="#fff" opacity="0.6"/>${[14, 58, 102, 146].map((wx) => `<rect x="${wx}" y="14" width="26" height="26" rx="6" fill="#e0f2fe"/>`).join('')}<circle cx="34" cy="82" r="11" fill="#1e1b4b"/><circle cx="146" cy="82" r="11" fill="#1e1b4b"/></g>`;
      let arches = '';
      for (let x = 0; x < W; x += 120) arches += `<path d="M${x + 14} 560 Q${x + 67} 440 ${x + 120} 560" fill="none" stroke="#c2410c" stroke-width="12"/>`;
      return `<defs>${grad('sky', [[0, '#fbcfe8'], [0.5, '#fde68a'], [1, '#bbf7d0']])}${grad('river', [[0, '#38bdf8'], [1, '#0284c7']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="980" cy="150" r="70" fill="#fb923c" opacity="0.85"/>
${cloud(250, 110, 0.9, 0.85)}${cloud(700, 80, 0.7, 0.75)}
<path d="M0 330 L180 170 L330 300 L500 130 L700 320 L880 190 L1060 300 L1200 210 V420 H0Z" fill="#a78bfa"/>
<path d="M0 380 C200 330 400 360 600 340 C800 320 1000 350 1200 330 V560 H0Z" fill="#4ade80"/>
<path d="M0 470 C300 440 900 450 1200 470 V560 H0Z" fill="#22c55e"/>
<rect y="560" width="${W}" height="115" fill="url(#river)"/>
<rect y="420" width="${W}" height="40" fill="#7c2d12"/>
<rect y="412" width="${W}" height="10" fill="#57534e"/>
${arches}
<g fill="#ea580c">${Array.from({ length: 11 }, (_, i) => `<rect x="${i * 120}" y="455" width="16" height="220"/>`).join('')}</g>
${coach(140, '#8b5cf6')}${coach(330, '#7c3aed')}${coach(520, '#8b5cf6')}
<g transform="translate(710 300)"><path d="M0 30 H140 C190 30 220 70 220 108 H0Z" fill="#6d28d9"/><rect x="20" y="0" width="70" height="40" rx="8" fill="#6d28d9"/><rect x="30" y="8" width="50" height="26" rx="6" fill="#e0f2fe"/><path d="M150 46 H186 C198 56 204 66 206 78 H150Z" fill="#e0f2fe"/><rect x="0" y="86" width="220" height="10" fill="#fbbf24"/><circle cx="40" cy="112" r="12" fill="#1e1b4b"/><circle cx="170" cy="112" r="12" fill="#1e1b4b"/><circle cx="212" cy="98" r="7" fill="#fef08a"/></g>
<g fill="#fff" opacity="0.8">${cloud(760, 250, 0.35, 0.8)}${cloud(700, 220, 0.28, 0.6)}</g>
<path d="M0 600 Q150 590 300 600 T600 600 T900 600 T1200 600" fill="none" stroke="#fff" stroke-width="4" opacity="0.5"/>`;
    },
  },
  {
    id: 'cover-chill',
    name: 'Chill Vibes',
    category: 'Chill',
    svg: () => {
      let lights = '';
      for (let i = 0; i <= 12; i += 1) {
        const t = i / 12;
        const x = 250 + t * 700;
        const y = 150 + Math.sin(t * Math.PI) * 70;
        lights += `<circle cx="${r1(x)}" cy="${r1(y + 10)}" r="8" fill="${['#fde047', '#f9a8d4', '#a5f3fc'][i % 3]}"/><circle cx="${r1(x)}" cy="${r1(y + 10)}" r="16" fill="#fde047" opacity="0.18"/>`;
      }
      const palm = (x, flip) =>
        `<g transform="translate(${x} 0) scale(${flip} 1)"><path d="M0 620 C10 480 0 300 40 150" fill="none" stroke="#78350f" stroke-width="22" stroke-linecap="round"/><g fill="#065f46"><path d="M40 150 C0 120 -70 130 -110 170 C-50 150 0 160 40 150Z"/><path d="M40 150 C70 100 140 100 180 130 C120 125 80 140 40 150Z"/><path d="M40 150 C20 90 40 50 80 30 C60 80 50 120 40 150Z"/><path d="M40 150 C110 150 150 190 160 240 C120 200 80 170 40 150Z"/><path d="M40 150 C-20 170 -50 220 -50 260 C-20 210 10 180 40 150Z"/></g></g>`;
      return `<defs>${grad('sky', [[0, '#312e81'], [0.45, '#a855f7'], [0.75, '#f9a8d4'], [1, '#fed7aa']])}${grad('sea', [[0, '#c084fc'], [1, '#6d28d9']])}</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${stars(7, 40, 200)}
<circle cx="600" cy="400" r="120" fill="#fdba74"/><circle cx="600" cy="400" r="170" fill="#fdba74" opacity="0.25"/>
<rect y="400" width="${W}" height="140" fill="url(#sea)"/>
<g stroke="#fde68a" stroke-width="6" stroke-linecap="round" opacity="0.7"><path d="M540 430 H660"/><path d="M560 460 H640"/><path d="M580 490 H620"/></g>
<path d="M0 520 C300 500 900 500 1200 520 V${H} H0Z" fill="#fde68a"/>
${palm(170, 1)}${palm(1030, -1)}
<path d="M250 150 C450 230 750 230 950 150" fill="none" stroke="#1e1b4b" stroke-width="2"/>${lights}
<path d="M210 330 C420 470 780 470 990 330" fill="none" stroke="#fb7185" stroke-width="6"/>
<path d="M300 380 C470 470 730 470 900 380 C760 420 440 420 300 380Z" fill="#f43f5e"/>
<path d="M330 392 C480 456 720 456 870 392" fill="none" stroke="#fde68a" stroke-width="6" stroke-dasharray="20 14"/>
<g transform="translate(830 590)"><path d="M-22 -50 L-16 10 H16 L22 -50Z" fill="#fff" opacity="0.85"/><path d="M-20 -30 L-16 8 H16 L20 -30Z" fill="#fb923c"/><path d="M6 -50 L22 -88" stroke="#22d3ee" stroke-width="5" stroke-linecap="round"/><circle cx="-14" cy="-50" r="10" fill="#84cc16"/></g>
<g transform="translate(380 600)"><path d="M-40 0 C-40 -20 40 -20 40 0Z" fill="#1e1b4b"/><circle cx="-18" cy="-6" r="14" fill="#1e1b4b"/><circle cx="18" cy="-6" r="14" fill="#1e1b4b"/><path d="M-4 -8 H4" stroke="#1e1b4b" stroke-width="4"/></g>`;
    },
  },
];

mkdirSync(outDir, { recursive: true });
for (const cover of COVERS) {
  const body = cover
    .svg()
    .split('\n')
    .map((line) => line.trim())
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${cover.name}">${body}</svg>\n`;
  writeFileSync(join(outDir, `${cover.id}.svg`), svg);
}
writeFileSync(
  join(outDir, 'catalog.json'),
  JSON.stringify(COVERS.map(({ id, name, category }) => ({ id, name, category })), null, 2) + '\n',
);
console.log(`Generated ${COVERS.length} covers in ${outDir}`);
