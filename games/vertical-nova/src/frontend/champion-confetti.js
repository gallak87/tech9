// Two banks of metallic foil launch from the sides. Compute their flight from
// elapsed time so a slow frame or tab switch never piles up particles.
export function championConfetti(dialog) {
  const canvas = document.createElement('canvas');
  canvas.className = 'champion-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  dialog.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const stage = dialog.querySelector('.champion-stage');
  const series = dialog.querySelector('.champion-series');
  const colors = [
    '#ffb320',
    '#ffe391',
    '#fff7df',
    '#ffce52',
    '#c793ff',
    '#946aff',
    '#eff9ff',
  ];
  let frame;
  function burst() {
    cancelAnimationFrame(frame);
    const start = performance.now();
    const count = canvas.clientWidth < 600 ? 100 : 192;
    const foil = Array.from({ length: count }, (_, i) => ({
      at: (i % 4 < 2 ? 0.86 : 1.72) + Math.random() * 0.22,
      side: i % 2,
      vx: 0.25 + Math.random() * 1.5,
      vy: 1.9 + Math.random() * 2.4,
      sink: 0.26 + Math.random() * 0.36,
      size: 0.45 + Math.random(),
      spin: 4 + Math.random() * 10,
      angle: Math.random() * 6.28,
      color: colors[i % colors.length],
    }));
    function paint(now) {
      const time = (now - start) / 1000;
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      const scale = Math.min(devicePixelRatio, 1.5, 1920 / w);
      const width = Math.round(w * scale),
        height = Math.round(h * scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (time > 5.8) return;
      const unit = Math.min(w, h) / 90;
      // Two expanding fans of sparks behind the Apex trophy.
      const rect = stage.getBoundingClientRect();
      const score = series.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5,
        cy = rect.top + rect.height * 0.27;
      for (const at of [0.86, 1.72]) {
        const t = (time - at) / 1.35;
        if (t < 0 || t > 1) continue;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalAlpha = (1 - t) ** 2;
        for (let i = 0; i < 85; i++) {
          const a = i * 2.4 + at;
          const r = rect.height * (0.38 + (0.6 * ((i * 17) % 29)) / 29);
          const d = r * (1 - (1 - t) ** 3);
          const tail = Math.max(0, d - r * 0.23 * (1 - t) ** 3);
          ctx.lineWidth = 0.8 + (i % 3) * 0.5;
          ctx.strokeStyle = colors[i % colors.length];
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * tail, Math.sin(a) * tail);
          ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (const p of foil) {
        const t = time - p.at;
        if (t < 0 || t > 3.8) continue;
        const travel = (1 - Math.exp(-2.65 * t)) / 2.65;
        const phase = p.angle + t * p.spin;
        const x =
          w * (p.side + (p.side ? -1 : 1) * p.vx * travel) +
          unit * 2 * Math.sin(phase * 0.4);
        const y = h * (0.94 + p.sink * t - (p.vy + p.sink) * travel);
        if (y < -unit || y > h + unit) continue;
        const size = unit * p.size;
        const face = Math.cos(phase);
        // Keep the small points and difficulty line clear of the foil.
        const distance = Math.max(
          score.left - x,
          x - score.right,
          score.top - y,
          y - score.bottom,
        );
        const visibility = Math.max(
          0,
          Math.min(1, (distance - size) / (unit * 3)),
        );
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(phase * 0.46);
        ctx.globalAlpha =
          visibility * (0.55 + 0.45 * Math.abs(face)) * Math.min(1, 3.8 - t);
        ctx.fillStyle = face > 0.9 ? '#fff8d9' : p.color;
        ctx.fillRect(
          -size * 0.6,
          -size * face * 0.26,
          size * 1.2,
          size * face * 0.52,
        );
        ctx.restore();
      }
      frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
  }
  return { burst, dispose: () => cancelAnimationFrame(frame) };
}
