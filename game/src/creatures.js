// Tide-hounds: the night's threat. They rise from the shore after dusk, hunt the
// lantern's light, keep their distance from fire, and burn away at dawn.
import { CFG } from './config.js';
import { makeRng } from './random.js';

export function spawnHounds(G, count) {
  const rng = makeRng((G.seed * 31 + G.day * 7 + G.hounds.length) >>> 0);
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const e = Math.sqrt(rng.range(0.8, 0.98));
    const x = CFG.island.cx + Math.cos(a) * CFG.island.rx * e;
    const y = CFG.island.cy + Math.sin(a) * CFG.island.ry * e;
    G.hounds.push({
      x, y, r: 13, hp: CFG.houndHp,
      speed: CFG.houndSpeed * rng.range(0.9, 1.1),
      state: 'stalk', biteCd: 0, flash: 0, growl: rng.range(0, 2),
    });
  }
  G.audio.blip(90, 0.3, 'sawtooth');
  G.toast('Something stirs on the shore…');
}

export function updateHounds(G, dt) {
  const p = G.player;
  const night = G.darkness > 0.5;
  for (const h of G.hounds) {
    if (h.hp <= 0) continue;
    if (h.flash > 0) h.flash -= dt;
    if (h.biteCd > 0) h.biteCd -= dt;
    // Dawn burns them: the light they hate finally catches them.
    if (!night && G.daylight > 0.7) {
      h.hp -= dt * 2;
      if (h.hp <= 0) {
        G.kills += 1;
        G.particles.push({ x: h.x, y: h.y, kind: 'ash', t: 0.8, max: 0.8 });
      }
      continue;
    }
    const d = Math.hypot(p.x - h.x, p.y - h.y);
    // Firelight is a wall: hounds circle it but will not cross it.
    let nearestFire = Infinity;
    for (const f of G.fires) {
      nearestFire = Math.min(nearestFire, Math.hypot(f.x - h.x, f.y - h.y) - (f.kind === 'signal' ? 150 : 110));
    }
    const fireNear = nearestFire < 0;
    if (d < 420 && !fireNear) {
      h.state = 'chase';
    } else if (fireNear) {
      h.state = 'flee';
    } else {
      h.state = 'stalk';
    }
    let vx = 0;
    let vy = 0;
    if (h.state === 'chase') {
      vx = (p.x - h.x) / (d || 1);
      vy = (p.y - h.y) / (d || 1);
    } else if (h.state === 'flee') {
      const f = G.fires[0];
      const fd = Math.hypot(f.x - h.x, f.y - h.y) || 1;
      vx = (h.x - f.x) / fd;
      vy = (h.y - f.y) / fd;
    } else {
      // Stalk: drift in slow circles until the scent is close.
      const t = G.time * 40 + h.x * 0.01;
      vx = Math.cos(t) * 0.3;
      vy = Math.sin(t) * 0.3;
    }
    const sp = h.state === 'chase' ? h.speed : h.speed * 0.45;
    h.x += vx * sp * dt;
    h.y += vy * sp * dt;
    const fx = (h.x - CFG.island.cx) / CFG.island.rx;
    const fy = (h.y - CFG.island.cy) / CFG.island.ry;
    if (fx * fx + fy * fy >= 0.99) {
      const s = Math.sqrt(0.99 / (fx * fx + fy * fy));
      h.x = CFG.island.cx + (h.x - CFG.island.cx) * s;
      h.y = CFG.island.cy + (h.y - CFG.island.cy) * s;
    }
    if (d < h.r + p.r + 6 && h.biteCd <= 0 && G.state === 'play') {
      h.biteCd = CFG.houndBiteCooldown;
      p.hp -= CFG.houndBite;
      p.x += ((p.x - h.x) / (d || 1)) * 18;
      p.y += ((p.y - h.y) / (d || 1)) * 18;
      G.particles.push({ x: p.x, y: p.y, kind: 'hit', t: 0.4, max: 0.4 });
      G.audio.blip(110, 0.15, 'sawtooth');
      G.toast('Bitten!  −9 health');
      if (p.hp <= 0) {
        p.hp = 0;
        G.state = 'lost';
        G.loseReason = 'brought down by tide-hounds';
      }
    }
  }
  G.hounds = G.hounds.filter((h) => h.hp > 0);
}
