let live = null, quiet = [];
const $ = (s) => document.querySelector(s),
  el = (id) => $('#' + id),
  TAU = 2 * Math.PI;
const paths = {
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  settings:
    'M3 7h6m4 0h8M3 17h10m4 0h4M9 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  exit: 'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6',
  prev: 'M5 5v14M19 5 8 12l11 7Z',
  next: 'M19 5v14M5 5l11 7-11 7Z',
  play: 'M6 4v16l14-8Z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  repeat: 'M16 2l3 3-3 3M19 5H7a4 4 0 0 0-4 4v3m5 10-3-3 3-3m-3 3h12a4 4 0 0 0 4-4v-3',
  mute: 'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
  silent: 'M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m0-6-6 6',
};
function icon(id, key = id) {
  let b = el(id);
  b.querySelector('svg')?.remove();
  b.insertAdjacentHTML(
    'afterbegin',
    '<svg viewBox="0 0 24 24"><path fill="' +
      (['play', 'pause', 'prev', 'next'].includes(key) ? 'currentColor' : 'none') +
      '" d="' +
      paths[key] +
      '"/></svg>',
  );
  b.setAttribute('aria-label', b.title);
}
for (let id in paths) if (el(id)) icon(id);
let colors = ['#5ef7e4', '#b18aff', '#ffb463'],
  visible = [true, true, true],
  meters = ['Graves', 'Medios', 'Agudos'].map((n, i) => {
    let b = document.createElement('button');
    b.className = 'band';
    b.style.setProperty('--c', colors[i]);
    b.innerHTML = n + '<canvas width="120" height="50"></canvas>';
    b.title = 'Mostrar u ocultar órbita de ' + n.toLowerCase();
    b.setAttribute('aria-pressed', true);
    b.onclick = () => {
      visible[i] = !visible[i];
      b.classList.toggle('off', !visible[i]);
      b.setAttribute('aria-pressed', visible[i]);
    };
    el('bands').append(b);
    return b.firstElementChild.getContext('2d');
  });
let tracks = [
    ['Eclipse', 'Melodic House', 124],
    ['Pulsar', 'Techno', 138],
    ['Aurora', 'Deep House', 116],
  ],
  index = 0,
  ctx,
  gain,
  buf,
  node,
  start = 0,
  pos = 0,
  playing = false,
  requested = false,
  loop = true,
  token = 0,
  bpm = 124,
  phase = 0,
  detected = 124,
  bands = [],
  flux = [],
  wave = [],
  noticeTimer;
function notify(t, persist = false) {
  clearTimeout(noticeTimer);
  el('notice').textContent = t;
  el('notice').hidden = !t;
  if (!persist) noticeTimer = setTimeout(() => (el('notice').hidden = true), 4000);
}
function analyze(buffer, known, background = false, keepBands = false) {
  let bands,
    flux,
    wave,
    phase = 0;
  const data = buffer.getChannelData(0),
    sr = buffer.sampleRate,
    step = sr / 200,
    N = Math.ceil(data.length / step);
  let low = 0,
    mid = 0,
    al = 1 - Math.exp((-TAU * 160) / sr),
    am = 1 - Math.exp((-TAU * 3200) / sr);
  bands = [0, 1, 2].map(() => new Float32Array(N));
  wave = new Float32Array(N);
  for (let j = 0; j < N; j++) {
    let a = 0,
      b = 0,
      c = 0,
      p = 0,
      end = Math.min(data.length, Math.floor((j + 1) * step));
    for (let n = Math.floor(j * step); n < end; n++) {
      let x = data[n];
      low += al * (x - low);
      mid += am * (x - mid);
      a += low * low;
      b += (mid - low) ** 2;
      c += (x - mid) ** 2;
      p = Math.max(p, Math.abs(x));
    }
    bands[0][j] = Math.sqrt(a / step);
    bands[1][j] = Math.sqrt(b / step);
    bands[2][j] = Math.sqrt(c / step);
    wave[j] = p;
  }
  flux = bands.map((arr) => {
    let norm = Math.max(0.003, arr.slice().sort()[Math.floor(N * 0.98)]),
      out = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      arr[i] = Math.min(1, arr[i] / norm);
      out[i] = Math.max(0, arr[i] - (arr[i - 4] || 0));
    }
    return out;
  });
  phase = 0;
  if (background) {
    const speed = known || estimate();
    return { ...signature(bands, flux, speed), phase, ...(keepBands ? {bands,flux} : {}) };
  }
  let speed = known || estimate();
  setAnalysis(bands, flux, wave, phase);
  return speed;
  function estimate() {
    let hits = [],
      end = Math.min(N, 200 * 120);
    for (let i = 2; i < end - 2; i++) {
      let v = flux[0][i] + 0.35 * flux[1][i] + 0.16 * flux[2][i];
      if (v > 0.13) {
        let last = hits.at(-1);
        if (last && i - last[0] < 36) {
          if (v > last[1]) hits[hits.length - 1] = [i, v];
        } else hits.push([i, v]);
      }
    }
    if (hits.length < 5) return 120;
    let best = 0,
      rate = 120;
    for (let k = 800; k <= 1800; k++) {
      let x = 0,
        y = 0,
        f = (TAU * k) / 120000;
      for (let [i, v] of hits) {
        x += Math.cos(i * f) * v;
        y += Math.sin(i * f) * v;
      }
      let score = (x * x + y * y) * (k >= 1100 && k <= 1500 ? 1.12 : 1);
      if (score > best) {
        best = score;
        rate = k / 10;
        phase = Math.atan2(y, x) / TAU;
      }
    }
    return rate;
  }
}
function setAnalysis(b, f, w, p) {
  bands = b;
  flux = f;
  wave = w;
  quiet = quietPassages(w);
  phase = p;
}
function setTempo(v) {
  bpm = v;
  drops = findDrops(bands[0], v, wave.length / 200);
  skyEvents = bands.length ? scoreSky(bands, flux, v, drops) : [];
  el('tempo').textContent = v + ' BPM';
  el('bpm').value = v;
  live?.tempo();
}
function time() {
  return playing ? (ctx.currentTime - start) % buf.duration : pos;
}
function stop() {
  live?.stop();
  if (node) {
    pos = time();
    node.onended = null;
    node.stop();
    node.disconnect();
    node = null;
  }
  playing = false;
}
function state() {
  el('play').title = requested ? 'Pausar' : 'Reproducir';
  icon('play', requested ? 'pause' : 'play');
}
function run() {
  if (!buf || !requested) return;
  stop();
  node = ctx.createBufferSource();
  node.buffer = buf;
  node.loop = live?.continuous() || loop;
  node.connect(live?.busA || gain);
  start = ctx.currentTime - pos;
  node.start(0, pos);
  playing = true;
  node.onended = onEnd;
  live?.start();
}
function onEnd() {
  if (live?.nextPhrase()) return;
  live?.stop();
  playing = false;
  node = null;
  pos = 0;
  change(1);
}
async function load(i, autoplay, prepared = null) {
  let id = ++token;
  stop();
  pos = 0;
  buf = null;
  bands = [];
  wave = [];
  requested = autoplay;
  state();
  index = i;
  live?.load();
  selectWorld(i);
  let [title, genre, known, file] = tracks[i];
  el('name').textContent = title;
  el('name').title = title;
  el('source').textContent = tracks[i][6]
    ? 'ESTUDIO ORBITAL'
    : file
      ? 'AUDIO LOCAL'
      : tracks[i][4] >= 9
        ? 'MÚSICA LIBRE · CC BY 4.0'
        : tracks[i][4] >= 3
          ? 'DEMO DE ÓRBITA'
          : 'PISTA DEMO';
  el('genre').textContent = genre;
  el('tempo').textContent = known ? known + ' BPM' : 'Analizando…';
  notify(file ? 'Analizando audio…' : tracks[i][4] >= 9 ? 'Cargando ' + title + '…' : '', true);
  try {
    if (!ctx) {
      ctx = new AudioContext();
      gain = ctx.createGain();
      gain.connect(ctx.destination);
      volume();
    }
    if (autoplay) ctx.resume();
    let raw = prepared
      ? null
      : file
        ? await file.arrayBuffer()
        : await (await fetch(tracks[i][4] + '.mp3')).arrayBuffer();
    if (id !== token) return;
    let decoded = prepared || (await ctx.decodeAudioData(raw));
    if (id !== token) return;
    detected = analyze(decoded, known);
    profiles[i] = file ? musicalDNA(decoded, signature(bands, flux, detected), tracks[i][6]) : presets[tracks[i][4]];
    setTempo(tracks[i][5] || detected);
    buf = decoded;
    el('end').textContent = clock(buf.duration);
    notify('');
    run();
  } catch (e) {
    if (id === token) {
      requested = false;
      state();
      notify('No pude abrir el audio. Probá con un MP3 o WAV.');
      el('tempo').textContent = '— BPM';
    }
  }
}
function change(d) {
  load((index + d + tracks.length) % tracks.length, true);
}
function toggle() {
  ctx?.resume();
  if (!buf && !requested) return load(index, true);
  requested = !requested;
  if (requested) run();
  else stop();
  state();
}
el('play').onclick = toggle;
el('next').onclick = () => change(1);
el('prev').onclick = () => change(-1);
el('repeat').onclick = (e) => {
  loop = !loop;
  if (node && !live?.continuous()) node.loop = loop;
  el('repeat').classList.toggle('on', loop);
  el('repeat').setAttribute('aria-pressed', loop);
};
let saved = 0.72;
function volume() {
  let v = +el('volume').value;
  if (gain) gain.gain.value = v;
  el('mute').title = v ? 'Silenciar' : 'Activar sonido';
  icon('mute', v ? 'mute' : 'silent');
  if (v) saved = v;
}
el('volume').oninput = volume;
el('mute').onclick = () => {
  el('volume').value = +el('volume').value ? 0 : saved;
  volume();
};
el('upload').onclick = () => el('file').click();
function add(files) {
  if (!files.length) return;
  let i = tracks.length;
  for (let f of files) tracks.push(localTrack(f));
  load(i, true);
  catalog(i + 1, tracks.length);
}
el('file').onchange = (e) => {
  add(e.target.files);
  e.target.value = '';
};
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => {
  e.preventDefault();
  let f = e.dataTransfer.files;
  if (f[0]?.name.toLowerCase().endsWith('.orbita')) importWorld(f[0]);
  else if (!shelf.open && !studio.open) add(f);
};
el('settings').onclick = el('tempo').onclick = () => {
  $('article').hidden = true;
  $('aside').hidden = !$('aside').hidden;
};
el('close').onclick = () => ($('aside').hidden = true);
el('auto').onclick = () => {
  tracks[index][5] = null;
  setTempo(detected);
};
el('bpm').onchange = (e) =>
  setTempo((tracks[index][5] = Math.min(240, Math.max(40, +e.target.value || detected))));
