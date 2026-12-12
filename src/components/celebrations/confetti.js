const COLORS = ['#7c3aed', '#8b5cf6', '#c4b5fd', '#f97362', '#fbbf24', '#ffffff'];
const random = (min, max) => min + Math.random() * (max - min);

function shoot(count, x, y, angle, spread, speed, star = false) {
  return Array.from({ length: count }, () => {
    const a = ((angle + random(-spread, spread)) * Math.PI) / 180;
    const v = random(speed * 0.45, speed);
    return {
      x,
      y,
      vx: Math.cos(a) * v,
      vy: -Math.sin(a) * v,
      star,
      size: star ? random(6, 12) : random(5, 10),
      color: star ? '#fbbf24' : COLORS[Math.floor(random(0, COLORS.length))],
      turn: random(0, 6),
      spin: random(-7, 7),
      flip: random(0, 6),
      life: random(0.75, 1),
    };
  });
}

/** Two party poppers in the bottom corners, one burst in the middle, or a few rising stars. */
function particles(size, w, h) {
  const reach = Math.min(1, Math.max(0.6, h / 900)); // shorter screens, shorter flights
  const phone = w < 640;
  if (size === 'big') {
    const count = phone ? 45 : 75;
    return [...shoot(count, 0, h * 0.95, 62, 24, 1250 * reach), ...shoot(count, w, h * 0.95, 118, 24, 1250 * reach)];
  }
  if (size === 'small') return shoot(phone ? 30 : 42, w / 2, h * 0.55, 90, 55, 760 * reach);
  return shoot(14, w / 2, h * 0.6, 90, 80, 420 * reach, true);
}

const DURATION = { big: 2.8, small: 1.9, sparkle: 1.3 };

/** Draws one celebration on `canvas`. Returns a function that stops it early. */
export function fireConfetti(canvas, size) {
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return () => {};
  const ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  ctx.scale(ratio, ratio);
  const pieces = particles(size, w, h);
  const duration = DURATION[size] ?? DURATION.small;
  let time = 0;
  let last = null;
  let frame = null;

  const paint = (p, dt) => {
    const drag = Math.exp(-1.5 * dt);
    p.vx *= drag;
    p.vy = p.vy * drag + 620 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.turn += p.spin * dt;
    p.flip += 6 * dt;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (p.life * duration - time) * 2.5));
    ctx.translate(p.x, p.y);
    ctx.rotate(p.turn);
    ctx.fillStyle = p.color;
    if (p.star) {
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const r = i % 2 ? p.size * 0.35 : p.size;
        ctx.lineTo(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
      }
      ctx.fill();
    } else {
      ctx.scale(1, Math.cos(p.flip));
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    }
    ctx.restore();
  };

  const draw = (now) => {
    // Frames stop in background tabs: carry on from there instead of jumping ahead.
    const dt = last === null ? 0 : Math.min(0.04, (now - last) / 1000);
    last = now;
    time += dt;
    ctx.clearRect(0, 0, w, h);
    if (time >= duration) return;
    pieces.forEach((p) => paint(p, dt));
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
