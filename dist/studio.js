const studio = el('studio'),
  styles = ['Techno', 'Progressive house', 'Melodic techno'];
const CC = 'https://creativecommons.org/licenses/by/4.0/';
const freeTracks = [
  'EDM Detection Mode',
  'Electrodoodle',
  'Cipher',
  'Electric Dreams',
  'Twilight Echo',
  'Neon',
].map((title, i) => ({
  title,
  artist: i < 3 ? 'Kevin MacLeod' : 'Scott Buckley',
  id: i + 9,
  duration: ['6:06', '2:46', '3:51', '4:52', '4:47', '4:19'][i],
  bpm: [128, 120, 150, 75, 106.67, 120][i],
  source:
    i < 3
      ? 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN' +
        ['1500026', '1200079', '1100844'][i]
      : 'https://www.scottbuckley.com.au/library/' + title.toLowerCase().replaceAll(' ', '-') + '/',
}));
let albums = [];
function setupMusic() {
  for (let a of freeTracks) library.push([a.title, a.artist, a.bpm, null, a.id]);
  for (let i = 0; i < 2; i++) {
    let artist = freeTracks[3 * i].artist;
    let w = {
      theme: 0,
      name: artist,
      tracks: library.slice(9 + 3 * i, 12 + 3 * i).map((t) => t.slice()),
    };
    albums.push(w);
    worlds.splice(1 + i, 0, w);
    let box = document.createElement('div');
    box.className = 'album';
    box.style.setProperty('--t', i ? '#b78aff' : '#51e6e8');
    box.innerHTML =
      '<div class="albumHead"><i></i><div><b>' +
      artist +
      '</b><span>' +
      (i ? 'Synthwave' : 'Electrónica') +
      ' · CC BY 4.0</span></div><button>Ver universo</button></div>';
    box.querySelector('button').onclick = () => openAlbum(i, 0, true);
    freeTracks.slice(i * 3, i * 3 + 3).forEach((a, j) => {
      let row = document.createElement('div');
      row.className = 'trackLine';
      row.innerHTML =
        '<button><svg viewBox="0 0 24 24"><path d="M6 4v16l14-8Z"/></svg><span><b>' +
        a.title +
        '</b><small>' +
        a.duration +
        ' · ' +
        a.bpm +
        ' BPM</small></span></button><a href="' +
        a.source +
        '" target="_blank" rel="noopener">Fuente</a>';
      row.firstChild.onclick = () => openAlbum(i, j, false);
      row.append(downloadLink(a.id + '.mp3', a.artist + ' - ' + a.title + '.mp3', 'MP3'));
      box.append(row);
    });
    el('albums').append(box);
  }
}
function downloadLink(url, name, format) {
  let a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.title = 'Descargar ' + name;
  a.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>' + format;
  return a;
}
function startAt(w, i, all) {
  let s = {
    index: i,
    tilt: -16,
    peaks: 1,
    bands: [true, true, true],
    loop: !all,
    slow: false,
    universe: all,
    travel: false,
  };
  studio.close();
  if (current === w) {
    mode(all);
    loop = s.loop;
    el('repeat').classList.toggle('on', loop);
    el('repeat').setAttribute('aria-pressed', loop);
    load(i, true);
  } else {
    w.settings = { ...w.settings, index: i, loop: !all, universe: all, travel: false, bands: w.settings?.bands || s.bands, tilt: w.settings?.tilt ?? s.tilt, peaks: w.settings?.peaks ?? 1, slow: w.settings?.slow ?? false };
    chosen(w, true);
  }
}
function openAlbum(a, i, all) {
  let w = albums[a];
  // Always offer the complete credited collection even after changing a local copy.
  if (w.tracks.length !== 3 || w.tracks.some((t, j) => t[4] !== 9 + a * 3 + j)) {
    w = {
      theme: 0,
      name: freeTracks[a * 3].artist,
      tracks: library.slice(9 + a * 3, 12 + a * 3).map((t) => t.slice()),
    };
    worlds.push(w);
    albums[a] = w;
  }
  startAt(w, i, all);
}
function tabs(create) {
  el('browsePane').hidden = create;
  el('makePane').hidden = !create;
  el('browseTab').setAttribute('aria-pressed', !create);
  el('createTab').setAttribute('aria-pressed', create);
  studio.scrollTop = 0;
}
function showStudio(create) {
  shelf.close();
  $('article').hidden = $('aside').hidden = true;
  tabs(create);
  listMade();
  studio.showModal();
}
el('browse').onclick = () => showStudio(false);
el('create').onclick = () => showStudio(true);
el('browseTab').onclick = () => tabs(false);
el('createTab').onclick = () => tabs(true);
el('studioClose').onclick = () => studio.close();
studio.onkeydown = (e) => e.stopPropagation();
el('shelfUpload').onclick = () => {
  shelf.close();
  el('file').click();
};
const fields = ['bpm', 'bass', 'drums', 'melody', 'tone', 'density', 'swing'],
  labels = ['Tempo', 'Bajo', 'Percusión', 'Melodía', 'Brillo', 'Densidad', 'Swing'];
