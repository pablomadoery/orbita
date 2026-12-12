const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dist = path.resolve(__dirname, '../dist');
const read = (name) => fs.readFileSync(path.join(dist, name), 'utf8');
const context = vm.createContext({
  Blob,
  Math,
  File,
  TextEncoder,
  TextDecoder,
  setTimeout,
});
for (const f of ['archive.js', 'composer.js', 'rotation.js', 'celestial.js'])
  vm.runInContext(read(f), context);

test('Cargan los scripts y los recursos desde una subcarpeta', () => {
  const html = read('index.html');
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (url.startsWith('https://') || url.startsWith('#')) continue;
    assert.ok(!url.startsWith('/'), url);
    assert.ok(fs.existsSync(path.join(dist, url.split('?')[0])), url);
  }
  for (const f of fs.readdirSync(dist).filter((f) => f.endsWith('.js')))
    new vm.Script(read(f), { filename: f });
  for (const f of [
    'space.webp',
    'clouds.png',
    'planet.webp',
    'creditos.txt',
    ...Array.from({ length: 15 }, (_, i) => i + '.mp3'),
  ]) {
    assert.ok(fs.statSync(path.join(dist, f)).size > 1000, f);
  }
});
const params = {
  seed: 137,
  bpm: 128,
  key: 3,
  bars: 16,
  melody: 82,
  bass: 84,
  tone: 75,
  drums: 88,
  density: 50,
  swing: 8,
};
const render = async (p) => Buffer.from(await context.compose(p));
test('Tres estilos, WAV estéreo y generación reproducible', async () => {
  let prev;
  for (const style of [0, 1, 2]) {
    const p = { ...params, style },
      audio = await render(p);
    assert.equal(audio.subarray(0, 4).toString(), 'RIFF');
    assert.equal(audio.readUInt16LE(22), 2);
    assert.equal(audio.length, 44 + 32000 * 4 * 30);
    assert.ok(audio.subarray(44).some((b) => b));
    assert.ok(audio.equals(await render(p)));
    assert.ok(!audio.equals(await render({ ...p, seed: 200 })));
    if (prev) assert.ok(!audio.equals(prev));
    prev = audio;
  }
});
test('Exportar e importar conserva el audio y los ajustes, y detecta truncamientos', async () => {
  const p = { ...params, style: 2 },
    audio = await render(p);
  const track = [
    'Test',
    'Melodic techno',
    128,
    new File([audio], 'test.wav', { type: 'audio/wav' }),
    null,
    null,
    p,
  ];
  const settings = {
    index: 0,
    tilt: 2,
    peaks: 1,
    bands: [true, true, true],
    loop: true,
    slow: false,
    spin: 16,
    skyLevel: 85,
    starDensity: 0,
    travel: false,
    universe: true,
  };
  const blob = context.packWorld({
    name: 'Prueba',
    tracks: [track],
    theme: 0,
    settings,
  });
  const w = await context.unpackWorld(blob, []);
  assert.ok(audio.equals(Buffer.from(await w.tracks[0][3].arrayBuffer())));
  assert.deepEqual({ ...w.tracks[0][6] }, p);
  assert.deepEqual(JSON.parse(JSON.stringify(w.settings)), settings);
  await assert.rejects(context.unpackWorld(blob.slice(0, -1), []));
});
test('El giro sigue el tempo, acentúa el beat y admite media velocidad', () => {
  const angle = context.planetAngle;
  const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-9);
  for (const n of [8, 16, 32, 64]) {
    for (const bpm of [100, 120, 137]) {
      const t = n * 60 / bpm;
      close(angle(t, bpm, 0, n), 2 * Math.PI);
      close(angle(t, bpm, 0, n, true), Math.PI);
      close(angle(t + 15 / bpm, bpm, 0.25, n), 2 * Math.PI);
    }
  }
  const a = t => angle(t, 120, 0, 32);
  assert.ok(a(0.05) - a(0) > a(0.3) - a(0.25));
  assert.equal(angle(8, 120, 0, 0), 0);
});

test('Cielo musical: silencio, agudos, graves y lluvia durante un drop', () => {
  const channels = () => [0, 1, 2].map(() => new Float32Array(3200));
  const bands = channels(), flux = channels();
  const score = drops => context.scoreSky(bands, flux, 120, drops);
  assert.equal(score([]).length, 0);
  flux[2][80] = 0.9;
  bands[0][250] = flux[0][250] = 1;
  const events = score([]);
  assert.equal(events.length, 2);
  assert.equal(events[0].time, 0.4);
  assert.equal(events[0].rock, false);
  assert.equal(events[1].time, 1.25);
  assert.equal(events[1].rock, true);
  const burst = score([10]).filter(e => e.burst);
  assert.equal(burst.length, 4);
  assert.equal(burst[0].time, 10);
  assert.equal(burst[3].time, 10.75);
  assert.deepEqual(score([10]), score([10]));
  assert.ok(context.skyPulse(0.4, 120, 0, bands, flux).high > 0.8);
  assert.equal(context.skyPulse(0.8, 120, 0, bands, flux).high, 0);
  assert.equal(context.skyPulse(16, 120, 0, bands, flux).kick, 0);
});
