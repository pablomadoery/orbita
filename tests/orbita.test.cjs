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
for (const f of ['archive.js', 'composer.js', 'rotation.js', 'celestial.js','music.js'])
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
    performance: {life:65,film:1,route:4,cut:8,volume:50,enabled:true,pattern:Array.from({length:3},()=>Array(16).fill(false)),shots:[{eye:[0,1,4],aim:[0,0,0],f:500}]},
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

test('El ADN es reproducible y distingue energía y tonalidad generada',()=>{
  const audio=amp=>({duration:1,sampleRate:8000,getChannelData:()=>Float32Array.from({length:8000},(_,i)=>amp*Math.sin(2*Math.PI*440*i/8000))});
  const profile={accents:[0.01,0.03,0.03],stamp:55};
  const one=context.musicalDNA(audio(0.2),profile);
  assert.deepEqual(one,context.musicalDNA(audio(0.2),profile));
  assert.ok(one.energyLevel < context.musicalDNA(audio(0.6),profile).energyLevel);
  assert.equal(context.musicalDNA(audio(0.2),profile,{key:4}).keyName,'La menor');
  assert.equal(context.musicalDNA(audio(0),profile).keyName,'Sin tono');
});
test('La mezcla conserva potencia y sincroniza la pista B',()=>{
  for(const x of [0,0.25,0.5,0.75,1]){
    const m=context.mixRates(120,150,x,true);
    assert.ok(Math.abs(m.a**2+m.b**2-1)<1e-10);
    assert.equal(m.rate,0.8);
  }
  assert.equal(context.mixRates(120,150,0,false).rate,1);
  assert.ok(Math.abs(context.phaseOffset(10,0.8,0,0,150,200)-8)<1e-6);
  assert.ok(context.phaseOffset(0,1,0.5,0,120,60)>59);
});
test('El patrón orbital ocupa un compás y cambia al editar pasos',()=>{
  const pattern=Array.from({length:3},()=>Array(16).fill(false));
  const render=()=>context.orbitalBar(pattern,120,8000);
  assert.equal(render().length,16000);
  assert.ok(render().every(v=>v===0));
  pattern[0][0]=true;
  const beat=render();
  assert.ok(beat.some(v=>v>0.1));
  pattern[2][12]=true;
  assert.ok(render().some((v,i)=>v!==beat[i]));
});
test('Los eventos de cámara y planeta siguen el tiempo de audio',()=>{
  const scene=t=>context.skyScene(t,60,120,[20],{mid:0.4,kick:0.1,high:0.1});
  assert.equal(scene(0).fade,0);
  assert.equal(scene(18).eclipse,1);
  assert.equal(scene(20).blast,1);
  assert.equal(scene(24).blast,0);
  assert.ok(scene(59).ending);
  assert.equal(scene(60).fade,0);
});
test('Todos los scripts clásicos conviven y no hay identificadores duplicados',()=>{
  const html=read('index.html');
  const ids=Array.from(html.matchAll(/ id="([^"]+)"/g),m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  new vm.Script(Array.from(html.matchAll(/<script src="([^"?]+)/g),m=>read(m[1])).join('\n'));
});
test('El silencio congela la escena sin confundir pausas cortas entre golpes',()=>{
  const audio=new Float32Array(200).fill(0.4);
  audio.fill(0,0,49);
  audio.fill(0,60,150);
  const hold=context.quietPassages(audio);
  assert.equal(hold[30],0);
  assert.equal(hold[133],61);
  assert.equal(hold[150],0);
});