function focusMode(v) {
  document.body.classList.toggle('focus', v);
  $('aside').hidden = true;
  if (v) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
}
el('expand').onclick = () => focusMode(true);
el('exit').onclick = () => focusMode(false);
document.onfullscreenchange = () => {
  if (!document.fullscreenElement) document.body.classList.remove('focus');
};

function seek(s) {
  if (!buf) return;
  stop();
  pos = Math.max(0, Math.min(buf.duration - 0.001, s));
  run();
}
let bar = el('wave');
function scrub(e) {
  if (buf) {
    let r = bar.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * buf.duration);
  }
}
bar.onpointerdown = (e) => {
  bar.setPointerCapture(e.pointerId);
  scrub(e);
};
bar.onpointermove = (e) => {
  if (bar.hasPointerCapture(e.pointerId)) scrub(e);
};
window.onkeydown = (e) => {
  if (e.key === 'Escape') {
    focusMode(false);
    return;
  }
  if (e.target?.closest?.('input,select,textarea,dialog,#livePanel') || e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    toggle();
  }
  if (e.key === 'ArrowRight') seek(time() + 5);
  if (e.key === 'ArrowLeft') seek(time() - 5);
};
function clock(t) {
  return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}
function timeline(t) {
  el('now').textContent = clock(t);
  if (!buf) return;
  let w = bar.clientWidth,
    h = bar.clientHeight,
    g = bar.getContext('2d');
  if (bar.width !== w * 2 || bar.height !== h * 2) {
    bar.width = w * 2;
    bar.height = h * 2;
  }
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, w, h);
  let f = t / buf.duration;
  for (let x = 0; x < w; x += 4) {
    let a = 0,
      b = 0;
    for (
      let j = Math.floor((x / w) * wave.length);
      j < Math.min(wave.length, ((x + 4) / w) * wave.length);
      j++
    ) {
      a += wave[j];
      b++;
    }
    let size = 2 + (h - 3) * Math.min(1, (1.45 * a) / (b || 1));
    g.fillStyle = x <= w * f ? '#68f6e0' : '#69748c';
    g.fillRect(x, (h - size) / 2, 2, size);
  }
  g.fillStyle = '#adfff3';
  g.fillRect(w * f, 0, 2, h);
  bar.setAttribute('aria-valuenow', Math.round(100 * f));
}
function signature(bands, flux, bpm) {
  let energy = bands.map((a) => a.reduce((s, v) => s + v, 0) / a.length);
  let accents = flux.map((a) => a.reduce((s, v) => s + Math.max(v - 0.12, 0), 0) / a.length);
  let stamp = 0;
  for (let a of bands)
    for (let i = 0; i < a.length; i += 19) stamp = (Math.imul(stamp, 31) + Math.round(a[i] * 100)) >>> 0;
  return { energy, accents, stamp, bpm };
}
let profiles = [
  {
    energy: [0.3689600123371999, 0.3252736773394702, 0.19835984228386738],
    accents: [0.027812196826829474, 0.027575187249782973, 0.027908464236209247],
    stamp: 3583954247,
    bpm: 124,
  },
  {
    energy: [0.4057183990950562, 0.36521013267611246, 0.23532027905970815],
    accents: [0.031854981902222176, 0.030990271466957642, 0.03006919003549798],
    stamp: 3485884994,
    bpm: 138,
  },
  {
    energy: [0.313646422650384, 0.32378103658830004, 0.20986994440740195],
    accents: [0.027874566424700122, 0.026885233757390554, 0.025404012600985598],
    stamp: 3320090063,
    bpm: 116,
  },
];
async function catalog(begin, end, list = tracks, out = profiles) {
  for (let j = begin; j < end; j++) {
    if (list !== tracks) return;
    if (out[j] || j === index) continue;
    try {
      let file = list[j][3];
      let audio = await ctx.decodeAudioData(await file.arrayBuffer());
      if (file === list[j][3]) out[j] = musicalDNA(audio,analyze(audio,list[j][2],true),list[j][6]);
    } catch {}
  }
}
const sky = el('sky'),
  g = sky.getContext('2d'),
  clamp = (v, l, h) => Math.max(l, Math.min(h, v)),
  sin = Math.sin,
  cos = Math.cos;
