// Lightweight particle system + persistent decal layer (scorch marks, wrecks, craters).
const MAX_PARTICLES = 2500;

function softSprite(inner, outer, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.45, outer);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return c;
}

export class Effects {
  constructor() {
    this.p = [];
    this.emitters = [];
    this.sprites = {
      smoke: softSprite('rgba(120,118,110,0.85)', 'rgba(90,88,82,0.4)'),
      dark: softSprite('rgba(40,38,34,0.9)', 'rgba(30,28,25,0.45)'),
      dust: softSprite('rgba(170,145,105,0.8)', 'rgba(150,125,90,0.35)'),
      fire: softSprite('rgba(255,250,210,1)', 'rgba(255,150,40,0.75)'),
      flash: softSprite('rgba(255,255,230,1)', 'rgba(255,210,120,0.6)'),
      energy: softSprite('rgba(230,255,255,1)', 'rgba(90,230,255,0.6)'),
      plasma: softSprite('rgba(255,235,255,1)', 'rgba(190,120,255,0.65)'),
      heal: softSprite('rgba(220,255,220,1)', 'rgba(90,220,110,0.5)'),
      water: softSprite('rgba(235,248,255,0.95)', 'rgba(170,210,235,0.5)'),
    };
    this.decal = document.createElement('canvas');
    this.decalScale = 1;
  }

  resetDecals(W, H, scale) {
    this.decalScale = scale;
    this.decal.width = Math.ceil(W * scale);
    this.decal.height = Math.ceil(H * scale);
    this.p.length = 0;
    this.emitters.length = 0;
  }

  add(o) {
    if (this.p.length >= MAX_PARTICLES) this.p.shift();
    this.p.push({ vx: 0, vy: 0, life: 0, max: 1, size: 8, grow: 0, alpha: 1, drag: 0.9, sprite: 'smoke', add: false, kind: 'sprite', ...o });
  }

  burst(x, y, n, o) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (o.speed || 40) * (0.3 + Math.random());
      this.add({ ...o, x: x + (Math.random() - 0.5) * (o.spread || 4), y: y + (Math.random() - 0.5) * (o.spread || 4), vx: Math.cos(a) * s, vy: Math.sin(a) * s, max: (o.max || 1) * (0.6 + Math.random() * 0.8), size: (o.size || 8) * (0.7 + Math.random() * 0.6) });
    }
  }

  explosion(x, y, r, water = false) {
    r = Math.max(8, r);
    if (water) {
      this.add({ x, y, kind: 'ring', color: 'rgba(230,245,255,0.8)', size: r * 0.3, grow: r * 2.4, max: 0.7 });
      this.burst(x, y, 10, { sprite: 'water', size: r * 0.35, speed: r * 2.2, max: 0.6, drag: 0.86 });
      return;
    }
    this.add({ x, y, sprite: 'flash', add: true, size: r * 2.4, grow: r * 1.5, max: 0.22 });
    this.burst(x, y, 6 + Math.floor(r / 6), { sprite: 'fire', add: true, size: r * 0.6, speed: r * 1.4, max: 0.5, drag: 0.85 });
    this.burst(x, y, 5 + Math.floor(r / 5), { sprite: 'smoke', size: r * 0.8, grow: r * 0.9, speed: r * 0.7, max: 2.6, drag: 0.92, alpha: 0.75 });
    this.burst(x, y, 6, { kind: 'debris', color: '#2a241c', size: 1.6, speed: r * 3.2, max: 0.6, drag: 0.9 });
    this.add({ x, y, kind: 'ring', color: 'rgba(255,230,180,0.55)', size: r * 0.4, grow: r * 3, max: 0.35 });
    if (r >= 14) this.scorch(x, y, r * 0.9);
  }

  scorch(x, y, r, alpha = 0.45) {
    const g = this.decal.getContext('2d');
    const s = this.decalScale;
    const gr = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s);
    gr.addColorStop(0, `rgba(20,16,12,${alpha})`);
    gr.addColorStop(0.6, `rgba(30,24,18,${alpha * 0.5})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x * s, y * s, r * s, 0, 7); g.fill();
  }

  stamp(img, x, y, size, angle, alpha = 0.9) {
    if (!img) return;
    const g = this.decal.getContext('2d');
    const s = this.decalScale;
    g.save();
    g.globalAlpha = alpha;
    g.translate(x * s, y * s);
    g.rotate(angle);
    g.drawImage(img, -size * s / 2, -size * s / 2, size * s, size * s);
    g.restore();
  }

  mark(x, y, color, r = 2.5) {
    const g = this.decal.getContext('2d');
    const s = this.decalScale;
    g.fillStyle = 'rgba(40,20,15,0.35)';
    g.beginPath(); g.ellipse(x * s, y * s, r * 1.6 * s, r * s, Math.random() * 3, 0, 7); g.fill();
    g.fillStyle = color;
    g.globalAlpha = 0.55;
    g.beginPath(); g.arc((x + 1) * s, y * s, r * 0.7 * s, 0, 7); g.fill();
    g.globalAlpha = 1;
  }

  smokeColumn(x, y, dur, size = 10, dark = true) {
    this.emitters.push({ x, y, t: 0, dur, rate: 0.12, acc: 0, size, dark });
  }

  update(dt) {
    for (const e of this.emitters) {
      e.t += dt; e.acc += dt;
      while (e.acc > e.rate) {
        e.acc -= e.rate;
        const fade = 1 - e.t / e.dur;
        this.add({ x: e.x + (Math.random() - 0.5) * 4, y: e.y, vx: 6 + Math.random() * 6, vy: -14 - Math.random() * 8, sprite: e.dark ? 'dark' : 'smoke', size: e.size, grow: e.size * 1.6, max: 2.4, alpha: 0.55 * fade, drag: 0.98 });
        if (Math.random() < 0.35 * fade) this.add({ x: e.x + (Math.random() - 0.5) * 5, y: e.y, vx: 0, vy: -10, sprite: 'fire', add: true, size: e.size * 0.6, max: 0.35, alpha: 0.8 });
      }
    }
    this.emitters = this.emitters.filter(e => e.t < e.dur);
    const keep = [];
    for (const q of this.p) {
      q.life += dt;
      if (q.life >= q.max) continue;
      const d = Math.pow(q.drag, dt * 30);
      q.vx *= d; q.vy *= d;
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.gravity) q.vy += q.gravity * dt;
      keep.push(q);
    }
    this.p = keep;
  }

  draw(ctx, additiveOnly = null) {
    for (const q of this.p) {
      if (additiveOnly !== null && q.add !== additiveOnly) continue;
      const k = q.life / q.max;
      const size = q.size + q.grow * k;
      const a = q.alpha * (1 - k);
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      if (q.kind === 'sprite') {
        ctx.globalCompositeOperation = q.add ? 'lighter' : 'source-over';
        ctx.drawImage(this.sprites[q.sprite], q.x - size / 2, q.y - size / 2, size, size);
      } else if (q.kind === 'ring') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = q.color; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(q.x, q.y, size, 0, 7); ctx.stroke();
      } else if (q.kind === 'debris' || q.kind === 'spark') {
        ctx.globalCompositeOperation = q.kind === 'spark' ? 'lighter' : 'source-over';
        ctx.strokeStyle = q.color; ctx.lineWidth = q.size;
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); ctx.stroke();
      } else if (q.kind === 'plus') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#8df08a';
        const s = 2.2;
        ctx.fillRect(q.x - s * 2, q.y - s / 2, s * 4, s); ctx.fillRect(q.x - s / 2, q.y - s * 2, s, s * 4);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
