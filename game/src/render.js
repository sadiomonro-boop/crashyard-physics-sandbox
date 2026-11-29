/* Crashyard renderer — canvas 2D with hand-drawn texture: wood grain, steel
 * shine, crate crosses, wheel spokes, rope sag, dust and boom particles. */

export function makeParticles() {
  return { list: [] };
}

export function burst(particles, x, y, n, color, speed = 260, life = 0.7, size = 4) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    particles.list.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: life * (0.5 + Math.random() * 0.5), maxLife: life,
      size: size * (0.6 + Math.random() * 0.8), color,
    });
  }
}

export function stepParticles(particles, dt) {
  for (const p of particles.list) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 500 * dt; p.vx *= (1 - 1.2 * dt);
  }
  particles.list = particles.list.filter((p) => p.life > 0);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function woodGrain(ctx, b, dark) {
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.45;
  const lines = b.kind === 'circle' ? 0 : 3;
  for (let i = 0; i < lines; i++) {
    const off = (i - 1) * (b.h / 3.4);
    ctx.beginPath();
    ctx.moveTo(-b.w / 2 + 4, off);
    ctx.bezierCurveTo(-b.w / 6, off + 3, b.w / 6, off - 3, b.w / 2 - 4, off);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  const flash = b.hitFlash > 0 ? b.hitFlash : 0;
  if (b.kind === 'circle') {
    // Steel ball / wheel / barrel: radial shading + rim.
    const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.1, 0, 0, b.r);
    grad.addColorStop(0, lighten(b.color, 70));
    grad.addColorStop(0.6, b.color);
    grad.addColorStop(1, darken(b.color, 40));
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
    if (b.wheel) {
      ctx.strokeStyle = '#d7dee5'; ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * (b.r - 3), Math.sin(a) * (b.r - 3));
        ctx.stroke();
      }
      ctx.fillStyle = '#d7dee5';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    }
    if (b.barrel) {
      ctx.fillStyle = '#ffd166';
      ctx.font = `bold ${Math.round(b.r)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 1);
    }
    // Highlight dot so motion reads at a glance.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(-b.r * 0.4, -b.r * 0.45, b.r * 0.14, 0, Math.PI * 2); ctx.fill();
  } else if (b.cart) {
    // Cart: one physics box (86x56) whose bottom edge is the wheel contact
    // line. Draw the body in the top 34 px and two spinning wheels below;
    // wheel spin follows distance travelled, so rolling reads true.
    const hw = b.w / 2;
    const grad = ctx.createLinearGradient(0, -28, 0, 6);
    grad.addColorStop(0, lighten(b.color, 35));
    grad.addColorStop(1, darken(b.color, 25));
    ctx.fillStyle = grad;
    roundRect(ctx, -hw, -28, b.w, 34, 6);
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 13px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('CART', 0, -11);
    const spin = b.x / 16;
    for (const wx of [-26, 26]) {
      ctx.save();
      ctx.translate(wx, 12);
      ctx.fillStyle = '#33393f';
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
      ctx.rotate(spin);
      ctx.strokeStyle = '#d7dee5'; ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13); ctx.stroke();
      }
      ctx.restore();
    }
  } else {
    const hw = b.w / 2, hh = b.h / 2;
    const grad = ctx.createLinearGradient(0, -hh, 0, hh);
    grad.addColorStop(0, lighten(b.color, 35));
    grad.addColorStop(1, darken(b.color, 25));
    ctx.fillStyle = grad;
    roundRect(ctx, -hw, -hh, b.w, b.h, Math.min(6, hh));
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
    if (b.material === 'wood' || b.material === 'plank') woodGrain(ctx, b, darken(b.color, 45));
    if (b.material === 'crate' || b.material === 'target') {
      ctx.strokeStyle = darken(b.color, 45); ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-hw + 3, -hh + 3); ctx.lineTo(hw - 3, hh - 3);
      ctx.moveTo(hw - 3, -hh + 3); ctx.lineTo(-hw + 3, hh - 3);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(-hw + 4, -hh + 4, b.w - 8, b.h - 8);
    }
    if (b.target) {
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(b.h * 0.5)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 1);
    }
    if (b.flag) {
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.round(b.h * 0.55)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⚑', 0, 1);
    }
    if (b.cart) {
      ctx.fillStyle = '#ffd166';
      ctx.font = `bold 13px Trebuchet MS, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('CART', 0, 0);
    }
    if (b.label === 'ground' || b.label === 'cliff' || b.label === 'platform') {
      // handled by the ground painter; nothing here
    }
  }
  if (flash > 0) {
    ctx.globalAlpha = flash * 0.55;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    if (b.kind === 'circle') ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    else roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 6);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amt), g = Math.min(255, ((n >> 8) & 255) + amt), b = Math.min(255, (n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}
function darken(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (n >> 16) - amt), g = Math.max(0, ((n >> 8) & 255) - amt), b = Math.max(0, (n & 255) - amt);
  return `rgb(${r},${g},${b})`;
}

