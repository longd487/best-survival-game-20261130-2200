// Crafting: what gathering is for. Each recipe spends resources to answer a danger —
// light for the night, a spear for the hounds, a signal fire for rescue.
import { CFG } from './config.js';

export function canAfford(inv, cost) {
  for (const [k, v] of Object.entries(cost)) {
    if ((inv[k] ?? 0) < v) return false;
  }
  return true;
}

export function spend(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

export function tryCraft(G, id) {
  const recipe = CFG.recipes[id];
  if (!recipe) return;
  const p = G.player;
  if (id === 'spear' && p.hasSpear) {
    G.toast('You already carry a spear');
    return;
  }
  if (!canAfford(p.inv, recipe.cost)) {
    G.toast(`Need ${costText(recipe.cost)}`);
    return;
  }
  if (id === 'campfire') {
    if (nearFire(G, p.x, p.y, 90)) {
      G.toast('Too close to another fire');
      return;
    }
    spend(p.inv, recipe.cost);
    G.fires.push({ x: p.x, y: p.y - 6, kind: 'camp', fuel: 100 });
    G.crafted += 1;
    G.audio.blip(300, 0.12, 'triangle');
    G.toast('Campfire built — its light keeps hounds at bay');
    return;
  }
  if (id === 'signal') {
    const d = Math.hypot(p.x - G.world.beacon.x, p.y - G.world.beacon.y);
    if (d > G.world.beacon.r) {
      G.toast('The signal fire belongs on the beacon hill, north');
      return;
    }
    if (G.fires.some((f) => f.kind === 'signal')) {
      G.toast('The signal fire already burns');
      return;
    }
    spend(p.inv, recipe.cost);
    G.fires.push({ x: G.world.beacon.x, y: G.world.beacon.y, kind: 'signal', fuel: 100 });
    G.crafted += 1;
    G.audio.blip(392, 0.15, 'triangle');
    G.toast('Signal fire lit — survive until dawn and the boat will come');
    return;
  }
  spend(p.inv, recipe.cost);
  G.crafted += 1;
  if (id === 'torch') {
    p.inv.torch += 1;
    p.torchLit = true;
    G.audio.blip(520, 0.08, 'sine');
    G.toast('Torch lit — a wider ring of light');
  } else if (id === 'spear') {
    p.hasSpear = true;
    G.audio.blip(262, 0.1, 'triangle');
    G.toast('Spear carved — two blows to drop a hound');
  } else if (id === 'bandage') {
    p.hp = Math.min(100, p.hp + CFG.bandageHeal);
    G.audio.blip(440, 0.08, 'sine');
    G.toast(`Bandaged  +${CFG.bandageHeal} health`);
  }
}

function nearFire(G, x, y, r) {
  return G.fires.some((f) => Math.hypot(f.x - x, f.y - y) < r);
}

export function costText(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ');
}
