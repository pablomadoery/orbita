// All times are absolute audio seconds. Seeking never spawns a backlog of particles.
function scoreSky(bands, flux, bpm, drops) {
  const events = [];
  const beat = 60 / bpm;
  const add = (time, rock, power, seed, burst = false) => {
    const duration = Math.min(1.9, Math.max(0.65, beat * (rock ? 3.4 : 1.8)));
    events.push({ time, duration, rock, power, seed, burst });
  };
  // Pick the strongest attack in each window, with a refractory period across boundaries.
  for (const rock of [false, true]) {
    const stride = Math.round(200 * beat * (rock ? 12 : 4));
    let last = -Infinity;
    for (let start = 0; start < bands[0].length; start += stride) {
      let best = rock ? 0.43 : 0.23;
      let at = -1;
      const end = Math.min(start + stride, bands[0].length);
      for (let i = Math.max(start, last + Math.floor(stride * 0.67)); i < end; i++) {
        const hit = rock ? flux[0][i] * bands[0][i] : flux[2][i] + 0.38 * flux[1][i];
        if (hit > best) {
          best = hit;
          at = i;
        }
      }
      if (at < 0) continue;
      const t = at / 200;
      if (drops.some(d => Math.abs(t - d) < beat * (rock ? 6 : 2))) continue;
      last = at;
      add(t, rock, Math.min(1, best), at + (rock ? 91 : 1));
    }
  }
  for (const d of drops) {
    const seed = Math.round(d * 200);
    add(d, true, 1, seed, true);
    for (let k = 1; k <= 3; k++) add(d + beat * k / 2, false, 0.95, seed + k, true);
  }
  return events.sort((a, b) => a.time - b.time);
}

function skyPulse(t, bpm, phase, bands, flux) {
  const beat = t * bpm / 60 - phase;
  const i = Math.floor(t * 200);
  if (i < 0 || i >= bands[0].length) return { beat, kick: 0, high: 0, mid: 0 };
  let high = 0, low = 0, mid = 0;
  // A short decay preserves transients even on slower displays.
  for (let j = 0; j <= Math.min(48, i); j++) {
    const decay = (1 - j / 49) ** 2;
    high = Math.max(high, (flux[2][i-j] + 0.28 * bands[2][i-j]) * decay);
    mid = Math.max(mid, bands[1][i-j] * decay);
    low = Math.max(low, bands[0][i-j] * decay);
  }
  const kick = low * Math.exp(-5 * (beat - Math.floor(beat)));
  return { beat, kick, high: Math.min(high, 1), mid };
}

function starFlare(x, y, r, color, opacity) {
  glow(x, y, r * 2.9, color, opacity * 0.35);
  g.globalAlpha = opacity;
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(x - r, y);
  g.quadraticCurveTo(x, y, x, y - 1.35*r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.quadraticCurveTo(x, y, x, y + 1.35*r);
  g.quadraticCurveTo(x, y, x - r, y);
  g.fill();
  g.globalAlpha = 1;
}

function drawSkyTrails(events, t, pulse, intensity, slow) {
  const speed = slow ? 0.5 : 1;
  // Search only the last few seconds, even for long DJ sets.
  let lo = 0, hi = events.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (events[m].time < t - 1.9 / speed) lo = m + 1;
    else hi = m;
  }
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = lo; i < events.length && events[i].time <= t; i++) {
    const { time, duration, seed, rock, power, burst } = events[i];
    const age = (t - time) * speed / duration;
    if (age >= 1) continue;
    const rand = n => {
      const a = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
      return a - Math.floor(a);
    };
    const fade = Math.min(1, age * 12, (1 - age) * 4);
    const alpha = Math.min(1, fade * intensity * (0.6 + 0.45 * power));
    const dir = rand(0) > 0.5 ? 1 : -1;
    const scale = Math.min(1.5, Math.max(0.72, Math.min(W, H) / 720));
    // Perspective projection of a descending path approaching the camera.
    const depth = 1 - age * (rock ? 0.39 : 0.19);
    const u = age / depth;
    const dx = dir * W * (rock ? 0.43 : 0.68);
    const dy = H * (rock ? 0.27 : 0.13) * (0.65 + rand(1));
    const x = W * (0.5 - dir * (0.26 + rand(2) * 0.25)) + dx * u;
    const y = H * (0.08 + rand(3) * (rock ? 0.32 : 0.54)) + dy * u;
    const radius = scale * (rock ? (burst ? 5 : 3.6) : 1.55) / depth;
    const tail = Math.min(Math.hypot(dx, dy) * u, scale * (rock ? 104 : 155) / depth);
    const color = rock ? '#ff9045' : rand(4) < 0.5 ? '#6adeff' : '#bea2ff';
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(dy, dx));
    const trail = g.createLinearGradient(-tail, 0, 0, 0);
    trail.addColorStop(0, color + '00');
    trail.addColorStop(0.74, color + '9a');
    trail.addColorStop(1, '#fffce6');
    for (const width of [2.3, 0.6]) {
      g.globalAlpha = alpha * (width > 1 ? 0.22 : 0.95);
      g.fillStyle = trail;
      g.beginPath();
      g.moveTo(-tail, 0);
      g.lineTo(0, -radius * width);
      g.lineTo(0, radius * width);
      g.fill();
    }
    if (rock) {
      // Embers separate from the head and cool as they fall behind it.
      for (let k = 0; k < 22; k++) {
        const life = (age * 4 + rand(k + 8)) % 1;
        g.globalAlpha = alpha * (1 - life);
        disc(-tail * life, radius * life * (rand(k + 40) - 0.5) * 6,
          radius * (1 - life) * 0.29, k % 3 ? '#ffab54' : '#fff4cc');
      }
      glow(0, 0, radius * (5 + pulse.kick * 2), color, alpha * 0.7);
      g.globalAlpha = alpha;
      disc(0, 0, radius, '#ffbb60');
      disc(radius * 0.27, 0, radius * 0.72, '#fffae1');
    } else {
      starFlare(0, 0, radius * (3.4 + pulse.high), color, alpha);
    }
    g.restore();
  }
  g.restore();
}
