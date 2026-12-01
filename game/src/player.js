// Marlow, the lantern-keeper: movement, hunger, health, inventory and the hands
// that gather, eat and swing. Everything about the player, nothing about the world.
import { CFG } from './config.js';
import { nearestResource, resolveObstacles, isWater } from './world.js';

export function createPlayer(x, y) {
  return {
    x, y, r: CFG.playerRadius,
    hp: 100, hunger: 100,
    face: -Math.PI / 2,
    moving: false,
    swing: 0, swingKind: null,
    fishChannel: 0, fishTarget: null,
    inv: { wood: 0, stone: 0, fiber: 0, berry: 0, fish: 0, torch: 0 },
    hasSpear: false,
    torchLit: false,
    gathered: 0, eaten: 0,
  };
}

export function updatePlayer(G, dt) {
  const p = G.player;
  const input = G.input;
  const mv = { x: 0, y: 0 };
  if (input.keys.has('a') || input.keys.has('ArrowLeft')) mv.x -= 1;
  if (input.keys.has('d') || input.keys.has('ArrowRight')) mv.x += 1;
  if (input.keys.has('w') || input.keys.has('ArrowUp')) mv.y -= 1;
  if (input.keys.has('s') || input.keys.has('ArrowDown')) mv.y += 1;
  const mag = Math.hypot(mv.x, mv.y);
  p.moving = mag > 0;
  if (p.moving) {
    const nx = p.x + (mv.x / mag) * CFG.playerSpeed * dt;
    const ny = p.y + (mv.y / mag) * CFG.playerSpeed * dt;
    p.x = nx;
    p.y = ny;
    p.face = Math.atan2(mv.y, mv.x);
  }
  // Stay on the island: the tide is not a way out.
  const dx = (p.x - CFG.island.cx) / CFG.island.rx;
  const dy = (p.y - CFG.island.cy) / CFG.island.ry;
  const f = dx * dx + dy * dy;
  if (f >= 0.985) {
    const s = Math.sqrt(0.985 / f);
    p.x = CFG.island.cx + (p.x - CFG.island.cx) * s;
    p.y = CFG.island.cy + (p.y - CFG.island.cy) * s;
  }
  resolveObstacles(G.world, p);
  if (p.swing > 0) p.swing -= dt;
  if (p.fishChannel > 0) {
    p.fishChannel -= dt;
    if (p.fishChannel <= 0 && p.fishTarget && p.fishTarget.fish > 0) {
      p.fishTarget.fish -= 1;
      p.inv.fish += 1;
      p.gathered += 1;
      G.particles.push({ x: p.fishTarget.x, y: p.fishTarget.y, kind: 'splash', t: 0.5, max: 0.5 });
      G.audio.blip(520, 0.08, 'sine');
      G.toast('Caught a tidefish  +1');
    }
    p.fishTarget = null;
  }
  // Hunger always falls; an empty belly eats health instead.
  p.hunger = Math.max(0, p.hunger - CFG.hungerDrainPerSec * dt);
  if (p.hunger <= 0) p.hp -= CFG.starveDamagePerSec * dt;
  // A campfire's warmth mends the keeper.
  for (const fire of G.fires) {
    if (fire.kind === 'camp' && Math.hypot(fire.x - p.x, fire.y - p.y) < 110) {
      p.hp = Math.min(100, p.hp + CFG.campfireHealPerSec * dt);
    }
  }
  if (p.hp <= 0) {
    p.hp = 0;
    G.state = 'lost';
    G.loseReason = p.hunger <= 0 ? 'starved on the tide-line' : 'brought down by tide-hounds';
  }
}

