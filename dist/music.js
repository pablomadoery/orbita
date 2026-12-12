// Pitch-class energy from overlapping notes in multiple excerpts, independent of track title.
function musicalDNA(buffer, profile, recipe) {
  const samples = buffer.getChannelData(0), sr = buffer.sampleRate;
  const chroma = new Float64Array(12);
  const skip = Math.max(1, Math.floor(sr/6000)), n = Math.floor(sr/skip * 0.22);
  const chunk = new Float64Array(n);
  let power = 0;
  for (let k = 1; k <= 24; k++) {
    const start = Math.max(0, Math.floor((samples.length - skip*n) * k/25));
    for (let i = 0; i < n; i++) {
      const sample = samples[start+i*skip] || 0;
      power += sample*sample;
      chunk[i] = sample * (0.5 - 0.5*Math.cos(2*Math.PI*i/n));
    }
    for (let m = 36; m < 84; m++) {
      const coeff = 2*Math.cos(2*Math.PI*440*2**((m-69)/12)*skip/sr);
      let a = 0, b = 0;
      for (const v of chunk) {
        const next = v + coeff*a - b;
        b = a;
        a = next;
      }
      chroma[m%12] += Math.sqrt(Math.max(0, a*a + b*b - coeff*a*b));
    }
  }
  const scale = [[0,2,4,5,7,9,11],[0,2,3,5,7,8,10]];
  let best = -1, root = 0, minor = 0;
  for (let k = 0; k < 12; k++) for (let mode = 0; mode < 2; mode++) {
    const score = scale[mode].reduce((v,d,i) => v + chroma[(k+d)%12] * [2,1,1.5,1,1.4,1,1][i], 0);
    if (score > best) { best = score; root = k; minor = mode; }
  }
  if (recipe) { root = (recipe.key+5)%12; minor = 1; }
  const energy = 1-Math.exp(-3.7*Math.sqrt(power/(24*n)));
  const complexity = Math.max(0,Math.min(1, (profile.accents.reduce((s,v)=>s+v,0)-0.045)*8));
  return { ...profile, duration: buffer.duration, energyLevel: energy, complexity,
    keyName: best > 0 || recipe ? ['Do','Do♯','Re','Mi♭','Mi','Fa','Fa♯','Sol','La♭','La','Si♭','Si'][root]+(minor?' menor':' mayor') : 'Sin tono',
    hue: (190 + root*137 + minor*26 + profile.stamp%17)%360 };
}

function mixRates(a,b,x,sync) {
  return {a: Math.cos(x*Math.PI/2), b: Math.sin(x*Math.PI/2), rate: sync?a/b:1};
}
function phaseOffset(t, rate, aPhase, bPhase, tempo, duration) {
  const pos = t*rate + (bPhase-aPhase)*60/tempo;
  return ((pos%duration)+duration)%duration;
}

// One bar of three synthesised instruments. Each ring has sixteen sixteenth notes.
function orbitalBar(rows, tempo, sr) {
  const data = new Float32Array(Math.round(240*sr/tempo));
  const unit = data.length/16;
  for (let k=0;k<3;k++) for(let i=0;i<16;i++) {
    if (!rows[k][i]) continue;
    let phase = 0, noise = (i+1)*777;
    for(let n=0;n<sr*[0.35,0.23,0.1][k];n++) {
      const t=n/sr, idx=(Math.round(i*unit)+n)%data.length;
      phase += 2*Math.PI*(k===0 ? 48+132*Math.exp(-t*35) : [110,130.81,164.81,196][Math.floor(i/4)])/sr;
      noise = (Math.imul(noise,1664525)+1013904223)>>>0;
      const v = k===0 ? Math.sin(phase)*0.62 : k===1 ? (Math.sin(phase)+0.22*Math.sin(phase*2))*0.4 : (noise/2147483648-1)*0.17;
      data[idx] += v*Math.min(1,t*700)*Math.exp(-t*[14,20,58][k]);
    }
  }
  return data;
}
function skyScene(t, duration, bpm, drops, pulse) {
  const beat = t*bpm/60, remaining = (duration-t)*bpm/60;
  let rise = 0, blast = 0, eclipse = 0;
  for (const d of drops) {
    const delta = (t-d)*bpm/60;
    if (delta >= -8 && delta < 0) {
      rise = 1+delta/8;
      eclipse = Math.sin(Math.PI*rise);
    } else if (delta>=0 && delta<4) blast = 1-delta/4;
  }
  const fade = Math.min(1,Math.max(0,Math.min(beat,remaining)/4));
  return {beat,rise,blast,eclipse,fade,ending:remaining<4,
    power:Math.min(1,pulse.mid+pulse.high+pulse.kick)};
}

// Mark quiet passages of at least 250 ms. The stored sample index is also valid after a seek.
function quietPassages(wave) {
  const result = new Uint32Array(wave.length);
  for (let i = 0; i < wave.length;) {
    if (wave[i] >= 0.004) { i++; continue; }
    const first = i;
    while (i < wave.length && wave[i] < 0.004) i++;
    if (i - first >= 50) result.fill(first + 1, first, i);
  }
  return result;
}
