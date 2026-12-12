// ORBITA01 | uint32 big-endian metadata length | UTF-8 JSON | concatenated audio.
const enc = new TextEncoder(),
  dec = new TextDecoder();
function packWorld(w) {
  const files = [],
    items = w.tracks.map(([title, genre, tempo, file, demo, override, recipe]) => {
      if (file) files.push(file);
      return {
        title,
        genre,
        recipe: recipe || null,
        demo: file ? null : demo,
        override: override || null,
        size: file?.size || 0,
        filename: file?.name || '',
        type: file?.type || '',
      };
    });
  const meta = enc.encode(
    JSON.stringify({ version: 1, name: w.name, theme: w.theme, items, settings: w.settings }),
  );
  if (meta.length > 4e6) throw Error('Demasiadas pistas para exportar.');
  const header = new Uint8Array(12);
  header.set(enc.encode('ORBITA01'));
  new DataView(header.buffer).setUint32(8, meta.length);
  return new Blob([header, meta, ...files], { type: 'application/octet-stream' });
}
async function unpackWorld(blob, library) {
  const check = (v) => {
    if (!v) throw Error('Archivo .orbita incompleto o incompatible.');
  };
  let header = await blob.slice(0, 12).arrayBuffer();
  check(header.byteLength === 12 && dec.decode(header.slice(0, 8)) === 'ORBITA01');
  let len = new DataView(header).getUint32(8),
    at = 12 + len;
  check(len <= 4e6 && at <= blob.size);
  let w = JSON.parse(await blob.slice(12, at).text());
  let valid = (s, n) => typeof s === 'string' && s.length <= n,
    range = (n, a, b) => Number.isFinite(n) && n >= a && n <= b;
  check(
    w?.version === 1 &&
      valid(w.name, 80) &&
      w.name.trim() &&
      [0, 1, 2].includes(w.theme) &&
      Array.isArray(w.items) &&
      w.items.length &&
      w.items.length <= 10000,
  );
  let s = w.settings;
  check(
    s &&
      Number.isInteger(s.index) &&
      range(s.index, 0, w.items.length - 1) &&
      range(s.tilt, -45, 45) &&
      (s.spin === undefined || [0, 8, 16, 32, 64].includes(s.spin)) &&
      (s.starDensity === undefined || range(s.starDensity, 0, 100)) &&
      (s.skyLevel === undefined || range(s.skyLevel, 0, 150)) &&
      range(s.peaks, 0, 2) &&
      Array.isArray(s.bands) &&
      s.bands.length === 3 &&
      s.bands.every((x) => typeof x === 'boolean') &&
      ['loop', 'slow', 'universe', 'travel'].every((k) => typeof s[k] === 'boolean'),
  );
  const liveSettings=s.performance;
  if (liveSettings !== undefined) {
    const v=liveSettings;
    const point=a=>Array.isArray(a)&&a.length===3&&a.every(n=>range(n,-1e6,1e6));
    check(v && range(v.life,0,100) && [0,1,2,3].includes(v.film) &&
      [0,1,2,3,4].includes(v.route) && [8,16,32].includes(v.cut) &&
      range(v.volume,0,100) && typeof v.enabled==='boolean' &&
      Array.isArray(v.pattern)&&v.pattern.length===3&&v.pattern.every(row=>
        Array.isArray(row)&&row.length===16&&row.every(n=>typeof n==='boolean')) &&
      Array.isArray(v.shots)&&v.shots.length<=16&&v.shots.every(p=>
        p && point(p.eye)&&point(p.aim)&&range(p.f,0.01,1e6)));
  }
  let tracks = w.items.map((t) => {
    check(
      t &&
        valid(t.title, 1024) &&
        valid(t.genre, 256) &&
        (t.override === null || range(t.override, 40, 240)),
    );
    if (t.demo !== null) {
      check(Number.isInteger(t.demo) && library[t.demo] && t.size === 0);
      return [...library[t.demo], t.override];
    }
    check(
      Number.isSafeInteger(t.size) &&
        t.size > 0 &&
        at + t.size <= blob.size &&
        valid(t.filename, 1024) &&
        valid(t.type, 256),
    );
    let file = new File([blob.slice(at, at + t.size)], t.filename, { type: t.type });
    at += t.size;
    let r = t.recipe;
    if (r) {
      check(
        [0, 1, 2].includes(r.style) &&
          [16, 32, 64, 96].includes(r.bars) &&
          Number.isInteger(r.seed) &&
          range(r.seed, 1, 999999) &&
          Number.isInteger(r.key) &&
          range(r.key, 0, 11) &&
          range(r.bpm, 90, 160) &&
          ['bass', 'drums', 'melody', 'tone', 'density', 'swing'].every((k) => range(r[k], 0, 100)),
      );
    }
    return [t.title, t.genre, r?.bpm || 0, file, null, t.override, r || null];
  });
  check(at === blob.size);
  return { name: w.name, theme: w.theme, tracks, settings: s };
}