const presetsByGenre = [
  [136, 88, 92, 45, 72, 48, 5],
  [124, 79, 76, 83, 54, 39, 28],
  [128, 84, 83, 80, 78, 67, 10],
];
const keys = ['Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'Si♭', 'Si', 'Do', 'Do♯', 'Re', 'Mi♭', 'Mi'];
keys.forEach((k, i) => el('keynote').add(new Option(k + ' menor', i)));
fields.forEach((f, i) => {
  let label = document.createElement('label');
  label.innerHTML =
    labels[i] +
    '<output id="val' +
    f +
    '"></output><input type="range" id="synth' +
    f +
    '" min="' +
    (i ? 0 : 90) +
    '" max="' +
    (i ? 100 : 160) +
    '">';
  el('knobs').append(label);
});
let style = 0,
  serial = 1,
  worker = null,
  created = null,
  links = [];
const genres = Array.from(el('genres').children);
function duration() {
  fields.forEach((f, i) => (el('val' + f).textContent = el('synth' + f).value + (i ? '%' : ' BPM')));
  let secs = (+el('bars').value * 240) / +el('synthbpm').value;
  el('lengthInfo').textContent =
    clock(Math.round(secs)) + ' · Estéreo · WAV ' + ((secs * 128000) / 1048576).toFixed(1) + ' MB';
}
function genre(i) {
  style = i;
  genres.forEach((b, j) => b.setAttribute('aria-pressed', j === i));
  fields.forEach((f, j) => (el('synth' + f).value = presetsByGenre[i][j]));
  el('keynote').value = [0, 4, 9][i];
  duration();
}
function settings() {
  let p = { style, seed: +el('seed').value, key: +el('keynote').value, bars: +el('bars').value };
  for (let f of fields) p[f] = +el('synth' + f).value;
  return p;
}
function recipe(p, title) {
  genre(p.style);
  el('seed').value = p.seed;
  el('keynote').value = p.key;
  el('bars').value = p.bars;
  for (let f of fields) el('synth' + f).value = p[f];
  el('songName').value = title;
  duration();
  tabs(true);
}
genres.forEach((b, i) => (b.onclick = () => genre(i)));
el('makePane').oninput = duration;
el('dice').onclick = () => (el('seed').value = 1 + Math.floor(Math.random() * 999999));
function listMade() {
  links.forEach((u) => URL.revokeObjectURL(u));
  links = [];
  const container = el('madeList');
  container.replaceChildren();
  el('myTracks').hidden = true;
  for (let w of worlds)
    w.tracks.forEach((t, i) => {
      if (!t[6] || !t[3]) return;
      el('myTracks').hidden = false;
      let row = document.createElement('div');
      row.className = 'trackLine';
      row.innerHTML =
        '<button><svg viewBox="0 0 24 24"><path d="M6 4v16l14-8Z"/></svg><span><b></b><small></small></span></button><button>Reutilizar</button>';
      row.querySelector('b').textContent = t[0];
      row.querySelector('small').textContent = styles[t[6].style] + ' · ' + t[6].bpm + ' BPM';
      row.firstChild.onclick = () => startAt(w, i, false);
      row.lastChild.onclick = () => recipe(t[6], t[0] + ' II');
      let url = URL.createObjectURL(t[3]);
      links.push(url);
      row.append(downloadLink(url, t[3].name, 'WAV'));
      container.prepend(row);
    });
}
function finishRender() {
  worker = null;
  el('renderProgress').hidden = true;
  el('renderMusic').disabled = false;
  el('renderMusic').textContent = 'Generar y escuchar';
}
studio.addEventListener('close', () => {
  if (worker) {
    finishRender();
    el('studioMessage').textContent = 'Generación cancelada.';
  }
});
el('makePane').onsubmit = async (e) => {
  e.preventDefault();
  if (worker) return;
  let p = settings(),
    title = el('songName').value.trim(),
    msg = el('studioMessage');
  if (!title) {
    msg.textContent = 'Escribí un nombre para la pista.';
    return;
  }
  if (!p.drums && !p.melody && !p.bass) {
    msg.textContent = 'Subí el volumen de al menos un instrumento.';
    return;
  }
  ctx.resume();
  let progress = el('renderProgress');
  progress.hidden = false;
  progress.value = 1;
  el('renderMusic').disabled = true;
  el('renderMusic').textContent = 'Componiendo…';
  msg.textContent = 'Sintetizando en este dispositivo. Cerrá el panel para cancelar.';
  function fail() {
    finishRender();
    msg.textContent = 'No se pudo generar la pista. Probá con menos compases.';
  }
  try {
    let task = (worker = {});
    let wav = await compose(p, async (value) => {
      if (task !== worker) throw Error('cancel');
      progress.value = value;
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    if (worker !== task) return;
    const file = new File([wav], title.replace(/[^a-z0-9áéíóúñü -]/gi, '_') + '.wav', {
      type: 'audio/wav',
    });
    let t = [title, styles[p.style], p.bpm, file, null, null, p];
    if (!created) {
      created = { name: 'Mis creaciones', theme: 0, tracks: [] };
      worlds.splice(1, 0, created);
    }
    created.tracks.push(t);
    finishRender();
    el('songName').value = 'Vector ' + String(++serial).padStart(2, '0');
    el('dice').click();
    msg.textContent =
      'Descargá la pista en Mis creaciones o reutilizá sus parámetros para otra versión.';
    startAt(created, created.tracks.length - 1, false);
  } catch (e) {
    if (e.message !== 'cancel') fail();
  }
};
setupMusic();
genre(0);
if (location.hash === '#biblioteca' || location.hash === '#crear')
  showStudio(location.hash === '#crear');
