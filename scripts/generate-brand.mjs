/**
 * Builds every Tripzy brand asset from two sources in frontend/brand/:
 *   - tripzy-logo-source.png  the full illustrated logo (raster, transparent corners)
 *   - tripzy-mark.svg         the vector pin mark (used where the full logo is too detailed)
 *
 * Run: node scripts/generate-brand.mjs   (uses Playwright's Edge/Chromium to resample)
 *
 * Output (frontend/public/):
 *   favicon.ico (16/32/48), favicon.svg, favicon-16x16.png, favicon-32x32.png,
 *   apple-touch-icon.png (180), icon-192.png, icon-512.png, icon-maskable-512.png,
 *   og-image.jpg (1200x630), site.webmanifest,
 *   brand/tripzy-logo.{png,jpg,webp,svg}, brand/tripzy-logo-512.png, brand/tripzy-mark.svg,
 *   brand/tripzy-mark-512.png
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'brand');
const pub = join(root, 'public');
const brandOut = join(pub, 'brand');
mkdirSync(brandOut, { recursive: true });

const LAVENDER = '#F5F3FF';
const logoData = `data:image/png;base64,${readFileSync(join(srcDir, 'tripzy-logo-source.png')).toString('base64')}`;
const markSvg = readFileSync(join(srcDir, 'tripzy-mark.svg'), 'utf8');
const markData = `data:image/svg+xml;base64,${Buffer.from(markSvg).toString('base64')}`;

const browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL ?? 'msedge' });
const page = await browser.newPage();
await page.setContent('<canvas></canvas>');

/**
 * Render an image into a size x size (or w x h) canvas and return the encoded bytes.
 * opts: { w, h, type, quality, bg, scale (fraction of the canvas the image fills),
 *         bgGradient: [from, to], radius }
 */
async function render(src, opts) {
  const dataUrl = await page.evaluate(
    async ({ src, opts }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const { w, h, type = 'image/png', quality = 0.92, bg, bgGradient, scale = 1, radius = 0 } = opts;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (bg || bgGradient) {
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, radius);
        if (bgGradient) {
          const g = ctx.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, bgGradient[0]);
          g.addColorStop(1, bgGradient[1]);
          ctx.fillStyle = g;
        } else {
          ctx.fillStyle = bg;
        }
        ctx.fill();
      }
      // Fit the image inside scale * canvas, keeping its aspect ratio.
      const box = Math.min(w, h) * scale;
      const ratio = img.naturalWidth / img.naturalHeight || 1;
      const dw = ratio >= 1 ? box : box * ratio;
      const dh = ratio >= 1 ? box / ratio : box;
      let source = img;
      // Downscale large rasters in halving steps for a sharp, alias-free result.
      if (!src.startsWith('data:image/svg')) {
        let cw = img.naturalWidth;
        let ch = img.naturalHeight;
        while (cw / 2 >= dw) {
          const step = document.createElement('canvas');
          step.width = Math.round(cw / 2);
          step.height = Math.round(ch / 2);
          const sctx = step.getContext('2d');
          sctx.imageSmoothingQuality = 'high';
          sctx.drawImage(source, 0, 0, step.width, step.height);
          source = step;
          cw = step.width;
          ch = step.height;
        }
      }
      ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return canvas.toDataURL(type, quality);
    },
    { src, opts },
  );
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

const write = (dir, name, bytes) => {
  writeFileSync(join(dir, name), bytes);
  console.log(`  ${dir === pub ? '' : 'brand/'}${name}  ${(bytes.length / 1024).toFixed(1)} KB`);
};