function drawSky(ctx, w, h, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#7fb6dd');
  sky.addColorStop(0.55, '#a8cfe8');
  sky.addColorStop(1, '#e8d9a8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Sun with a soft halo.
  const sx = w - 150, sy = 95;
  const halo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 90);
  halo.addColorStop(0, 'rgba(255,236,170,0.95)');
  halo.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - 90, sy - 90, 180, 180);
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath(); ctx.arc(sx, sy, 38, 0, Math.PI * 2); ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + t * 12) % (w + 240)) - 120;
    const cy = 70 + i * 42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40, cy + 6, 44, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 42, cy + 7, 40, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#8fae7e';
  ctx.beginPath();
  ctx.moveTo(0, 648);
  ctx.quadraticCurveTo(w * 0.25, 560, w * 0.5, 648);
  ctx.quadraticCurveTo(w * 0.75, 580, w, 648);
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  // Fence posts along the back, for a "built yard" feel.
  ctx.fillStyle = '#7a5a30';
  for (let x = 30; x < w; x += 90) ctx.fillRect(x, 596, 8, 52);
  ctx.fillRect(0, 606, w, 6);
  ctx.fillRect(0, 626, w, 6);
}

function drawGround(ctx, w, groundY) {
  ctx.fillStyle = '#6b7c5e';
  ctx.fillRect(0, groundY, w, 72);
  ctx.fillStyle = '#7d915f';
  ctx.fillRect(0, groundY, w, 10);
  ctx.fillStyle = '#5a6b4e';
  for (let x = 12; x < w; x += 46) {
    ctx.beginPath();
    ctx.ellipse(x, groundY + 6, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grass tufts.
  ctx.strokeStyle = '#4e7a3a'; ctx.lineWidth = 2;
  for (let x = 24; x < w; x += 72) {
    ctx.beginPath();
    ctx.moveTo(x, groundY); ctx.lineTo(x - 4, groundY - 9);
    ctx.moveTo(x + 6, groundY); ctx.lineTo(x + 8, groundY - 8);
    ctx.stroke();
  }
}

function drawJoints(ctx, joints) {
  for (const j of joints) {
    if (j.broken) continue;
    const [ax, ay] = jointPoint(j.a, j.ax, j.ay);
    const [bx, by] = jointPoint(j.b, j.bx, j.by);
    // Sagging rope: a quadratic curve dipping between the anchors.
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    const sag = Math.min(26, Math.hypot(bx - ax, by - ay) * 0.12) + 4;
    ctx.strokeStyle = j.strain > 12 ? '#e4572e' : '#8a6b3d';
    ctx.lineWidth = j.strain > 12 ? 4 : 3;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(mx, my + sag, bx, by);
    ctx.stroke();
  }
}

function jointPoint(b, lx, ly) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [b.x + lx * c - ly * s, b.y + lx * s + ly * c];
}

export function render(ctx, world, particles, view, t) {
  const { width, height } = view;
  ctx.clearRect(0, 0, width, height);
  drawSky(ctx, width, height, t);
  drawGround(ctx, width, 648);
  // Static scenery bodies first (cliffs / platforms read as terrain).
  for (const b of world.bodies) {
    if (b.static && (b.label === 'cliff' || b.label === 'platform')) {
      ctx.save();
      ctx.translate(b.x, b.y); ctx.rotate(b.angle);
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, 7);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
      ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
  }
  drawJoints(ctx, world.joints);
  for (const b of world.bodies) {
    if (b.static && b.label !== 'flag' && b.label !== 'flagpole' && b.label !== 'crane') continue;
    if (b.label === 'ground') continue;
    drawBody(ctx, b);
  }
  // Particles on top.
  for (const p of particles.list) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
