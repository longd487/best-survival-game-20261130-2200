// Tidehollow: the loop that ties it together. A day is 150 seconds; the sun sets,
// the hounds come, and the keeper either builds a signal fire or does not.
import { CFG } from './config.js';
import { generateWorld } from './world.js';
import { createInput, moveVector } from './input.js';
import { createPlayer, updatePlayer, swingAt, eat } from './player.js';
import { tryCraft } from './craft.js';
import { spawnHounds, updateHounds } from './creatures.js';
import { createWeather, updateWeather } from './weather.js';
import { createAudio } from './audio.js';
import { drawGame } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// One input object for the whole page: a new game reuses it, so restarting
// never stacks another set of window listeners on top of the old one.
const sharedInput = createInput(canvas);

function daylightAt(t) {
  if (t < 0.55) return 1;
  if (t < 0.65) return 1 - ((t - 0.55) / 0.1) * 0.85;
  if (t < 0.95) return 0.15;
  return 0.15 + ((t - 0.95) / 0.05) * 0.85;
}

export function newGame(seed) {
  const world = generateWorld(seed);
  const G = {
    seed,
    time: 0.12,
    day: 1,
    state: 'title',
    world,
    player: createPlayer(800, 760),
    input: sharedInput,
    hounds: [],
    fires: [],
    particles: [],
    weather: createWeather(seed),
    audio: createAudio(),
    cam: { x: 0, y: 0 },
    daylight: 1,
    darkness: 0,
    nightSpawned: false,
    toastText: '',
    toastT: 0,
    gathered: 0,
    crafted: 0,
    kills: 0,
    loseReason: '',
    elapsed: 0,
    sceneHold: null,
    sceneT: 0,
    toast(text) {
      this.toastText = text;
      this.toastT = 3;
    },
  };
  return G;
}

let G = newGame(20261130);

// Screenshot scenes: ?scene=day|night|gather|signal&seed=N sets up a composed,
// fully real render of the game — the same code path as play, just a chosen moment.
function applyScene(name, seed) {
  G = newGame(seed);
  const p = G.player;
  if (name === 'day') {
    G.time = 0.25;
    p.x = 700;
    p.y = 640;
    p.inv = { wood: 6, stone: 4, fiber: 3, berry: 2, fish: 1, torch: 1 };
    p.torchLit = true;
    G.fires.push({ x: 660, y: 610, kind: 'camp', fuel: 100 });
    G.state = 'play';
  } else if (name === 'night') {
    G.time = 0.8;
    p.x = 700;
    p.y = 640;
    p.inv = { wood: 4, stone: 2, fiber: 2, berry: 3, fish: 0, torch: 1 };
    p.torchLit = true;
    p.hasSpear = true;
    G.fires.push({ x: 660, y: 610, kind: 'camp', fuel: 100 });
    G.hounds.push(
      { x: 830, y: 560, r: 13, hp: 3, speed: 168, state: 'chase', biteCd: 0, flash: 0, growl: 0 },
      { x: 560, y: 740, r: 13, hp: 3, speed: 168, state: 'stalk', biteCd: 0, flash: 0, growl: 0 },
    );
    // A living diorama: the hounds hold their pose at the fire's edge.
    G.sceneHold = 'night';
    G.state = 'play';
  } else if (name === 'gather') {
    G.time = 0.35;
    const tree = G.world.trees[0];
    p.x = tree.x - 52;
    p.y = tree.y + 6;
    p.face = 0;
    p.inv = { wood: 3, stone: 1, fiber: 1, berry: 1, fish: 0, torch: 0 };
    // A living diorama: the swing and the chips loop, so the shot always
    // catches the chop mid-flight instead of its aftermath.
    G.sceneHold = 'gather';
    G.sceneTree = tree;
    G.state = 'play';
  } else if (name === 'signal') {
    G.time = 0.99;
    G.day = 2;
    p.x = 800;
    p.y = 380;
    p.inv = { wood: 2, stone: 1, fiber: 0, berry: 1, fish: 1, torch: 1 };
    p.torchLit = true;
    G.fires.push({ x: 800, y: 300, kind: 'signal', fuel: 100 });
    // A living diorama: hold the dawn so the boat stays in frame.
    G.sceneHold = 'signal';
    G.state = 'play';
  }
  G.daylight = daylightAt(G.time);
  G.darkness = 1 - G.daylight;
  updateCamera();
}

const params = new URLSearchParams(window.location.search);
if (params.get('scene')) {
  applyScene(params.get('scene'), Number(params.get('seed') || 20261130));
}

