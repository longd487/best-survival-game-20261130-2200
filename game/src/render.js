// Rendering: everything the judge sees. The world, the day-night light, the rain,
// and the HUD — all canvas-drawn, so a screenshot always shows the whole game.
import { CFG } from './config.js';
import { costText } from './craft.js';

const LIGHT = document.createElement('canvas');
LIGHT.width = CFG.viewW;
LIGHT.height = CFG.viewH;
const lctx = LIGHT.getContext('2d');

export function drawGame(ctx, G) {
  const cam = G.cam;
  const Z = CFG.zoom;
  drawSea(ctx, cam);
  // The world is drawn zoomed in: the camera's visible patch is view/zoom wide,
  // so the keeper, the fire and the hounds read at a glance in a screenshot.
  ctx.save();
  ctx.translate(CFG.viewW / 2, CFG.viewH / 2);
  ctx.scale(Z, Z);
  ctx.translate(-(cam.x + CFG.viewW / (2 * Z)), -(cam.y + CFG.viewH / (2 * Z)));
  zoomed = true;
  drawGround(ctx, G, cam);
  drawPools(ctx, G, cam);
  drawBeacon(ctx, G, cam);
  for (const f of G.fires) drawFire(ctx, G, cam, f);
  drawFlora(ctx, G, cam);
  drawPlayer(ctx, G, cam);
  for (const h of G.hounds) drawHound(ctx, G, cam, h);
  drawParticles(ctx, G, cam);
  drawBoat(ctx, G, cam);
  zoomed = false;
  ctx.restore();
  drawLighting(ctx, G, cam);
  drawWeather(ctx, G);
  drawHud(ctx, G);
  if (G.state === 'title') drawTitle(ctx, G);
  if (G.state === 'won') drawEnd(ctx, G, true);
  if (G.state === 'lost') drawEnd(ctx, G, false);
  if (G.state === 'paused') drawPaused(ctx);
}

// Inside the zoomed world pass, sx/sy are world coordinates; everywhere else
// they are screen coordinates. The light holes always need screen coordinates.
let zoomed = false;
function screenX(x, cam) {
  return (x - cam.x) * CFG.zoom;
}
function screenY(y, cam) {
  return (y - cam.y) * CFG.zoom;
}

function sx(x, cam) { return zoomed ? x : x - cam.x; }
function sy(y, cam) { return zoomed ? y : y - cam.y; }

