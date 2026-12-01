// Weather: squalls roll in off the sea. Rain is mostly mood — it drums on the
// canvas and hurries the night along — but a wet keeper is a hungry keeper.
import { makeRng } from './random.js';

export function createWeather(seed) {
  return {
    rain: 0, // 0 dry .. 1 downpour
    target: 0,
    nextChange: 18,
    drops: [],
    rng: makeRng(seed ^ 0x5f3a),
  };
}

export function updateWeather(G, dt) {
  const w = G.weather;
  w.nextChange -= dt;
  if (w.nextChange <= 0) {
    w.nextChange = w.rng.range(14, 30);
    w.target = w.rng.chance(0.4) ? w.rng.range(0.35, 0.9) : 0;
  }
  w.rain += (w.target - w.rain) * Math.min(1, dt * 0.4);
  if (w.rain > 0.05) {
    const n = Math.floor(w.rain * 90);
    while (w.drops.length < n) {
      w.drops.push({
        x: w.rng.range(-40, 1320),
        y: w.rng.range(-40, 800),
        v: w.rng.range(520, 760),
        len: w.rng.range(10, 18),
      });
    }
    w.drops.length = n;
    for (const d of w.drops) {
      d.y += d.v * dt;
      d.x -= d.v * 0.18 * dt;
      if (d.y > 820) {
        d.y = -20;
        d.x = w.rng.range(-40, 1320);
      }
    }
  } else {
    w.drops.length = 0;
  }
}