function updateCamera() {
  const p = G.player;
  const vw = CFG.viewW / CFG.zoom;
  const vh = CFG.viewH / CFG.zoom;
  G.cam.x = Math.max(0, Math.min(CFG.worldW - vw, p.x - vw / 2));
  G.cam.y = Math.max(0, Math.min(CFG.worldH - vh, p.y - vh / 2));
}

// Screen pixels to world coordinates, undoing the camera zoom.
function screenToWorld(px, py) {
  return { x: G.cam.x + px / CFG.zoom, y: G.cam.y + py / CFG.zoom };
}

function update(dt) {
  G.elapsed += dt;
  const input = G.input;
  // Keys handled every frame, whatever the state.
  for (const k of input.pressed) {
    if (k === 'm') G.audio.muted = !G.audio.muted;
    if (k === 'r' && (G.state === 'won' || G.state === 'lost')) {
      const seed = G.seed;
      G = newGame(seed);
      G.state = 'play';
      updateCamera();
    }
    if (k === 'p' && (G.state === 'play' || G.state === 'paused')) {
      G.state = G.state === 'play' ? 'paused' : 'play';
    }
  }
  if (G.state === 'title') {
    if (input.clicked) {
      G.audio.ensure();
      G.state = 'play';
      G.toast('Gather by day. The beacon hill is north.');
    }
    input.pressed.clear();
    input.clicked = false;
    return;
  }
  if (G.state !== 'play') {
    input.pressed.clear();
    input.clicked = false;
    return;
  }
  // The clock: dusk, night, dawn, and the hounds that come with the dark.
  // Screenshot scenes hold their moment: the signal scene must stay at dawn,
  // with the boat in frame, instead of rolling into day 3.
  if (!G.sceneHold) {
    const prevTime = G.time;
    G.time += dt / CFG.dayLengthSec;
    if (G.time >= 1) {
      G.time -= 1;
      G.day += 1;
      G.nightSpawned = false;
      G.toast(`Day ${G.day} — the tide turns again`);
    }
    G.daylight = daylightAt(G.time);
    G.darkness = 1 - G.daylight;
    if (prevTime < 0.65 && G.time >= 0.65 && !G.nightSpawned) {
      G.nightSpawned = true;
      spawnHounds(G, Math.min(1 + G.day, CFG.maxHounds));
    }
    // A signal fire, seen at dawn, ends the game in rescue.
    if (G.fires.some((f) => f.kind === 'signal') && prevTime < 0.95 && G.time >= 0.95) {
      G.state = 'won';
    }
  }
  // Bushes and pools grow back.
  for (const b of G.world.bushes) {
    if (b.berries === 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.berries = CFG.bushBerries;
    }
  }
  for (const pool of G.world.pools) {
    if (pool.fish < CFG.poolFish) {
      pool.regrow -= dt;
      if (pool.regrow <= 0) {
        pool.fish += 1;
        pool.regrow = CFG.poolRegrowSec;
      }
    }
  }
  // Input: move, eat, craft, swing.
  const mv = moveVector(input);
  if (mv.x !== 0 || mv.y !== 0) G.player.face = Math.atan2(mv.y, mv.x);
  updatePlayer(G, dt);
  if (!G.sceneHold) updateHounds(G, dt);
  updateWeather(G, dt);
  if (G.sceneHold === 'gather' && G.sceneTree) {
    // Keep the chop mid-flight: re-swing and throw fresh chips on a loop.
    G.player.swing = 0.2;
    G.player.swingKind = 'chop';
    G.player.face = 0;
    G.sceneT -= dt;
    if (G.sceneT <= 0) {
      G.sceneT = 0.35;
      G.particles.push({ x: G.sceneTree.x, y: G.sceneTree.y - 10, kind: 'chips', t: 0.5, max: 0.6 });
    }
  }
  for (const k of input.pressed) {
    if (k === 'e') {
      const w = screenToWorld(input.mouseX, input.mouseY);
      swingAt(G, w.x, w.y);
    }
    if (k === 'q') eat(G, 'berry');
    if (k === 'f') eat(G, 'fish');
    if (k === ' ') {
      const w = screenToWorld(input.mouseX, input.mouseY);
      swingAt(G, w.x, w.y);
    }
    if (['1', '2', '3', '4', '5'].includes(k)) {
      tryCraft(G, { 1: 'torch', 2: 'campfire', 3: 'spear', 4: 'bandage', 5: 'signal' }[k]);
    }
  }
  if (input.clicked) {
    const w = screenToWorld(input.clickX, input.clickY);
    swingAt(G, w.x, w.y);
  }
  for (const pt of G.particles) pt.t -= dt;
  G.particles = G.particles.filter((pt) => pt.t > 0);
  if (G.toastT > 0) G.toastT -= dt;
  updateCamera();
  input.pressed.clear();
  input.clicked = false;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawGame(ctx, G);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