Object.assign(paths, {
  rotate: 'M2 12a10 5 0 1 0 20 0c0-2-3-4-6-4.6M2 12l4-4m-4 4h5M12 3v18',
  pan: 'M2 12h20M12 2v20M5 9l-3 3 3 3m14-6 3 3-3 3M9 5l3-3 3 3M9 19l3 3 3-3',
  minus: 'M4 12h16',
  plus: 'M4 12h16M12 4v16',
  home: 'M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
});
for (let key of ['rotate', 'pan', 'minus', 'plus', 'home']) icon(key);
let W,
  H,
  D,
  F,
  X,
  Y,
  portrait,
  wide,
  universe = true,
  panning = false,
  hits = [],
  positions = [],
  distance,
  base,
  target = [0, 0, 0],
  yaw = 0,
  pitch = 0,
  axes = [],
  changed = 0,
  prev = 0,
  stamp = 0,
  activeKeys = new Set(),
  points = new Map(),
  moved = false;
const add3 = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function basis() {
  axes = [
    [cos(yaw), 0, -sin(yaw)],
    [sin(yaw) * sin(pitch), cos(pitch), cos(yaw) * sin(pitch)],
    [sin(yaw) * cos(pitch), -sin(pitch), cos(yaw) * cos(pitch)],
  ];
}
function view(v) {
  let a = add3(v, target, -1);
  return [dot(a, axes[0]), dot(a, axes[1]), dot(a, axes[2]) + distance];
}
function project([x, y, z]) {
  return [X + (x * F) / z, Y + (y * F) / z, z];
}
function size() {
  W = innerWidth;
  H = innerHeight;
  D = Math.min(devicePixelRatio, 2);
  sky.width = W * D;
  sky.height = H * D;
  portrait = W <= 760 && W <= H;
  wide = H <= 550 && !portrait;
  F = Math.max(W, H) * 1.21;
  reset();
}
function layout() {
  let focus = document.body.classList.contains('focus');
  X = W * (universe || portrait || focus ? 0.5 : 0.61);
  Y = H * (focus ? 0.5 : portrait ? (universe ? 0.43 : 0.46) : wide ? 0.46 : 0.424);
  let n = tracks.length,
    cols = portrait ? 2 : Math.max(3, Math.ceil(Math.sqrt(n * 1.6))),
    rows = Math.ceil(n / cols);
  let scale = universe
    ? portrait
      ? Math.min(W * 0.078, (H * 0.43) / (rows * 6.1))
      : Math.min(W / (cols * 7.5), (H * (wide ? 0.083 : 0.105)) / rows)
    : focus
      ? Math.min(W * 0.14, H * 0.197)
      : portrait
        ? Math.min(W * 0.14, H * 0.086)
        : Math.min(W * 0.107, H * 0.145);
  base = F / scale;
  positions = tracks.map((_, j) => {
    if (!universe) return [0, 0, 0];
    if (n === 3) {
      if (portrait)
        return [
          [0, -3.06, -2],
          [-3.12, 2.56, 2.8],
          [3.12, 2.77, 1.4],
        ][j];
      return [
        [0, 0.28, -2],
        [-7.26, -1.03, 2],
        [7.16, 0.89, 1.1],
      ][j];
    }
    let row = Math.floor(j / cols),
      c = j % cols,
      num = Math.min(n - row * cols, cols);
    return [
      (c - (num - 1) / 2) * (portrait ? 6.3 : 7.15),
      (row - (rows - 1) / 2) * (portrait ? 6.1 : 7.4) + 0.35 * sin(j * 2),
      2.2 * sin(j * 1.7),
    ];
  });
}
function reset() {
  F = Math.max(W, H) * 1.21;
  layout();
  target = [0, 0, 0];
  distance = base;
  yaw = pitch = 0;
  basis();
}
function selectWorld(i) {
  if (positions.length !== tracks.length || !universe) reset();
  else if (positions[i]) {
    let [x, y, z] = project(view(positions[i]));
    if (x < 40 || x > W - 40 || y < 70 || y > H * 0.76 || z < 1) target = positions[i].slice();
  }
}
function mode(v) {
  manual();
  universe = v;
  document.body.classList.toggle('universe', v);
  el('universe').setAttribute('aria-pressed', v);
  el('single').setAttribute('aria-pressed', !v);
  $('article').hidden = $('aside').hidden = true;
  reset();
}
function tool(p) {
  panning = p;
  el('pan').setAttribute('aria-pressed', p);
  el('rotate').setAttribute('aria-pressed', !p);
}
el('pan').onclick = () => {
  manual();
  tool(true);
};
el('rotate').onclick = () => {
  manual();
  tool(false);
};
tool(false);
el('guide').onclick = () => {
  $('aside').hidden = true;
  $('article').hidden = !$('article').hidden;
};
el('dismiss').onclick = () => ($('article').hidden = true);
el('universe').onclick = () => mode(true);
el('single').onclick = () => mode(false);
el('home').onclick = () => {
  manual();
  reset();
};
function zoom(f, x = X, y = Y) {
  manual();
  let next = clamp(distance * f, 1.16, base * 5);
  target = add3(
    add3(target, axes[0], ((x - X) * (distance - next)) / F),
    axes[1],
    ((y - Y) * (distance - next)) / F,
  );
  distance = next;
}
el('plus').onclick = () => zoom(0.76);
el('minus').onclick = () => zoom(1 / 0.76);
function pan(dx, dy) {
  target = add3(add3(target, axes[0], (-dx * distance) / F), axes[1], (-dy * distance) / F);
}
sky.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 0.045 : 0.0015), -1, 1)), e.clientX, e.clientY);
};
sky.oncontextmenu = (e) => e.preventDefault();
let origin;
sky.onpointerdown = (e) => {
  $('article').hidden = $('aside').hidden = true;
  sky.setPointerCapture(e.pointerId);
  if (!points.size) {
    moved = false;
    origin = [e.clientX, e.clientY];
  } else moved = true;
  points.set(e.pointerId, [e.clientX, e.clientY]);
};
sky.onpointermove = (e) => {
  let x = e.clientX,
    y = e.clientY,
    p = points.get(e.pointerId);
  if (!p) {
    sky.style.cursor = pick(x, y) ? 'pointer' : 'grab';
    return;
  }
  if (!moved && Math.hypot(x - origin[0], y - origin[1]) < 4) return;
  manual();
  moved = true;
  let dx = x - p[0],
    dy = y - p[1];
  if (points.size > 1) {
    let q = [...points.values()].find((v) => v !== p);
    let span = (a) => Math.max(5, Math.hypot(q[0] - a[0], q[1] - a[1]));
    zoom(span(p) / span([x, y]), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    pan(dx / 2, dy / 2);
  } else if (panning || e.buttons & 6 || e.shiftKey) pan(dx, dy);
  else {
    yaw -= dx * 0.006;
    pitch = clamp(pitch + dy * 0.006, -1.55, 1.55);
    basis();
    changed = performance.now();
  }
  points.set(e.pointerId, [x, y]);
};
function pick(x, y) {
  return hits.findLast(
    (o) => Math.hypot(o.x - x, o.y - y) < o.r || (Math.abs(o.x - x) < o.w && Math.abs(o.label - y) < 20),
  );
}
sky.onpointercancel = (e) => {
  moved = true;
  points.delete(e.pointerId);
};
sky.onpointerup = (e) => {
  points.delete(e.pointerId);
  if (moved || points.size) return;
  if (traveling) {
    toggle();
    return;
  }
  let h = pick(e.clientX, e.clientY);
  if (universe && h) {
    if (h.j === index && requested) mode(false);
    else if (h.j === index) toggle();
    else load(h.j, true);
  } else if (document.body.classList.contains('focus')) toggle();
};
addEventListener('keydown', (e) => {
  if (e.target?.closest?.('input,select,textarea,dialog,#livePanel') || e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
  let key = e.key.toLowerCase();
  if (key === 'r') {
    manual();
    reset();
  }
  if (key === 'v' && !e.repeat) autopilot(!traveling);
  if (key === '+' || key === '=') zoom(0.85);
  if (key === '-') zoom(1 / 0.85);
  if ('wasdqe'.includes(key)) {
    manual();
    activeKeys.add(key);
  }
});
addEventListener('keyup', (e) => activeKeys.delete(e.key.toLowerCase()));
addEventListener('blur', () => activeKeys.clear());
function fly(dt) {
  let delta = (a, b) => Number(activeKeys.has(a)) - Number(activeKeys.has(b));
  for (let [i, k] of [delta('d', 'a'), delta('e', 'q'), delta('w', 's')].entries())
    if (k) target = add3(target, axes[i], k * dt * distance * 0.52);
}
let texture,
  cache = new Map(),
  cloud = new Image();
cloud.onload = () => {
  let c = document.createElement('canvas');
  c.width = c.height = 1024;
  let b = c.getContext('2d');
  b.drawImage(cloud, 0, 0);
  texture = b.getImageData(0, 0, 1024, 1024).data;
  cache.clear();
};
cloud.src = 'clouds.png';
function traits(j) {
  let { stamp: s, energy: e, accents: a, bpm: b } = profiles[j] || presets[j % 3];
  const dna = profiles[j];
  let hue = dna?.hue ?? (current.theme
    ? [[], [281, 13, 39], [153, 191, 97]][current.theme][j % 3] + (s % 12)
    : (204 - (b - 124) * 11.5 + ((s % 31) - 15) + 3600) % 360);
  return {
    s,
    hue,
    color: 'hsl(' + hue + ' 96% 72%)',
    duration: dna?.duration,
    r: dna?.keyName ? 0.74 + 0.46 * dna.energyLevel : clamp(0.31 + e[0] * 1.92, 0.69, 1.24),
    moons: dna?.keyName ? Math.round(dna.complexity * 4) : clamp(Math.round((a[2] - 0.023) * 395), 0, 4),
    rings: clamp(Math.round((a[1] - 0.024) * 440), 0, 5),
    b,
  };
}
function sphere(j, o, r, ms, angle) {
  let n =
    ms - changed < 130
      ? Math.min(traveling ? 256 : 160, Math.ceil(r * 2))
      : clamp(Math.ceil((r * 2 * D) / 32) * 32, 96, 720);
  n = Math.max(4,n);
  if (playing && +el('spin').value) n = Math.min(n, universe ? 192 : 320);
  let key = [o.s, o.hue, n, yaw, pitch, angle].join(),
    entry = cache.get(j);
  if (entry?.key === key) return entry.c;
  let c = entry?.c || document.createElement('canvas');
  if (c.width !== n || c.height !== n) c.width = c.height = n;
  const ca = Math.cos(angle),
    sa = Math.sin(angle);
  let b = c.getContext('2d'),
    pix = entry?.pix.width === n ? entry.pix : b.createImageData(n, n),
    data = pix.data;
  let [A, B, C] = axes,
    seed = o.s % 1024;
  let rgb = [0, 1, 2].map(
    (i) => 0.145 + 0.84 * clamp(Math.abs(((o.hue / 60 + 6 - 2 * i) % 6) - 3) - 1, 0, 1),
  );
  function sample(u, v) {
    return texture ? texture[(((v & 1023) << 10) + (u & 1023)) * 4] / 255 : 0.52;
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let a = ((x + 0.5) / n) * 2 - 1,
        b = ((y + 0.5) / n) * 2 - 1,
        z = 1 - a * a - b * b;
      if (z < 0) continue;
      z = Math.sqrt(z);
      let u = A[0] * a + B[0] * b - C[0] * z,
        v = A[1] * a + B[1] * b - C[1] * z,
        w = A[2] * a + B[2] * b - C[2] * z;
      // Keep the light fixed in world coordinates while rotating the texture in 3D.
      const sun = -0.63 * u - 0.73 * v - 0.17 * w;
      const oldU = u;
      u = ca * oldU - sa * w;
      w = sa * oldU + ca * w;
      let h =
        sample(1500 + u * 346 + seed, 1500 + v * 340) * w * w +
        sample(1500 + w * 350, 1500 + v * 340 + seed) * u * u +
        sample(1500 + u * 340 + seed, 1500 + w * 330) * v * v;
      let l = Math.max(0, sun + 0.13 * (h - 0.5)),
        rim = (1 - z) ** 3;
      let light = (0.105 + 0.91 * l ** 0.67) * (0.32 + h * 1.13) + rim * (0.22 + l);
      let white = 255 * (h ** 4 * l * 0.93 + rim * l * 0.87),
        p = (x + y * n) * 4;
      data[p] = 6 + rgb[0] * light * 255 + white;
      data[p + 1] = 9 + rgb[1] * light * 255 + white;
      data[p + 2] = 20 + rgb[2] * light * 255 + white;
      data[p + 3] = 255;
    }
  b.putImageData(pix, 0, 0);
  cache.set(j, { key, c, pix });
  return c;
}
function glow(x, y, r, color, alpha) {
  let grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'transparent');
  g.globalAlpha = alpha;
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.globalAlpha = 1;
}
function disc(x, y, r, c) {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
let stars = Array.from({ length: 7900 }, () => [
  (Math.random() - 0.5) * 170,
  (Math.random() - 0.5) * 130,
  (Math.random() - 0.5) * 180,
  Math.random(),
]);
let skyEvents = [];
const starDensity = el('starDensity');
function setDensity(value) {
  starDensity.value = value;
  el('densityValue').textContent = starDensity.value + '%';
}
starDensity.oninput = () => setDensity(starDensity.value);
setDensity(starDensity.defaultValue);
const skyLevel = el('skyLevel');
const defaultSky = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 100;
function setSky(value) {
  skyLevel.value = value;
  el('skyValue').textContent = +value ? value + '%' : 'Apagado';
}
skyLevel.oninput = () => setSky(skyLevel.value);
setSky(defaultSky);

function background(t) {
  const intensity = buf ? +skyLevel.value / 100 : 0;
  const pulse = intensity && skyPulse(t, bpm, phase, bands, flux);
  const slow = el('slow').checked;
  const clock = pulse ? pulse.beat * (slow ? 0.5 : 1) : 0;
  // Keep the same positions when changing the number of visible stars.
  const count = Math.round(stars.length * starDensity.value / 100);
  for (let i = 0; i < count; i++) {
    const s = stars[i];
    let v = view(s);
    if (v[2] < 0.5) continue;
    let [x, y, z] = project(v);
    if (x < 0 || x > W || y < 0 || y > H) continue;
    let r = clamp((F / z) * 0.022, 0.34, 2.1) * (0.75 + s[3]);
    let light = 0;
    if (pulse) {
      // Independent groups catch alternating beats and off-beat percussion.
      const cycle = clock / 4 + s[0];
      const shimmer = (0.5 + 0.5 * Math.cos(TAU * cycle)) ** 6;
      const accent = s[3] > 0.64 ? pulse.high : pulse.kick;
      light = Math.min(1, intensity * shimmer * (0.48 * pulse.mid + 1.45 * accent));
      if (s[3] > 0.84 && light > 0.09)
        starFlare(x, y, (2.5 + 5.5 * light) * Math.min(1.4, r + 0.5),
          s[1] > 0 ? '#73dcff' : '#c2a4ff', light);
      r *= 1 + light * 1.45;
    }
    g.globalAlpha = Math.min(1, 0.29 + 0.68 * s[3] + light * 0.62);
    disc(x, y, r, '#d7e8ff');
  }
  g.globalAlpha = 1;
  if (pulse) drawSkyTrails(skyEvents, t, pulse, intensity, slow);
}
function drawWorld(obj, t, ms) {
  let { j, v, x, y, r, o } = obj,
    active = index === j;
  let pulse = active && playing ? Math.exp(-7 * (((t * bpm) / 60 - phase + 1) % 1)) : 0;
  let scale = r*v[2]/F,
    rot = ((+el('tilt').value + (j % 2 ? 32 : 0)) * Math.PI) / 180;
  let paths = [],
    lights = [];
  function make(rad, angle, inc, roll, color, k, alpha, satellite) {
    let co = cos(roll),
      si = sin(roll),
      s = sin(inc),
      c = cos(inc);
    let U = [co, si, 0],
      V = [-si * s, co * s, c];
    U = axes.map((a) => dot(a, U));
    V = axes.map((a) => dot(a, V));
    let count = active && k >= 0 ? (r > 80 ? 490 : 260) : 110,
      arr = [],
      head = 0;
    let period = (60 / bpm) * 2 ** k * (el('slow').checked ? 2 : 1);
    for (let i = 0; i <= count; i++) {
      let f = i / count,
        a = angle - TAU * f,
        dr = 0;
      if (active && k >= 0) {
        let sec = t - f * period,
          at = (sec < 0 && buf ? sec + buf.duration : sec) * 200,
          idx = Math.floor(at),
          frac = at - idx;
        let hit = (flux[k]?.[idx] || 0) * (1 - frac) + (flux[k]?.[idx + 1] || 0) * frac;
        dr =
          hit *
          0.46 *
          +el('peaks').value *
          (0.68 * cos(at * 1.65) + 0.5) *
          Math.min(1, 0.42 + f * 35, (1 - f) * 50);
        if (!i) head = dr;
        if (f > 0.98) dr += head * (1 - (1 - f) * 50);
      }
      const gravity = active && k >= 0 ? 0.065 * vitality * spectrum.kick * (1 + cos(a*2)) : 0;
      let d = (rad + dr - gravity) * scale,
        pt = add3(add3(v, U, d * cos(a)), V, d * sin(a));
      arr.push(pt[2] > 0.15 ? project(pt) : null);
    }
    paths.push({ arr, color, alpha, k });
    if (satellite && arr[0]) lights.push({ p: arr[0], color, k });
  }
  for (let m = 0; m < o.rings; m++)
    make(1.13 + m * 0.045, 0, 0.42, rot, o.color, -1, 0.38 - m * 0.038, false);
  for (let m = 0; m < o.moons; m++)
    make(
      1.28 + m * 0.23,
      2.4 * m + (o.s % 13) + (((t * o.b) / 60) * TAU) / (8 + m * 4),
      0.42,
      rot,
      o.color,
      -1,
      0.17,
      true,
    );
  for (let k = 0; k < 3; k++) {
    if (active && !visible[k]) continue;
    let angle =
      ((((t * (active ? bpm : o.b)) / 60 - (active ? phase : 0)) * TAU) / 2 ** k) *
        (el('slow').checked ? 0.5 : 1) +
      [0.82, 3.55, 6.13][k] +
      (active ? 0 : j);
    make(
      [1.55, 2.18, 2.85][k],
      angle,
      [0.63, 0.54, 0.45][k],
      rot + [0, 0.11, -0.06][k],
      active ? colors[k] : o.color,
      k,
      active ? 0.92 : 0.46,
      true,
    );
  }
  function layer(front) {
    for (let { arr, color, alpha, k } of paths) {
      g.strokeStyle = color;
      g.beginPath();
      for (let i = 1; i < arr.length; i++) {
        let p = arr[i],
          q = arr[i - 1];
        if (!p || !q || p[2] < v[2] !== front) continue;
        g.moveTo(q[0], q[1]);
        g.lineTo(p[0], p[1]);
      }
      g.globalAlpha = alpha;
      g.lineWidth = k < 0 ? 0.85 : active ? 1.37 : 1;
      g.stroke();
      if (active && k >= 0) {
        g.globalAlpha = 0.13;
        g.lineWidth = 4;
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    for (let {
      p: [a, b, z],
      color,
      k,
    } of lights) {
      if (z < v[2] !== front) continue;
      let size = clamp(((F * scale) / z) * 0.054, 2.7, traveling ? 25 : 13) * (k < 0 ? 0.55 : 1);
      glow(a, b, size * 5, color, k < 0 ? 0.35 : 0.77);
      disc(a, b, size, color);
      disc(a - size * 0.13, b - size * 0.15, size * 0.67, '#fff');
    }
  }
  glow(x, y, r * 2.2, o.color, 0.28 + pulse * 0.16);
  if (active) { aura(x,y,r,o,t); belt(x,y,r,o,t,false,rot); }
  layer(false);
  let radius = r * (1 + 0.018 * pulse);
  const spinTempo = active ? bpm : tracks[j]?.[5] || o.b;
  const angle = planetAngle(t, spinTempo, active ? phase : 0, +el('spin').value, el('slow').checked);
  const drift = active && sceneFx ? sceneFx.eclipse * vitality * 0.45 : 0;
  let surface = sphere(j, o, r, ms, angle-drift);
  g.save();
  g.beginPath();
  g.arc(x, y, radius * (1 - 1.7 / surface.width), 0, TAU);
  g.clip();
  g.drawImage(surface, x - radius, y - radius, 2 * radius, 2 * radius);
  if (active) weather(x,y,radius,o,t,angle-drift);
  g.restore();
  if (active) belt(x,y,r,o,t,true,rot);
  layer(true);
  if (universe && !traveling && !live?.mixing() && !live?.recording() && !document.body.classList.contains('focus')) {
    let label = y + r * 1.83 + 14;
    if (
      sceneNow.some(
        (p) => p.j !== j && Math.abs(p.x - x) < p.r + 50 && Math.abs(p.y - label) < p.r + 28,
      ) ||
      label > H * 0.75
    )
      label = y - r * 1.83 - 26;
    let title = tracks[j][0],
      limit = portrait ? 14 : 23;
    if (title.length > limit) title = title.slice(0, limit - 1) + '…';
    g.font = (active ? '600 ' : '500 ') + (portrait ? 14 : 17) + 'px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let width = g.measureText(title).width / 2 + 14;
    g.shadowColor = '#000';
    g.shadowBlur = 6;
    g.fillStyle = active ? '#85ffec' : '#f6f7ff';
    g.fillText(title, x, label);
    if (active) disc(x - width + 3, label, 3, '#68f6e0');
    g.fillStyle = '#c1cce0';
    g.font = '12px monospace';
    g.fillText(
      (tracks[j][4] >= 9 ? 'CC BY · ' : tracks[j][4] >= 3 ? 'Demo · ' : '') +
        (active ? bpm : tracks[j][5] || o.b) +
        ' BPM',
      x,
      label + 20,
    );
    g.shadowBlur = 0;
    hits.push({ j, x, y, label, r: Math.max(24, r * 1.54), w: width });
  } else if (universe && !live?.mixing()) hits.push({ j, x, y, r: Math.max(24, r * 1.54), w: 0 });
}
let sceneNow = [],
  painted = 0;
// Compare sustained low-frequency energy on either side of a possible drop.
function findDrops(low, bpm, duration) {
  if (!low) return [];
  const beat = 60 / bpm,
    acc = new Float64Array(low.length + 1);
  for (let i = 0; i < low.length; i++) acc[i + 1] = acc[i] + low[i] ** 2;
  function mean(a, b) {
    let i = Math.max(0, Math.round(a * 200)),
      j = Math.min(low.length, Math.round(b * 200));
    return (acc[j] - acc[i]) / Math.max(1, j - i);
  }
  let candidates = [];
  for (let t = beat * 6; t < duration - beat * 3; t += 0.04) {
    let before = mean(t - beat * 5, t),
      after = mean(t, t + beat * 3);
    if (after > 0.042 && after > before * 1.85 && mean(t, t + beat * 0.48) > 0.035)
      candidates.push({ t, score: (after - before) * Math.min(1, after / (0.035 + before)) });
  }
  let result = [];
  for (let c of candidates.sort((a, b) => b.score - a.score))
    if (result.every((d) => Math.abs(d - c.t) > beat * 14)) result.push(c.t);
  return result.sort((a, b) => a - b);
}
let traveling = false,
  drops = [],
  flightStart = 0,
  flightFrom = null;
const mix = (a, b, f) => a + (b - a) * f,
  blend = (a, b, f) => a.map((v, i) => mix(v, b[i], f));
function ease(x) {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
}
function autopilot(on) {
  if (on === traveling) return;
  traveling = on;
  el('trip').setAttribute('aria-pressed', on);
  document.body.classList.toggle('travel', on);
  $('article').hidden = $('aside').hidden = true;
  if (on) {
    flightFrom = { eye: add3(target, axes[2], -distance), aim: target.slice(), f: F };
    flightStart = performance.now();
    if (!requested) toggle();
  } else {
    // Keep the current framing when the listener takes the controls.
    flightFrom = null;
  }
}
function manual() {
  autopilot(false);
}
el('trip').onclick = () => autopilot(!traveling);
function flight(t, ms) {
  let beat = (t * bpm) / 60 * 16 / +el("cut").value,
    cycle = Math.floor(beat / 64),
    u = beat % 64;
  let center = positions[index],
    r = traits(index).r * (universe ? 0.95 : 1);
  let rot = ((+el('tilt').value + (index % 2 ? 32 : 0)) * Math.PI) / 180;
  let lateral = [cos(rot), sin(rot), 0],
    down = [-sin(rot), cos(rot), 0];
  function local(x, y, z) {
    return add3(add3(add3(center, lateral, r * x), down, r * y), [0, 0, 1], r * z);
  }
  let normal = Math.max(W, H) * 1.21,
    near = Math.min(W, H) * 0.7;
  let overview = [0, 0, -base],
    origin = [0, 0, 0];
  let neighbor =
    universe && positions.length > 1
      ? (index + 1 + (cycle % (positions.length - 1))) % positions.length
      : index;
  let other = positions[neighbor],
    side = other[0] >= center[0] ? 1 : -1;
  let far = universe ? other : local(1.3, 0, 0);
  // The purple orbit intersects the path at its nearest point, at beat 20.
  let cross = 2.18,
    inc = 0.54;
  let ring = (side, height) => {
    let y = -cross * sin(inc) + height * cos(inc);
    return local(
      side * cos(0.11) - y * sin(0.11),
      side * sin(0.11) + y * cos(0.11),
      -cross * cos(inc) - height * sin(inc),
    );
  };
  let keys = [
    [0, overview, origin, normal],
    [8, local(-2.6, -1, -8), center, near * 1.6],
    [15, ring(-1.6, -2.15), local(0.35, -0.56, 0), near],
    [20, ring(0, 0), local(0.97, -0.36, 0.02), near * 0.81],
    [25, ring(1.55, 1.8), local(0.12, 0.34, 0.15), near],
    [34, local(3.2, 0.4, -6), center, near * 1.5],
    [41, add3(blend(center, far, 0.45), [0, -1.6, -8]), blend(center, far, 0.52), near * 1.64],
    [49, add3(far, [-side * 1.65, -1, -5.2]), far, near * 1.25],
    [55, add3(far, [side * 2, 0.8, -8]), far, near * 1.55],
    [64, overview, origin, normal],
  ];
  let i = keys.findIndex((k) => k[0] > u),
    a = keys[i - 1],
    b = keys[i],
    q = (u - a[0]) / (b[0] - a[0]);
  let f = ease(q);
  // Preserve forward velocity through the ring plane.
  if (a[0] === 20) f = q + q * q - q * q * q;
  if (b[0] === 20) f = q * q * (2 - q);
  let eye = blend(a[1], b[1], f),
    aim = blend(a[2], b[2], f),
    lens = mix(a[3], b[3], f);
  for (let d of drops) {
    let offset = ((t - d) * bpm) / 60;
    if (offset < -6 || offset > 5) continue;
    let weight = ease((offset + 6) / 6) * (1 - ease(offset / 5));
    // Intercept the most forward visible satellite at the return of the bass.
    let best = null;
    for (let k = 2; k >= 0; k--) {
      if (!visible[k]) continue;
      let theta =
        ((((d * bpm) / 60 - phase) * TAU) / 2 ** k) * (el('slow').checked ? 0.5 : 1) +
        [0.82, 3.55, 6.13][k];
      let radius = [1.55, 2.18, 2.85][k],
        angle = [0.63, 0.54, 0.45][k],
        roll = [0, 0.11, -0.06][k];
      let x = radius * cos(theta),
        y = radius * sin(theta) * sin(angle),
        z = radius * sin(theta) * cos(angle);
      let point = local(x * cos(roll) - y * sin(roll), x * sin(roll) + y * cos(roll), z);
      if (!best || z < best.z) best = { z, point };
    }
    if (best) {
      let p = best.point;
      let approach = add3(p, [0, 0, -r * 1.5]);
      if (best.z > -0.3) approach = add3(add3(center, add3(p, center, -1), 1.43), [0, 0, -1.45 * r]);
      eye = blend(eye, approach, weight);
      aim = blend(aim, p, weight);
      lens = mix(lens, near * 1.08, weight);
    }
  }
  [eye,aim,lens] = director(t,center,r,rot,near,eye,aim,lens);
  if (flightFrom) {
    let k = ease((ms - flightStart) / 1450);
    eye = blend(flightFrom.eye, eye, k);
    aim = blend(flightFrom.aim, aim, k);
    lens = mix(flightFrom.f, lens, k);
    if (k >= 1) flightFrom = null;
  }
  let dir = add3(aim, eye, -1);
  target = aim;
  distance = Math.max(0.1, Math.hypot(...dir));
  F = lens;
  yaw = Math.atan2(dir[0], dir[2]);
  pitch = -Math.asin(clamp(dir[1] / distance, -1, 1));
  basis();
  if (playing || flightFrom) changed = ms;
}

function frame(ms) {
  requestAnimationFrame(frame);
  if (!playing && !points.size && !activeKeys.size && ms - painted < 65 && ms - changed > 230) return;
  painted = ms;
  let dt = Math.min(0.08, (ms - prev) / 1000);
  prev = ms;
  if (activeKeys.size) fly(dt);
  const transportTime = time();
  const t = live?.sceneTime(transportTime) ?? transportTime;
  live?.before(transportTime,dt);
  if (traveling && buf) flight(t, ms);
  if (ms - stamp > 50) {
    timeline(transportTime);
    stamp = ms;
    meters.forEach((m, k) => {
      m.clearRect(0, 0, 120, 50);
      m.fillStyle = colors[k];
      for (let i = 0; i < 15; i++) {
        let h = 3 + 42 * (bands[k]?.[Math.floor(transportTime * 200) + i * 3] || 0);
        m.fillRect(i * 8, 25 - h / 2, 4, h);
      }
    });
  }
  g.setTransform(D, 0, 0, D, 0, 0);
  g.clearRect(0, 0, W, H);
  if(live) nebula(t);
  background(t);
  hits = [];
  let scene = (sceneNow = []);
  if (live?.mixing()) { live.drawMix(t); live.paint(t); return; }
  positions.forEach((p, j) => {
    if (!universe && index !== j) return;
    let v = view(p);
    if (v[2] < 0.5) return;
    let [x, y, z] = project(v),
      o = traits(j),
      r = (F / z) * o.r * (universe ? 0.95 : 1);
    if (x < -4 * r || x > W + 4 * r || y < -4 * r || y > H + 4 * r) return;
    if (j===index && vitality) r*=1-0.94*(1-sceneFx.fade)*vitality;
    if(r < 0.6) return;
    scene.push({ j, x, y, v, r, o });
  });
  scene.sort((a, b) => b.v[2] - a.v[2]).forEach((o) => drawWorld(o, t, ms));
  live?.paint(t);
}
addEventListener('resize', size);
new MutationObserver(() => {
  if (lastFocus !== document.body.classList.contains('focus')) {
    lastFocus = !lastFocus;
    reset();
  }
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });
let lastFocus = false;
const presets = [
  ...profiles,
  {
    energy: [0.41978686808225985, 0.2923273553982627, 0.17858041854240256],
    accents: [0.03178924034739098, 0.02896880309474744, 0.03294086780555184],
    stamp: 3566704198,
    bpm: 126,
  },
  {
    energy: [0.359756998717067, 0.2751328119964916, 0.19125386136346365],
    accents: [0.028181274559348383, 0.028074148372187867, 0.03660204697882082],
    stamp: 1010745792,
    bpm: 128,
  },
  {
    energy: [0.34693075120361766, 0.24278738645119327, 0.16784987266288068],
    accents: [0.03379539266221343, 0.02984516280911796, 0.03424363900475587],
    stamp: 2237321859,
    bpm: 125,
  },
  {
    energy: [0.36132640498093876, 0.3821666035621998, 0.21757951395711284],
    accents: [0.027060984635090362, 0.024502516371921683, 0.022955365407746828],
    stamp: 3297918564,
    bpm: 122,
  },
  {
    energy: [0.33866788792332464, 0.3695518628080781, 0.23582073790210947],
    accents: [0.028064795859482246, 0.02589436802063234, 0.022193518523257762],
    stamp: 1574730682,
    bpm: 123,
  },
  {
    energy: [0.35459205647668113, 0.3702581369182644, 0.2076670337377365],
    accents: [0.030958023788919157, 0.02748366526241836, 0.02463795908580038],
    stamp: 2091970655,
    bpm: 120,
  },
  {
    energy: [0.39443677914737485, 0.35270072494848165, 0.2518991069040764],
    accents: [0.04847291904528983, 0.036257421631282746, 0.04067004874381229],
    stamp: 3630294352,
    bpm: 128,
  },
  {
    energy: [0.3244977951575485, 0.3449870311572425, 0.17861727254484325],
    accents: [0.03009617706248383, 0.04326567356872089, 0.04742947667657109],
    stamp: 3218456250,
    bpm: 120,
  },
  {
    energy: [0.2467524428240208, 0.32887718321014564, 0.28817040133579164],
    accents: [0.013557751729755155, 0.011594504705996355, 0.02184684691159934],
    stamp: 2619053207,
    bpm: 150,
  },
  {
    energy: [0.424346088861798, 0.5532576776061301, 0.47396533769989824],
    accents: [0.04445466676559803, 0.018231395580731447, 0.009765057676784967],
    stamp: 3186373588,
    bpm: 75,
  },
  {
    energy: [0.4583384339560869, 0.6016377360249145, 0.5037315137902847],
    accents: [0.061089072431714755, 0.017514877486605768, 0.008209346042619584],
    stamp: 1859932995,
    bpm: 106.67,
  },
  {
    energy: [0.37476948940062327, 0.5463337203148314, 0.40528952931786755],
    accents: [0.04214715391092601, 0.02037113739886201, 0.0041659025688796395],
    stamp: 4203755914,
    bpm: 120,
  },
];
presets.forEach((preset,i)=>{
  Object.assign(preset,libraryDNA[i]);
  preset.complexity=clamp((preset.accents.reduce((s,v)=>s+v,0)-0.045)*8,0,1);
});
const library = [
  ...tracks.map((t, i) => [...t, null, i]),
  ...['Purple Noise', 'Gravity', 'Space Diver', 'Concorde', 'Bloom At Night', 'Look at You'].map(
    (title, i) => [
      title,
      i < 3 ? 'Minimal techno' : 'Progressive house',
      presets[i + 3].bpm,
      null,
      i + 3,
    ],
  ),
];
const worlds = ['Órbita', 'Boris Brejcha', 'Miss Monique'].map((name, theme) => ({
  name,
  theme,
  tracks: library.slice(theme * 3, theme * 3 + 3).map((t) => t.slice()),
}));
let current = worlds[0],
  replacement = null;
tracks = current.tracks;
const shelf = el('shelf');
function remember() {
  current.settings = {
    index,
    tilt: +el('tilt').value,
    peaks: +el('peaks').value,
    bands: [...visible],
    loop,
    slow: el('slow').checked,
    spin: +el('spin').value,
    skyLevel: +skyLevel.value,
    starDensity: +starDensity.value,
    performance: live?.snapshot(),
    universe,
    travel: traveling,
  };
}
function chosen(w, play = false, prepared = null) {
  remember();
  manual();
  current = w;
  tracks = w.tracks;
  cache.clear();
  profiles = tracks.map((t) => (t[3] ? null : presets[t[4]]));
  let s = w.settings || {
    index: 0,
    tilt: [-16, -26, 13][w.theme],
    peaks: [1, 1.35, 0.9][w.theme],
    bands: [true, true, true],
    loop: true,
    slow: false,
    universe: true,
    travel: false,
  };
  el('tilt').value = s.tilt;
  el('peaks').value = s.peaks;
  el('slow').checked = s.slow;
  el('spin').value = s.spin ?? 32;
  setSky(s.skyLevel ?? defaultSky);
  setDensity(s.starDensity ?? starDensity.defaultValue);
  live?.restore(s.performance);
  visible = [...s.bands];
  document.querySelectorAll('.band').forEach((b, i) => {
    b.classList.toggle('off', !visible[i]);
    b.setAttribute('aria-pressed', visible[i]);
  });
  loop = s.loop;
  el('repeat').classList.toggle('on', loop);
  el('repeat').setAttribute('aria-pressed', loop);
  mode(s.universe);
  shelf.close();
  el('collectionName').textContent = w.name;
  load(s.index, play || s.travel, prepared);
  if (s.travel) autopilot(true);
  catalog(0, tracks.length);
}
function labelTrack(t) {
  return t[6]
    ? 'Creación'
    : t[4] >= 9
      ? 'CC BY 4.0'
      : t[3]
        ? 'Local'
        : t[4] >= 3
          ? 'Demo de Órbita'
          : 'Demo';
}
function fillShelf() {
  el('worldName').value = current.name;
  el('choices').replaceChildren();
  el('songs').replaceChildren();
  for (let w of worlds) {
    let b = document.createElement('button'),
      orb = document.createElement('i'),
      name = document.createElement('b');
    orb.style.setProperty('--t', ['#68cbff', '#ff805c', '#59edaa'][w.theme]);
    name.textContent = w.name;
    b.append(orb, name);
    b.setAttribute('aria-pressed', w === current);
    b.onclick = () => {
      if (w === current) shelf.close();
      else chosen(w, requested);
    };
    el('choices').append(b);
  }
  let theme = current.theme;
  el('artist').hidden = !theme;
  el('artist').href =
    theme === 1
      ? 'https://music.apple.com/us/artist/boris-brejcha/202970860'
      : 'https://music.apple.com/us/artist/miss-monique/401265174';
  el('explain').textContent = theme
    ? 'Colección no oficial. Los títulos son referencias. Las demos son instrumentales de Órbita. Vinculá tus archivos para escuchar las grabaciones que tengas.'
    : 'Podés cambiar el audio de cada planeta o crear otro universo con tus canciones.';
  tracks.forEach((t, i) => {
    let row = document.createElement('div'),
      name = document.createElement('span'),
      link = document.createElement('button');
    row.className = 'song';
    name.textContent = t[0] + ' · ' + labelTrack(t);
    name.title = t[3]?.name || t[0];
    link.textContent = t[3] ? 'Cambiar' : 'Vincular audio';
    link.onclick = () => {
      replacement = { w: current, i };
      el('replaceAudio').click();
    };
    row.append(name, link);
    el('songs').append(row);
  });
}
el('collection').onclick = () => {
  el('status').textContent = '';
  fillShelf();
  shelf.showModal();
};
el('done').onclick = () => shelf.close();
shelf.onclick = (e) => {
  if (e.target === shelf) {
    let r = shelf.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      shelf.close();
  }
};
shelf.addEventListener('keydown', (e) => e.stopPropagation());
el('worldName').oninput = (e) => {
  let n = e.target.value.trim();
  if (!n) return;
  current.name = n;
  el('collectionName').textContent = n;
  $('#choices [aria-pressed=true] b').textContent = n;
};
el('worldName').onblur = (e) => (e.target.value = current.name);
el('exportWorld').onclick = () => {
  try {
    remember();
    let blob = packWorld(current),
      url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = current.name.replace(/[^a-zA-Z0-9áéíóúñüÁÉÍÓÚÑÜÓ_-]+/g, '-') + '.orbita';
    shelf.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    el('status').textContent =
      'Archivo preparado · ' +
      a.download +
      ' · ' +
      (blob.size < 1024 ? blob.size + ' B' : (blob.size / 1048576).toFixed(2) + ' MB');
  } catch (e) {
    el('status').textContent = 'No se pudo exportar el universo.';
  }
};
el('importWorld').onclick = () => el('incoming').click();
async function importWorld(file) {
  if (!file) return;
  try {
    let w = await unpackWorld(file, library);
    worlds.push(w);
    chosen(w);
  } catch {
    let msg = 'No pude abrir el universo. Usá un archivo .orbita válido.';
    if (shelf.open) el('status').textContent = msg;
    else notify(msg);
  }
}
el('incoming').onchange = (e) => {
  importWorld(e.target.files[0]);
  e.target.value = '';
};
el('newWorld').onclick = () => el('createAudio').click();
function localTrack(f) {
  return [
    f.name.replace(/\.[^.]+$/, ''),
    f.name.split('.').pop().toUpperCase().slice(0, 32),
    0,
    f,
    null,
  ];
}
el('createAudio').onchange = (e) => {
  let list = Array.from(e.target.files, localTrack);
  e.target.value = '';
  if (!list.length) return;
  let w = { name: 'Mi universo ' + (worlds.length - 2), theme: 0, tracks: list };
  worlds.push(w);
  chosen(w, true);
};
el('replaceAudio').onchange = async (e) => {
  let f = e.target.files[0],
    { w, i } = replacement;
  e.target.value = '';
  if (!f) return;
  try {
    await ctx.resume();
    let decoded = await ctx.decodeAudioData(await f.arrayBuffer());
    if (current !== w) return;
    let t = localTrack(f);
    if (w.theme) t[0] = tracks[i][0];
    tracks[i] = t;
    profiles[i] = musicalDNA(decoded,analyze(decoded,0,true));
    cache.delete(i);
    shelf.close();
    load(i, true);
  } catch {
    el('status').textContent = 'No pude abrir el audio. Probá con MP3 o WAV.';
  }
};

size();
mode(true);
load(0, false);
// Wait for studio and Live to finish wiring the audio and visual state.
document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(frame), { once: true });
const localView = el('localView'),
  choice = el('planetChoice');
const planetSlugs = library.slice(3).map((t, j) => {
  const slug = t[0].toLowerCase().replaceAll(' ', '-');
  choice.add(new Option(worlds[1 + Math.floor(j / 3)].name + ' · ' + t[0], slug));
  return slug;
});
const entry = new URLSearchParams(location.search).get('orbita');
if (entry) {
  choice.value = planetSlugs.includes(entry) ? entry : 'local';
  localView.showModal();
}
localView.onkeydown = (e) => e.stopPropagation();
el('leaveLocal').onclick = () => localView.close();
el('pickLocal').onclick = () => {
  ctx.resume();
  el('localInput').click();
};
el('localInput').onchange = async (e) => {
  let file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let j = planetSlugs.indexOf(choice.value),
    button = el('pickLocal'),
    msg = el('localStatus');
  button.disabled = true;
  choice.disabled = true;
  msg.textContent = 'Analizando el audio…';
  try {
    let decoded = await ctx.decodeAudioData(await file.arrayBuffer());
    if (!localView.open) return;
    let track = localTrack(file),
      w;
    if (j < 0) {
      w = { name: 'Mi universo', theme: 0, tracks: [track] };
      worlds.push(w);
    } else {
      w = worlds[1 + Math.floor(j / 3)];
      w.tracks[j % 3] = track;
    }
    w.settings = {
      index: j < 0 ? 0 : j % 3,
      universe: false,
      travel: false,
      tilt: [-16, -26, 13][w.theme],
      peaks: 1,
      bands: [true, true, true],
      slow: false,
      loop: true,
    };
    localView.close();
    chosen(w, true, decoded);
  } catch {
    msg.textContent = 'No se pudo abrir el archivo. Probá con un MP3 o WAV.';
  } finally {
    button.disabled = false;
    choice.disabled = false;
  }
};
