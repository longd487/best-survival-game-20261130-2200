// The island: terrain, trees, rocks, berry bushes, tide pools, the beacon hill
// and the ruined lighthouse. Everything the player gathers, builds on or bumps into.
import { CFG } from './config.js';
import { makeRng } from './random.js';

function insideIsland(x, y) {
  const dx = (x - CFG.island.cx) / CFG.island.rx;
  const dy = (y - CFG.island.cy) / CFG.island.ry;
  return dx * dx + dy * dy < 1;
}

function shoreFactor(x, y) {
  const dx = (x - CFG.island.cx) / CFG.island.rx;
  const dy = (y - CFG.island.cy) / CFG.island.ry;
  return dx * dx + dy * dy;
}

export function generateWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    beacon: { x: 800, y: 300, r: 72 },
    lighthouse: { x: 800, y: 300 },
    trees: [],
    rocks: [],
    bushes: [],
    pools: [],
    grassPatches: [],
  };
  const clearOf = (x, y, margin) => {
    const dx = x - world.beacon.x;
    const dy = y - world.beacon.y;
    if (dx * dx + dy * dy < (world.beacon.r + margin) * (world.beacon.r + margin)) return false;
    if (Math.hypot(x - 800, y - 760) < 90) return false; // spawn clearing
    return true;
  };
  const scatter = (count, minEdge, maxEdge, place) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard++;
      const a = rng.range(0, Math.PI * 2);
      const e = Math.sqrt(rng.range(minEdge, maxEdge));
      const x = CFG.island.cx + Math.cos(a) * CFG.island.rx * e;
      const y = CFG.island.cy + Math.sin(a) * CFG.island.ry * e;
      if (!insideIsland(x, y)) continue;
      if (!clearOf(x, y, 26)) continue;
      place(x, y, rng);
      placed++;
    }
  };
  scatter(46, 0.05, 0.92, (x, y, r) => world.trees.push({
    x, y, r: 13, hp: CFG.treeHits, sway: r.range(0, Math.PI * 2), kind: r.pick(['pine', 'pine', 'palm']),
  }));
  scatter(22, 0.08, 0.95, (x, y, r) => world.rocks.push({
    x, y, r: r.range(13, 19), hp: CFG.rockHits, shade: r.range(0.85, 1.1),
  }));
  scatter(16, 0.05, 0.9, (x, y) => world.bushes.push({
    x, y, r: 12, berries: CFG.bushBerries, regrow: 0,
  }));
  scatter(6, 0.55, 0.95, (x, y, r) => world.pools.push({
    x, y, rx: r.range(30, 44), ry: r.range(17, 24), fish: CFG.poolFish, regrow: 0,
  }));
  for (let i = 0; i < 26; i++) {
    const a = rng.range(0, Math.PI * 2);
    const e = Math.sqrt(rng.range(0.05, 0.9));
    world.grassPatches.push({
      x: CFG.island.cx + Math.cos(a) * CFG.island.rx * e,
      y: CFG.island.cy + Math.sin(a) * CFG.island.ry * e,
      r: rng.range(30, 80),
      tone: rng.pick(['#7fae56', '#679a48', '#8fb964']),
    });
  }
  return world;
}

export function isWater(x, y) {
  return !insideIsland(x, y);
}

export function isShore(x, y) {
  const f = shoreFactor(x, y);
  return f >= 0.82 && f < 1;
}

// Push a circle out of trees, rocks and the lighthouse base so nothing overlaps them.
export function resolveObstacles(world, body) {
  const push = (ox, oy, orad) => {
    const dx = body.x - ox;
    const dy = body.y - oy;
    const d = Math.hypot(dx, dy);
    const min = orad + body.r - 2;
    if (d > 0.01 && d < min) {
      body.x = ox + (dx / d) * min;
      body.y = oy + (dy / d) * min;
    }
  };
  for (const t of world.trees) push(t.x, t.y, t.r);
  for (const r of world.rocks) push(r.x, r.y, r.r);
  push(world.lighthouse.x, world.lighthouse.y, 22);
}

export function nearestResource(world, x, y, range) {
  let best = null;
  let bestD = range;
  const consider = (kind, item, d) => {
    if (d < bestD) {
      bestD = d;
      best = { kind, item, d };
    }
  };
  for (const t of world.trees) consider('tree', t, Math.hypot(t.x - x, t.y - y) - t.r);
  for (const r of world.rocks) consider('rock', r, Math.hypot(r.x - x, r.y - y) - r.r);
  for (const b of world.bushes) {
    if (b.berries > 0) consider('bush', b, Math.hypot(b.x - x, b.y - y) - b.r);
  }
  for (const p of world.pools) {
    if (p.fish > 0) consider('pool', p, Math.hypot(p.x - x, p.y - y) - p.rx);
  }
  return best;
}
