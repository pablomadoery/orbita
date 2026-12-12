// Offline stereo synthesizer. All voices originate here, including drums and noise.
async function compose(p, progress = () => {}) {
  const sr = 32000,
    beat = 60 / p.bpm,
    unit = beat * sr,
    n = Math.round(p.bars * 4 * unit);
  const left = new Float32Array(n),
    right = new Float32Array(n);
  let seed = p.seed >>> 0;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const techno = p.style === 0,
    house = p.style === 1,
    melodic = p.style === 2;
  const sine = Float32Array.from({ length: 8192 }, (_, i) => Math.sin((i * Math.PI) / 4096)),
    sin = (x) => sine[(x * 8192) & 8191];
  const pick = (a) => a[Math.floor(random() * a.length)],
    freq = (m) => 440 * 2 ** ((m - 69) / 12);
  const root = 29 + p.key,
    scale = [0, 2, 3, 5, 7, 8, 10],
    note = (d) => root + scale[(d + 70) % 7] + 12 * Math.floor(d / 7);
  const prog = pick(
    techno
      ? [
          [0, 0, -1, 0],
          [0, 0, 2, -2],
          [0, -2, 0, 3],
        ]
      : house
        ? [
            [0, -2, 2, -1],
            [0, 2, -2, 3],
            [0, -1, -2, 2],
          ]
        : [
            [0, -2, -1, 3],
            [0, -2, 2, 4],
            [0, 3, -2, -1],
          ],
  );
  const rhythm = pick(
    techno
      ? [
          [1, 2, 3, 5, 6, 7, 9, 10, 13, 14, 15],
          [2, 3, 5, 6, 9, 10, 11, 14, 15],
        ]
      : house
        ? [
            [2, 6, 10, 13, 14],
            [2, 5, 6, 10, 14, 15],
          ]
        : [
            [2, 3, 6, 7, 10, 14, 15],
            [1, 2, 6, 9, 10, 14],
          ],
  );
  let motif = Array.from({ length: 16 }, () => pick([0, 2, 4, 4, 7, 9, 11]));
  motif[0] = 7;
  motif[8] = 4;
  motif[15] = 2;
  let accent = pick([3, 5, 6, 7]),
    brightness = p.tone / 100;
  const voiceCache = new Map();
  function sample(key, len, fn) {
    if (voiceCache.has(key)) return voiceCache.get(key);
    let arr = new Float32Array(Math.ceil(len * sr));
    for (let j = 0; j < arr.length; j++) arr[j] = fn(j / sr, j) * Math.min(1, (arr.length - j) / 120);
    voiceCache.set(key, arr);
    return arr;
  }
  function put(a, offset, amp, pan = 0, duration = Infinity) {
    const first = Math.round(offset * unit),
      count = Math.min(a.length, n - first, Math.floor(duration * unit));
    let l = amp * (1 - pan),
      r = amp * (1 + pan);
    for (let i = 0; i < count; i++) {
      let v = a[i] * Math.min(1, (count - i) / 100);
      left[i + first] += l * v;
      right[i + first] += r * v;
    }
  }
  function pluck(m) {
    let h = freq(m);
    return sample('l' + m, techno ? 0.39 : 0.87, (t) => {
      let v = h * t,
        a = Math.exp(-(techno ? 14 : house ? 7 : 5) * t);
      let fm = (techno ? 0.55 : 0.16) * brightness * a * sin(v * 2);
      return (
        (sin(v + fm) +
          0.29 * sin(v * 1.003) +
          brightness * a * (0.44 * sin(2 * v) + 0.23 * sin(3 * v) + 0.12 * sin(4 * v))) *
        a *
        Math.min(1, t * 350)
      );
    });
  }
  function pad(m) {
    let h = freq(m);
    return sample('p' + m, beat * 5, (t) => {
      let v = t * h;
      return (
        (sin(v) + 0.55 * sin(v * 1.005) + 0.48 * sin(v * 0.997) + brightness * 0.27 * sin(2 * v)) *
        Math.min(1, t * 5) *
        Math.min(1, (beat * 5 - t) * 2.8)
      );
    });
  }
  const breakAt = p.bars / 2,
    dropAt = breakAt + p.bars / 8;
  for (let bar = 0; bar < p.bars; bar++) {
    const d = prog[Math.floor(bar / (p.bars >= 32 ? 2 : 1)) % 4],
      off = bar * 4;
    const intro = bar < p.bars / 8,
      rest = bar >= breakAt && bar < dropAt,
      end = bar >= p.bars - p.bars / 8;
    const intensity = rest ? 0.72 : intro ? 0.58 : end ? 0.55 : bar >= dropAt ? 1 : 0.86;
    const level = p.melody * 0.001 * intensity;
    for (let k = 0; k < (techno ? 2 : 4); k++) {
      let m = note(d + [0, 2, 4, 8][k]) + 12;
      put(pad(m), off, level * (techno ? 0.19 : 0.34) * (rest ? 1.5 : 1), k % 2 ? 0.39 : -0.39);
    }
    for (let j = 0; j < 16; j++) {
      let step = off + j / 4 + (j % 2 ? p.swing * 0.0009 : 0);
      if (
        (j === 0 || j === accent || j === 10 || random() < (p.density / 100) * intensity) &&
        (!end || j % 4 === 0)
      ) {
        let m =
          note(d + motif[(j + (bar % 4 === 3 ? accent : 0)) % 16]) +
          12 +
          (melodic && bar >= dropAt && j % 4 === 0 ? 12 : 0);
        put(pluck(m), step, level * (j % 4 === 0 ? 1.32 : 0.98), 0.31 * sin(j * 0.213));
        if (house && j === accent) put(pluck(note(d + 2) + 24), step, level * 0.7, -0.32);
      }
    }
    if (bar % 4 === 0) await progress(5 + Math.round((30 * bar) / p.bars));
  }
  // Cross-channel dotted eighth echoes, ducked under each kick.
  let delay = Math.round(0.75 * unit);
  for (let i = 0; i < n; i++) {
    if (i >= delay) {
      left[i] += 0.41 * right[i - delay];
      right[i] += 0.41 * left[i - delay];
    }
    let b = i / unit,
      duck = b >= 4 * breakAt && b < 4 * dropAt ? 1 : 0.22 + 0.78 * Math.min(1, (b % 1) * 2.45);
    left[i] *= duck;
    right[i] *= duck;
  }
  await progress(40);
  let kick = sample(
    'kick',
    0.52,
    (t) =>
      Math.tanh(
        1.78 *
          sin(t * (techno ? 49 : 53) - 1.75 * Math.exp(-102 * t)) *
          Math.exp(-(techno ? 8 : 10) * t),
      ) +
      0.1 * (random() * 2 - 1) * Math.exp(-310 * t),
  );
  let previous = 0;
  function hat(t) {
    let a = random() - 0.5,
      v = a - previous;
    previous = a;
    return v;
  }
  let closed = sample('h', 0.12, (t) => hat() * Math.exp(-68 * t)),
    open = sample('o', 0.32, (t) => hat() * Math.exp(-17 * t));
  let clap = sample(
    'c',
    0.37,
    (t) =>
      ((random() - 0.5) * 1.4 + hat(t)) *
        (0.58 * Math.exp(-20 * t) + (t < 0.034 ? Math.exp(-180 * (t % 0.011)) : 0)) +
      0.18 * sin(183 * t) * Math.exp(-18 * t),
  );
  let tom = sample('t', 0.26, (t) => sin(143 * t - 0.48 * Math.exp(-66 * t)) * Math.exp(-23 * t));
  function bass(m) {
    let h = freq(m);
    if (h > 78) h /= 2;
    if (h < 34) h *= 2;
    return sample('b' + m, 0.46, (t) => {
      let v = h * t,
        a = Math.exp(-(techno ? 14 : house ? 7.5 : 10) * t);
      return (
        Math.tanh(
          (sin(v) + 0.4 * sin(v * 2) + brightness * a * (sin(v * 3) * 0.38 + 0.2 * sin(v * 4))) *
            a *
            1.42,
        ) * Math.min(1, 170 * t)
      );
    });
  }
  for (let bar = 0; bar < p.bars; bar++) {
    let off = bar * 4,
      d = prog[Math.floor(bar / (p.bars >= 32 ? 2 : 1)) % 4],
      rest = bar >= breakAt && bar < dropAt,
      fill = (bar + 1) % 8 === 0;
    for (let j = 0; j < 16; j++) {
      let at = off + j / 4 + (j % 2 ? p.swing * 0.0009 : 0);
      if (rest) {
        let u = (bar - breakAt + j / 16) / (dropAt - breakAt);
        if (j % (u > 0.77 ? 1 : u > 0.47 ? 2 : 4) === 0) put(clap, at, p.drums * 0.00125 * u * u);
        continue;
      }
      if (j % 4 === 0 && !(fill && j === 12 && bar < p.bars - 1)) put(kick, at, 0.0079 * p.drums);
      if (j % 8 === 4 && bar >= 1) put(clap, at, p.drums * (techno ? 0.00135 : 0.00215), -0.075);
      if (j % 4 === 2) put(open, at, 0.00195 * p.drums, 0.18);
      else if (j % 2 === 1 && random() < p.density / 100 + 0.16)
        put(closed, at, p.drums * 0.00125, random() - 0.5);
      if ((fill && j >= 13) || (j === accent && bar % 2 === 1)) put(tom, at, p.drums * 0.00136, 0.24);
      if (rhythm.includes(j) && bar !== p.bars - 1) {
        let m = note(d + (j === 15 && bar % 4 === 3 ? 4 : 0));
        put(
          bass(m),
          at,
          p.bass * 0.00455 * (j % 4 === 2 ? 1 : 0.71),
          0,
          rhythm.includes(j + 1) || j % 4 === 3 ? 0.23 : 0.46,
        );
      }
    }
    if (bar % 4 === 0) await progress(42 + Math.round((31 * bar) / p.bars));
  }
  // Filtered noise sweep and release around the drop.
  let z = 0,
    zz = 0;
  for (let i = Math.floor((dropAt - 2) * 4 * unit); i < Math.min(n, (dropAt + 2) * 4 * unit); i++) {
    let b = i / unit - 4 * dropAt,
      a = b < 0 ? (1 + b / 8) ** 3 : Math.exp(-b * 0.65);
    z += (random() - 0.5 - z) * (0.06 + 0.73 * a);
    zz += (z - zz) * 0.08;
    let v = (z - zz) * a * 0.0023 * p.drums;
    left[i] += v;
    right[i] += v * 0.81;
  }
  const buffer = new ArrayBuffer(44 + n * 4),
    v = new DataView(buffer);
  function tag(i, s) {
    for (let j = 0; j < s.length; j++) v.setUint8(i + j, s.charCodeAt(j));
  }
  tag(0, 'RIFF');
  v.setUint32(4, n * 4 + 36, true);
  tag(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  tag(36, 'data');
  v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    let amp = 31800 * Math.min(1, i / 80, (n - i) / (unit * 3));
    v.setInt16(44 + 4 * i, amp * Math.tanh(left[i] * 1.38), true);
    v.setInt16(46 + 4 * i, amp * Math.tanh(right[i] * 1.38), true);
    if (i % 524288 === 0) await progress(75 + Math.floor((i / n) * 24));
  }
  return buffer;
}