export function eat(G, kind) {
  const p = G.player;
  if (kind === 'berry' && p.inv.berry > 0) {
    p.inv.berry -= 1;
    p.hunger = Math.min(100, p.hunger + CFG.berryFood);
    p.eaten += 1;
    G.audio.blip(660, 0.06, 'sine');
    G.toast('Ate a saltberry  +16 hunger');
  } else if (kind === 'fish' && p.inv.fish > 0) {
    p.inv.fish -= 1;
    p.hunger = Math.min(100, p.hunger + CFG.fishFood);
    p.eaten += 1;
    G.audio.blip(440, 0.08, 'sine');
    G.toast('Ate a tidefish  +30 hunger');
  }
}

// One swing of the hand (or spear) toward a point: gather what is there, or hit a hound.
export function swingAt(G, wx, wy) {
  const p = G.player;
  if (p.swing > 0) return;
  p.face = Math.atan2(wy - p.y, wx - p.x);
  p.swing = 0.28;
  p.swingKind = 'chop';
  const res = nearestResource(G.world, p.x, p.y, CFG.interactRange);
  if (res) {
    gather(G, res);
    return;
  }
  // Nothing to gather: it is an attack.
  const dmg = p.hasSpear ? CFG.spearDamage : CFG.handDamage;
  let hit = false;
  for (const h of G.hounds) {
    if (h.hp <= 0) continue;
    const d = Math.hypot(h.x - p.x, h.y - p.y);
    if (d > CFG.attackRange + h.r) continue;
    let ang = Math.atan2(h.y - p.y, h.x - p.x) - p.face;
    while (ang > Math.PI) ang -= Math.PI * 2;
    while (ang < -Math.PI) ang += Math.PI * 2;
    if (Math.abs(ang) > CFG.attackArc) continue;
    h.hp -= dmg;
    h.flash = 0.15;
    h.x += Math.cos(p.face) * 14;
    h.y += Math.sin(p.face) * 14;
    G.particles.push({ x: h.x, y: h.y, kind: 'hit', t: 0.4, max: 0.4 });
    G.audio.blip(180, 0.1, 'square');
    hit = true;
    if (h.hp <= 0) {
      G.kills += 1;
      G.toast('Tide-hound driven off');
    }
  }
  if (!hit) G.audio.blip(140, 0.05, 'square');
}

function gather(G, res) {
  const p = G.player;
  const item = res.item;
  if (res.kind === 'tree') {
    item.hp -= 1;
    p.inv.wood += CFG.woodPerHit;
    p.gathered += 1;
    G.particles.push({ x: item.x, y: item.y - 10, kind: 'chips', t: 0.6, max: 0.6 });
    G.audio.blip(220, 0.07, 'triangle');
    if (item.hp <= 0) {
      p.inv.wood += CFG.woodBonusOnFell;
      G.particles.push({ x: item.x, y: item.y, kind: 'fall', t: 0.8, max: 0.8 });
      G.toast('Tree felled  +2 wood');
      G.world.trees.splice(G.world.trees.indexOf(item), 1);
    }
  } else if (res.kind === 'rock') {
    item.hp -= 1;
    p.inv.stone += CFG.stonePerHit;
    p.gathered += 1;
    G.particles.push({ x: item.x, y: item.y - 6, kind: 'chips', t: 0.6, max: 0.6 });
    G.audio.blip(160, 0.07, 'triangle');
    if (item.hp <= 0) {
      G.world.rocks.splice(G.world.rocks.indexOf(item), 1);
      G.toast('Rock broken apart');
    }
  } else if (res.kind === 'bush') {
    const n = item.berries;
    p.inv.berry += n;
    p.inv.fiber += CFG.bushFiber;
    p.gathered += n;
    item.berries = 0;
    item.regrow = CFG.bushRegrowSec;
    G.particles.push({ x: item.x, y: item.y, kind: 'leaves', t: 0.7, max: 0.7 });
    G.audio.blip(520, 0.06, 'sine');
    G.toast(`Picked ${n} saltberries  +1 fibre`);
  } else if (res.kind === 'pool') {
    p.fishChannel = CFG.fishChannelSec;
    p.fishTarget = item;
    G.toast('Fishing… hold still');
  }
}