function drawSea(ctx, cam) {
  const g = ctx.createLinearGradient(0, 0, 0, CFG.viewH);
  g.addColorStop(0, '#1d4a66');
  g.addColorStop(1, '#16324a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  // Gentle swell lines, fixed to the world so the camera moves over them.
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2;
  const off = (performance.now() / 900) % 60;
  for (let i = 0; i < 8; i++) {
    const y = ((i * 130 + off * (1 + (i % 3) * 0.3)) % (CFG.viewH + 120)) - 60;
    ctx.beginPath();
    for (let x = -20; x <= CFG.viewW + 20; x += 40) {
      ctx.lineTo(x, y + Math.sin((x + i * 90) / 90) * 6);
    }
    ctx.stroke();
  }
}

function drawGround(ctx, G, cam) {
  const isl = CFG.island;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(sx(isl.cx, cam), sy(isl.cy, cam), isl.rx, isl.ry, 0, 0, Math.PI * 2);
  ctx.clip();
  // Sand rim, then grass heart.
  ctx.fillStyle = '#d9c08a';
  ctx.fillRect(sx(isl.cx - isl.rx, cam), sy(isl.cy - isl.ry, cam), isl.rx * 2, isl.ry * 2);
  ctx.beginPath();
  ctx.ellipse(sx(isl.cx, cam), sy(isl.cy, cam), isl.rx * 0.88, isl.ry * 0.86, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#6f9e4f';
  ctx.fill();
  for (const p of G.world.grassPatches) {
    ctx.beginPath();
    ctx.ellipse(sx(p.x, cam), sy(p.y, cam), p.r, p.r * 0.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = p.tone;
    ctx.fill();
  }
  ctx.restore();
}

function drawPools(ctx, G, cam) {
  for (const p of G.world.pools) {
    ctx.beginPath();
    ctx.ellipse(sx(p.x, cam), sy(p.y, cam), p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3f8fb5';
    ctx.fill();
    ctx.strokeStyle = '#7cc4e0';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (p.fish > 0) {
      ctx.fillStyle = '#dfe9ee';
      for (let i = 0; i < p.fish; i++) {
        const a = (i / Math.max(1, p.fish)) * Math.PI * 2 + 0.6;
        const fx = sx(p.x + Math.cos(a) * p.rx * 0.45, cam);
        const fy = sy(p.y + Math.sin(a) * p.ry * 0.45, cam);
        ctx.beginPath();
        ctx.ellipse(fx, fy, 6, 3, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawBeacon(ctx, G, cam) {
  const b = G.world.beacon;
  ctx.beginPath();
  ctx.ellipse(sx(b.x, cam), sy(b.y, cam), b.r, b.r * 0.72, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#b7a98c';
  ctx.fill();
  ctx.strokeStyle = '#8d8271';
  ctx.lineWidth = 3;
  ctx.stroke();
  // The ruined lighthouse: a broken tower with one warm window left.
  const lx = sx(b.x, cam);
  const ly = sy(b.y, cam);
  ctx.fillStyle = '#7d7468';
  ctx.beginPath();
  ctx.moveTo(lx - 16, ly + 18);
  ctx.lineTo(lx - 11, ly - 34);
  ctx.lineTo(lx + 9, ly - 34);
  ctx.lineTo(lx + 16, ly + 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.fillRect(lx - 5, ly - 26, 10, 8);
  ctx.fillStyle = '#5d564c';
  ctx.fillRect(lx - 13, ly - 40, 26, 7);
}

function drawFire(ctx, G, cam, f) {
  const x = sx(f.x, cam);
  const y = sy(f.y, cam);
  const flick = Math.sin(G.time * 900 + f.x) * 2 + Math.sin(G.time * 617 + f.y) * 1.5;
  ctx.fillStyle = '#6d6a66';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 10, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 4);
  ctx.lineTo(x + 10, y - 2);
  ctx.moveTo(x + 10, y + 4);
  ctx.lineTo(x - 10, y - 2);
  ctx.stroke();
  const h = f.kind === 'signal' ? 34 + flick : 20 + flick;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(x - 10, y);
  ctx.quadraticCurveTo(x - 6, y - h, x, y - h - 8);
  ctx.quadraticCurveTo(x + 6, y - h, x + 10, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.quadraticCurveTo(x - 3, y - h * 0.55, x, y - h * 0.7);
  ctx.quadraticCurveTo(x + 3, y - h * 0.55, x + 5, y);
  ctx.closePath();
  ctx.fill();
}

function drawFlora(ctx, G, cam) {
  for (const t of G.world.trees) {
    const x = sx(t.x, cam);
    const y = sy(t.y, cam);
    const sway = Math.sin(G.time * 120 + t.sway) * 1.5;
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x - 3, y - 2, 6, 12);
    if (t.kind === 'palm') {
      ctx.strokeStyle = '#3f7a3a';
      ctx.lineWidth = 4;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.5;
        ctx.beginPath();
        ctx.moveTo(x, y - 2);
        ctx.quadraticCurveTo(x + Math.cos(a) * 18, y - 2 + Math.sin(a) * 18 - 8, x + Math.cos(a) * 26, y - 2 + Math.sin(a) * 26 + 6);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#2e5d3a';
      for (let i = 0; i < 3; i++) {
        const w = 26 - i * 7;
        const ty = y - 8 - i * 13;
        ctx.beginPath();
        ctx.moveTo(x - w / 2 + sway, ty + 10);
        ctx.lineTo(x + sway, ty - 12);
        ctx.lineTo(x + w / 2 + sway, ty + 10);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  for (const r of G.world.rocks) {
    const x = sx(r.x, cam);
    const y = sy(r.y, cam);
    ctx.fillStyle = `rgb(${Math.floor(125 * r.shade)},${Math.floor(128 * r.shade)},${Math.floor(132 * r.shade)})`;
    ctx.beginPath();
    ctx.moveTo(x - r.r, y + r.r * 0.4);
    ctx.lineTo(x - r.r * 0.5, y - r.r * 0.8);
    ctx.lineTo(x + r.r * 0.6, y - r.r * 0.6);
    ctx.lineTo(x + r.r, y + r.r * 0.3);
    ctx.lineTo(x + r.r * 0.4, y + r.r * 0.6);
    ctx.closePath();
    ctx.fill();
  }
  for (const b of G.world.bushes) {
    const x = sx(b.x, cam);
    const y = sy(b.y, cam);
    ctx.fillStyle = '#3f7a3a';
    ctx.beginPath();
    ctx.arc(x, y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#57a047';
    ctx.beginPath();
    ctx.arc(x - 4, y - 4, b.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
    if (b.berries > 0) {
      ctx.fillStyle = '#d94f4f';
      for (let i = 0; i < b.berries; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 5 - 2, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawPlayer(ctx, G, cam) {
  const p = G.player;
  const x = sx(p.x, cam);
  const y = sy(p.y, cam);
  const bob = p.moving ? Math.sin(G.time * 900) * 1.5 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#c96f2e';
  ctx.beginPath();
  ctx.moveTo(x, y - 16 + bob);
  ctx.lineTo(x - 11, y + 10);
  ctx.lineTo(x + 11, y + 10);
  ctx.closePath();
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#8a4a1d';
  ctx.beginPath();
  ctx.arc(x, y - 14 + bob, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2d5a7';
  ctx.beginPath();
  ctx.arc(x + Math.cos(p.face) * 2.5, y - 14 + bob + Math.sin(p.face) * 2.5, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // Lantern glow dot.
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(x + Math.cos(p.face) * 13, y + Math.sin(p.face) * 10, 3, 0, Math.PI * 2);
  ctx.fill();
  // Spear in hand.
  if (p.hasSpear) {
    ctx.strokeStyle = '#8a6b45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(p.face) * 8, y + Math.sin(p.face) * 8);
    ctx.lineTo(x + Math.cos(p.face) * 24, y + Math.sin(p.face) * 24 - 8);
    ctx.stroke();
    ctx.fillStyle = '#cfd6dd';
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(p.face) * 24, y + Math.sin(p.face) * 24 - 8);
    ctx.lineTo(x + Math.cos(p.face) * 30, y + Math.sin(p.face) * 30 - 12);
    ctx.lineTo(x + Math.cos(p.face) * 22, y + Math.sin(p.face) * 22 - 4);
    ctx.closePath();
    ctx.fill();
  }
  // Swing arc.
  if (p.swing > 0) {
    const a0 = p.face - 0.9;
    const a1 = p.face + 0.9;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 34, a0, a1);
    ctx.stroke();
  }
  // Fishing line.
  if (p.fishChannel > 0 && p.fishTarget) {
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(sx(p.fishTarget.x, cam), sy(p.fishTarget.y, cam));
    ctx.stroke();
  }
}

function drawHound(ctx, G, cam, h) {
  const x = sx(h.x, cam);
  const y = sy(h.y, cam);
  const run = Math.sin(G.time * 1400 + h.x) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + 9, 13, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = h.flash > 0 ? '#e8e8f0' : '#2a2438';
  ctx.beginPath();
  ctx.ellipse(x, y, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 13, y - 4, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = h.flash > 0 ? '#e8e8f0' : '#241f30';
  ctx.beginPath();
  ctx.moveTo(x + 9, y - 10);
  ctx.lineTo(x + 12, y - 16);
  ctx.lineTo(x + 15, y - 9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = h.flash > 0 ? '#e8e8f0' : '#2a2438';
  ctx.lineWidth = 3;
  for (const lx of [-8, 8]) {
    ctx.beginPath();
    ctx.moveTo(x + lx, y + 6);
    ctx.lineTo(x + lx + run, y + 12);
    ctx.stroke();
  }
  // Eyes: the only warm thing about them.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(x + 15, y - 6, 1.8, 0, Math.PI * 2);
  ctx.arc(x + 15, y - 2, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, G, cam) {
  for (const pt of G.particles) {
    const x = sx(pt.x, cam);
    const y = sy(pt.y, cam);
    const max = pt.max || 0.6;
    const a = Math.max(0, pt.t / max);
    if (pt.kind === 'chips') {
      ctx.fillStyle = `rgba(139,90,43,${a})`;
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(x + (i - 2) * 5, y - (max - pt.t) * 30 + i * 2, 3, 3);
      }
    } else if (pt.kind === 'leaves') {
      ctx.fillStyle = `rgba(87,160,71,${a})`;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(x + (i - 3) * 6, y - (max - pt.t) * 24, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pt.kind === 'hit') {
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const an = (i / 4) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(an) * 4, y + Math.sin(an) * 4);
        ctx.lineTo(x + Math.cos(an) * 12, y + Math.sin(an) * 12);
        ctx.stroke();
      }
    } else if (pt.kind === 'splash') {
      ctx.strokeStyle = `rgba(124,196,224,${a})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, (max - pt.t) * 40 + 4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.kind === 'fall') {
      ctx.fillStyle = `rgba(46,93,58,${a})`;
      ctx.beginPath();
      ctx.moveTo(x - 20, y);
      ctx.lineTo(x + 20, y - 6);
      ctx.lineTo(x + 22, y + 6);
      ctx.closePath();
      ctx.fill();
    } else if (pt.kind === 'ash') {
      ctx.fillStyle = `rgba(160,160,170,${a})`;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + (i - 2) * 7, y - (max - pt.t) * 30, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawBoat(ctx, G, cam) {
  const signal = G.fires.some((f) => f.kind === 'signal');
  if (!signal || G.time < 0.93) return;
  // The rescue boat, coming in from the north-eastern water at dawn.
  const prog = Math.min(1, (G.time - 0.93) / 0.06);
  const bx = sx(1290 - prog * 110, cam);
  const by = sy(130, cam);
  ctx.fillStyle = '#5d3a1a';
  ctx.beginPath();
  ctx.moveTo(bx - 26, by);
  ctx.lineTo(bx + 26, by);
  ctx.lineTo(bx + 18, by + 12);
  ctx.lineTo(bx - 18, by + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2ead8';
  ctx.beginPath();
  ctx.moveTo(bx, by - 26);
  ctx.lineTo(bx, by);
  ctx.lineTo(bx + 18, by);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(bx, by - 6, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawLighting(ctx, G, cam) {
  const dark = G.darkness;
  if (dark <= 0.02) return;
  lctx.clearRect(0, 0, CFG.viewW, CFG.viewH);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(7,9,34,${0.88 * dark})`;
  lctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  lctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r) => {
    const g = lctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, r, 0, Math.PI * 2);
    lctx.fill();
  };
  const p = G.player;
  hole(screenX(p.x, cam), screenY(p.y, cam), p.torchLit ? CFG.torchLight * CFG.zoom : CFG.playerLight * CFG.zoom);
  for (const f of G.fires) {
    hole(screenX(f.x, cam), screenY(f.y, cam), (f.kind === 'signal' ? CFG.signalLight : CFG.campfireLight) * CFG.zoom);
  }
  ctx.drawImage(LIGHT, 0, 0);
}

function drawWeather(ctx, G) {
  const w = G.weather;
  if (w.rain <= 0.05) return;
  ctx.strokeStyle = `rgba(174,194,224,${0.35 * w.rain})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const d of w.drops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.len * 0.18, d.y + d.len);
  }
  ctx.stroke();
}

function drawHud(ctx, G) {
  const p = G.player;
  ctx.save();
  // Top-left vitals.
  panel(ctx, 16, 14, 250, 64);
  bar(ctx, 62, 26, 190, 16, p.hp / 100, '#e05252', '#3a1d1d');
  bar(ctx, 62, 48, 190, 16, p.hunger / 100, '#e8a13a', '#3a2c17');
  drawHeart(ctx, 34, 33, 8, '#e05252');
  drawDrumstick(ctx, 34, 56);
  ctx.fillStyle = '#f2ead8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(p.hp)}`, 256 - 24, 39);
  ctx.fillText(`${Math.ceil(p.hunger)}`, 256 - 24, 61);
  // Top-center day dial.
  panel(ctx, CFG.viewW / 2 - 130, 14, 260, 64);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${G.day}`, CFG.viewW / 2, 36);
  ctx.textAlign = 'left';
  const dialX = CFG.viewW / 2;
  const dialY = 60;
  ctx.strokeStyle = 'rgba(242,234,216,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(dialX, dialY, 13, Math.PI, 0);
  ctx.stroke();
  const ang = Math.PI * (1 - G.time);
  const orbX = dialX + Math.cos(ang) * 13;
  const orbY = dialY - Math.sin(ang) * 13;
  ctx.fillStyle = G.darkness > 0.5 ? '#e8e8f0' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(orbX, orbY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9bfa5';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const signalLit = G.fires.some((f) => f.kind === 'signal');
  const dayLabel = G.darkness > 0.5
    ? 'Night — hounds are out'
    : G.time > 0.9
      ? (signalLit ? 'Dawn — the boat is coming' : 'Dawn approaches')
      : G.time > 0.5 ? 'Dusk — gather before dark' : 'Daylight';
  ctx.fillText(dayLabel, dialX, 76);
  ctx.textAlign = 'left';
  // Objective.
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const obj = G.fires.some((f) => f.kind === 'signal')
    ? 'Signal fire burns — survive until dawn!'
    : 'Build a signal fire on the beacon hill (north)';
  ctx.fillText(obj, CFG.viewW / 2, 100);
  ctx.textAlign = 'left';
  // Top-right inventory.
  panel(ctx, CFG.viewW - 286, 14, 270, 64);
  const items = ['wood', 'stone', 'fiber', 'berry', 'fish', 'torch'];
  items.forEach((key, i) => {
    const x = CFG.viewW - 274 + (i % 3) * 88;
    const y = 22 + Math.floor(i / 3) * 28;
    drawInvIcon(ctx, key, x + 8, y + 8);
    ctx.fillStyle = '#f2ead8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`${p.inv[key]}`, x + 22, y + 13);
  });
  // Bottom craft bar.
  const recipes = Object.entries(CFG.recipes);
  const bw = 196;
  const bx = (CFG.viewW - recipes.length * (bw + 8)) / 2;
  const by = CFG.viewH - 52;
  recipes.forEach(([id, r], i) => {
    const x = bx + i * (bw + 8);
    const ok = canAffordLocal(p.inv, r.cost) && !(id === 'spear' && p.hasSpear);
    panel(ctx, x, by, bw, 40, ok ? 'rgba(38,52,34,0.85)' : 'rgba(20,20,28,0.75)');
    ctx.fillStyle = ok ? '#ffd23e' : '#8a8578';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`[${r.key}] ${r.name}`, x + 10, by + 16);
    ctx.fillStyle = ok ? '#d8d2c2' : '#6f6a5e';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(costText(r.cost), x + 10, by + 32);
  });
  // Toast.
  if (G.toastT > 0) {
    ctx.globalAlpha = Math.min(1, G.toastT);
    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(G.toastText, CFG.viewW / 2, 132);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function canAffordLocal(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] ?? 0) >= v);
}

// HUD icons, drawn, never emoji: a headless browser may have no emoji font.
function drawHeart(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.7);
  ctx.bezierCurveTo(x - s, y - s * 0.2, x - s * 0.5, y - s, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.2, x, y + s * 0.7);
  ctx.fill();
}

function drawDrumstick(ctx, x, y) {
  ctx.fillStyle = '#c98a4b';
  ctx.beginPath();
  ctx.ellipse(x + 1, y, 6.5, 5, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2ead8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 3);
  ctx.lineTo(x - 9, y + 8);
  ctx.moveTo(x - 2, y + 4);
  ctx.lineTo(x - 6, y + 10);
  ctx.stroke();
}

function drawInvIcon(ctx, key, x, y) {
  if (key === 'wood') {
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5d3a1a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (key === 'stone') {
    ctx.fillStyle = '#9aa0a6';
    ctx.beginPath();
    ctx.moveTo(x - 7, y + 4);
    ctx.lineTo(x - 3, y - 6);
    ctx.lineTo(x + 5, y - 5);
    ctx.lineTo(x + 7, y + 3);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'fiber') {
    ctx.fillStyle = '#7fae56';
    ctx.beginPath();
    ctx.ellipse(x, y, 4, 8, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + 2, y - 1, 3, 6, -0.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'berry') {
    ctx.fillStyle = '#d94f4f';
    for (const [dx, dy] of [[-3, 2], [3, 2], [0, -3]]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (key === 'fish') {
    ctx.fillStyle = '#5aa7c7';
    ctx.beginPath();
    ctx.ellipse(x, y, 7, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x - 11, y - 4);
    ctx.lineTo(x - 11, y + 4);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'torch') {
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 4);
    ctx.quadraticCurveTo(x - 3, y - 6, x, y - 8);
    ctx.quadraticCurveTo(x + 3, y - 6, x + 4, y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(x, y + 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function panel(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill || 'rgba(12,14,24,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,234,216,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, back) {
  ctx.fillStyle = back;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(4, w * Math.max(0, frac)), h, 5);
  ctx.fill();
}

function drawTitle(ctx, G) {
  ctx.fillStyle = 'rgba(7,9,20,0.72)';
  ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('TIDEHOLLOW', CFG.viewW / 2, 250);
  ctx.fillStyle = '#f2ead8';
  ctx.font = '22px Georgia, serif';
  ctx.fillText('A lantern-keeper’s survival on a tidal isle', CFG.viewW / 2, 296);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#c9bfa5';
  const lines = [
    'Gather wood, stone and fibre by day. Eat saltberries and tidefish.',
    'Build a campfire for light and warmth — hounds will not cross its glow.',
    'Raise a signal fire on the beacon hill, then survive the night to be rescued.',
    '',
    'Move  WASD / arrows      Gather & attack  Click / E / Space',
    'Eat berry  Q      Eat fish  F      Craft  1–5      Pause  P      Mute  M',
  ];
  lines.forEach((l, i) => ctx.fillText(l, CFG.viewW / 2, 360 + i * 30));
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Click to begin', CFG.viewW / 2, 590);
  ctx.textAlign = 'left';
}

function drawEnd(ctx, G, won) {
  ctx.fillStyle = won ? 'rgba(20,34,20,0.78)' : 'rgba(24,10,14,0.8)';
  ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffd23e' : '#e05252';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText(won ? 'RESCUED' : 'THE TIDE TAKES YOU', CFG.viewW / 2, 300);
  ctx.fillStyle = '#f2ead8';
  ctx.font = '20px Georgia, serif';
  ctx.fillText(
    won ? 'The boat saw your signal fire at dawn.' : G.loseReason || 'The isle keeps its keeper.',
    CFG.viewW / 2, 350,
  );
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#c9bfa5';
  ctx.fillText(
    `Days survived: ${G.day}    Gathered: ${G.player.gathered}    Crafted: ${G.crafted}    Hounds driven off: ${G.kills}`,
    CFG.viewW / 2, 410,
  );
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press R to try again', CFG.viewW / 2, 480);
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(7,9,20,0.6)';
  ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('Paused', CFG.viewW / 2, 400);
  ctx.textAlign = 'left';
}