console.log('Full logo');
write(brandOut, 'tripzy-logo.png', await render(logoData, { w: 1024, h: 1024 }));
write(brandOut, 'tripzy-logo-512.png', await render(logoData, { w: 512, h: 512 }));
write(brandOut, 'tripzy-logo.jpg', await render(logoData, { w: 1024, h: 1024, type: 'image/jpeg', quality: 0.9, bg: '#FFFFFF' }));
write(brandOut, 'tripzy-logo.webp', await render(logoData, { w: 1024, h: 1024, type: 'image/webp', quality: 0.9 }));
// SVG wrapper: scales cleanly in any SVG slot. The artwork itself is the raster
// logo embedded as WebP (the original is a painted illustration, not vector art).
const embedded = (await render(logoData, { w: 640, h: 640, type: 'image/webp', quality: 0.92 })).toString('base64');
write(
  brandOut,
  'tripzy-logo.svg',
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512" role="img" aria-label="Tripzy – Make memories, not money calculations."><image width="512" height="512" href="data:image/webp;base64,${embedded}"/></svg>\n`,
  ),
);

console.log('Mark and icons');
copyFileSync(join(srcDir, 'tripzy-mark.svg'), join(brandOut, 'tripzy-mark.svg'));
copyFileSync(join(srcDir, 'tripzy-mark.svg'), join(pub, 'favicon.svg'));
console.log('  favicon.svg, brand/tripzy-mark.svg (vector)');
write(brandOut, 'tripzy-mark-512.png', await render(markData, { w: 512, h: 512 }));
const png16 = await render(markData, { w: 16, h: 16 });
const png32 = await render(markData, { w: 32, h: 32 });
const png48 = await render(markData, { w: 48, h: 48 });
write(pub, 'favicon-16x16.png', png16);
write(pub, 'favicon-32x32.png', png32);
write(pub, 'apple-touch-icon.png', await render(markData, { w: 180, h: 180, bgGradient: [LAVENDER, '#EDE9FE'], scale: 0.78 }));
write(pub, 'icon-192.png', await render(markData, { w: 192, h: 192 }));
write(pub, 'icon-512.png', await render(markData, { w: 512, h: 512 }));
// Maskable icons are cropped to a circle/squircle by the OS: keep the mark in the safe zone.
write(pub, 'icon-maskable-512.png', await render(markData, { w: 512, h: 512, bgGradient: [LAVENDER, '#EDE9FE'], scale: 0.62 }));
rmSync(join(pub, 'og-image.png'), { force: true });
write(pub, 'og-image.jpg', await render(logoData, { w: 1200, h: 630, type: 'image/jpeg', quality: 0.88, bgGradient: [LAVENDER, '#FCE7F3'], scale: 0.86 }));

// favicon.ico with embedded PNG frames (supported by every modern browser and Windows).
function ico(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  const dir = Buffer.alloc(16 * frames.length);
  let offset = 6 + dir.length;
  frames.forEach(({ size, data }, i) => {
    const o = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, o);
    dir.writeUInt8(size >= 256 ? 0 : size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...frames.map((f) => f.data)]);
}
write(pub, 'favicon.ico', ico([{ size: 16, data: png16 }, { size: 32, data: png32 }, { size: 48, data: png48 }]));

const manifest = {
  name: 'Tripzy',
  short_name: 'Tripzy',
  description: 'Make memories, not money calculations. Plan group trips and split expenses with your crew.',
  start_url: '/dashboard',
  display: 'standalone',
  background_color: LAVENDER,
  theme_color: '#7C3AED',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
write(pub, 'site.webmanifest', Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`));

await browser.close();

// Optional lossless PNG recompression (canvas output is not size-optimised).
// Uses Python + Pillow when available; skipped otherwise.
const pngs = ['brand/tripzy-logo.png', 'brand/tripzy-logo-512.png', 'brand/tripzy-mark-512.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'].map((f) => join(pub, f));
const PY = ['import sys', 'from PIL import Image', 'for f in sys.argv[1:]: Image.open(f).save(f, optimize=True)'].join('\n');
const optimise = spawnSync('python', ['-c', PY, ...pngs], { encoding: 'utf8' });
console.log(optimise.status === 0 ? 'PNGs recompressed losslessly (Pillow).' : 'Skipped PNG recompression (Python + Pillow not available).');
console.log('Done.');
