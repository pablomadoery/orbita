const panel=el('livePanel'), pad=el('ringsPad'), mapPad=el('mapPad');
let livePage='cine', lastLabel='', deck=null, bNode, drumNode, fadeStart=null, loadSerial=0;
let seqEnabled=false, session=null, rec=null;
const busA=ctx.createGain(),busB=ctx.createGain(),beatGain=ctx.createGain();
const master=ctx.createDynamicsCompressor();
master.threshold.value=-6;
master.ratio.value=8;
master.connect(gain);
for(const bus of [busA,busB,beatGain]) bus.connect(master);
const rows=[
  Array.from({length:16},(_,i)=>i%4===0),
  Array.from({length:16},(_,i)=>[2,7,10,14].includes(i)),
  Array.from({length:16},(_,i)=>i%2===0)
];
const initialRows=rows.map(row=>row.slice());
function page(id) {
  livePage=id;
  for(const button of el('liveTabs').children) {
    const on=button.dataset.page===id;
    button.setAttribute('aria-pressed',on);
    el(button.dataset.page).hidden=!on;
  }
  $('.liveBody').scrollTop=0;
  if(id==='atlas') atlas();
  if(id==='decks') optionsB();
  lastLabel='';
}
for(const button of el('liveTabs').children) button.onclick=()=>page(button.dataset.page);
el('liveOpen').onclick=()=>{
  panel.hidden=!panel.hidden;
  $('aside').hidden=$('article').hidden=true;
  if(!panel.hidden) page(livePage);
};
for (const id of ['settings','tempo','guide','collection','create','browse','upload']) {
  el(id).addEventListener('click',()=>panel.hidden=true);
}
el('liveClose').onclick=()=>panel.hidden=true;
el('livePlay').onclick=toggle;
document.addEventListener('keydown',e=>{if(e.key==='Escape') panel.hidden=true;});
el('life').oninput=()=>el('lifeRead').textContent=el('life').value+' %';
if(reduced) el('life').value=0;
el('life').oninput();
el('filmGo').onclick=()=>{
  if(!traveling && el('route').selectedIndex===4 && shots.length<2) return notify('Guardá al menos dos planos.');
  autopilot(!traveling);
  panel.hidden=true;
};
el('saveShot').onclick=()=>{
  if(shots.length>=16) return notify('Podés guardar hasta 16 planos.');
  shots.push({eye:add3(target,axes[2],-distance),aim:target.slice(),f:F});
  el('saveShot').textContent='Guardar plano · '+shots.length;
  if(shots.length>=2) el('route').selectedIndex=4;
};
el('clearShot').onclick=()=>{
  shots.length=0;
  el('saveShot').textContent='Guardar plano';
  el('route').selectedIndex=0;
};
function showNow() {
  const dna=profiles[index], title=tracks[index][0];
  const label=[title,bpm,playing,traveling,dna?.keyName,dna?.stamp,!!buf].join('|');
  if(label===lastLabel) return;
  lastLabel=label;
  el('livePlay').textContent=playing?'Pausar':'Reproducir';
  el('filmGo').textContent=traveling?'Detener viaje':'Iniciar viaje';
  el('dnaName').textContent=title;
  el('deckA').textContent=title+' · '+bpm+' BPM';
  el('dnaRead').textContent=buf && dna?.keyName?
    bpm+' BPM · '+dna.keyName+(tracks[index][6]?'':' (estimada)')+' · '+clock(buf.duration)+' · Energía '+Math.round(dna.energyLevel*100)+' % · '+(traits(index).moons+3)+' satélites':'Analizando la pista…';
}

// Deck B follows transport A. Both pass through the same limiter and recorder.
function optionsB(){
  const select=el('deckList'),previous=select.value;
  select.replaceChildren();
  worlds.forEach((w,j)=>w.tracks.forEach((tr,i)=>{
    if(tr!==tracks[index]) select.add(new Option(w.name+' · '+tr[0],j+'-'+i));
  }));
  if([...select.options].some(o=>o.value===previous)) select.value=previous;
}
function crossfade(){
  const x=deck ? +el('cross').value/100:0;
  const levels=mixRates(bpm,deck?.tempo||bpm,x,el('syncB').checked);
  busA.gain.setTargetAtTime(levels.a,ctx.currentTime,0.012);
  busB.gain.setTargetAtTime(levels.b,ctx.currentTime,0.012);
  el('balance').textContent=Math.round(100-x*100)+' / '+Math.round(x*100);
  return levels;
}
function halt(source) {
  if(source) {source.onended=null;source.stop();source.disconnect();}
  return null;
}
function playB(){
  bNode=halt(bNode);
  const {rate}=crossfade();
  if(!deck || !playing) return;
  bNode=ctx.createBufferSource();
  bNode.buffer=deck.audio;
  bNode.loop=true;
  bNode.playbackRate.value=rate;
  bNode.connect(busB);
  const offset=el('syncB').checked?phaseOffset(time(),rate,phase,deck.phase,deck.tempo,deck.audio.duration):time()%deck.audio.duration;
  deck.offset=offset;deck.when=ctx.currentTime;
  bNode.start(0,offset);
}
async function loadDeck(tr) {
  if(!tr) return;
  const serial=++loadSerial;
  ctx.resume();
  el('bStatus').textContent='Preparando la pista B…';
  try {
    const raw=tr[3]?await tr[3].arrayBuffer():await (await fetch(tr[4]+'.mp3')).arrayBuffer();
    const audio=await ctx.decodeAudioData(raw);
    if(serial!==loadSerial) return;
    const info=analyze(audio,tr[2],true,true);
    deck={audio,title:tr[0],tempo:tr[5]||info.bpm,phase:info.phase,info,profile:tr[3]?musicalDNA(audio,info,tr[6]):presets[tr[4]]};
    el('bStatus').textContent='B · '+deck.title+' · '+deck.tempo+' BPM';
    manual();
    el('cross').disabled=false;
    el('cross').value=35;
    fadeStart=null;
    playB();
    if(!requested) toggle();
  } catch {
    if(serial===loadSerial) el('bStatus').textContent='No se pudo abrir B. Probá otro audio.';
  }
}
el('loadB').onclick=()=>{
  const [j,i]=el('deckList').value.split('-');
  loadDeck(worlds[j]?.tracks[i]);
};
el('fileB').onclick=()=>el('bFile').click();
el('bFile').onchange=e=>{
  const file=e.target.files[0];
  if(file) loadDeck(localTrack(file));
  e.target.value='';
};
el('syncB').onchange=playB;
el('cross').oninput=()=>{fadeStart=null;crossfade();};
el('fadeB').onclick=()=>{
  if(!deck) return el('bStatus').textContent='Primero cargá una pista B.';
  if(!requested) toggle();
  const from=+el('cross').value;
  fadeStart={from,to:from===100?0:100,elapsed:0,last:ctx.currentTime};
};
el('ejectB').onclick=()=>{
  loadSerial++;
  deck=fadeStart=null;
  el('cross').value=0;
  el('cross').disabled=true;
  el('bStatus').textContent='B libre';
  playB();
};
crossfade();
function drawMix(t){
  const x=+el('cross').value/100, scale=Math.min(W,H), y=H*0.43;
  const gap=Math.min(W*0.32,scale*0.47)*(1-0.46*sin(x*Math.PI));
  const left=W/2-gap,right=W/2+gap,beat=t*bpm/60;
  const dna=deck.profile;
  const o={s:dna.stamp,hue:dna.hue,color:'hsl('+dna.hue+' 90% 70%)',r:1,b:deck.tempo,moons:1,rings:1};
  const z=F/(scale*0.094);
  const offset=bNode ? (deck.offset+(ctx.currentTime-deck.when)*bNode.playbackRate.value)%deck.audio.duration : deck.offset || 0;
  const bPulse=skyPulse(offset,deck.tempo,deck.phase,deck.info.bands,deck.info.flux);
  for(let k=0;k<2;k++){
    const cx=k?right:left, r=scale*(0.062+0.064*(k?x:1-x))*(1+(k?bPulse.kick:spectrum.kick)*0.04);
    const style=k?o:traits(index);
    if(k) glow(cx,y,r*(2+0.7*bPulse.kick),o.color,0.14+0.42*x*bPulse.high);
    const p=project([0,0,z]);
    drawWorld({j:k?-1:index,x:cx,y,r,o:style,v:[(cx-p[0])*z/F,(y-p[1])*z/F,z]},k?offset:t,performance.now());
  }
  for(let k=0;k<7;k++){
    const u=ease(clamp(x*1.6-k*0.1,0,1)), a=beat*TAU/4+k*2.4;
    const px=mix(left,right,u)+scale*0.15*cos(a), py=y+scale*0.11*sin(a);
    glow(px,py,13,colors[k%3],0.6);
    disc(px,py,2.6,'white');
  }
}

// Play a looped buffer instead of a timer per note, so the sound stays sample-accurate.
function drumStart(){
  drumNode=halt(drumNode);
  if(!seqEnabled || !playing) return;
  const wave=orbitalBar(rows,bpm,ctx.sampleRate);
  const bar=ctx.createBuffer(1,wave.length,ctx.sampleRate);
  bar.copyToChannel(wave,0);
  drumNode=ctx.createBufferSource();
  drumNode.buffer=bar;
  drumNode.loop=true;
  drumNode.connect(beatGain);
  drumNode.start(0,phaseOffset(time(),1,phase,0,bpm,bar.duration));
}
el('beatVolume').oninput=()=>beatGain.gain.setTargetAtTime(+el('beatVolume').value/100,ctx.currentTime,0.015);
el('beatVolume').oninput();
el('seqGo').onclick=()=>{
  seqEnabled=!seqEnabled;
  el('seqGo').textContent=seqEnabled?'Silenciar patrón':'Activar patrón';
  if(seqEnabled && !requested) toggle();
  else drumStart();
};
el('seqClear').onclick=()=>{rows.forEach(r=>r.fill(false));drumStart();};
function padPaint(t){
  const c=pad.getContext('2d');
  c.clearRect(0,0,600,600);
  const tick=((t*bpm/60-phase)*4%16+16)%16;
  for(let k=0;k<3;k++){
    const r=115+k*78;
    c.strokeStyle=colors[k]+'70';
    c.beginPath();c.arc(300,300,r,0,TAU);c.stroke();
    rows[k].forEach((on,i)=>{
      const a=i*TAU/16;
      c.beginPath();c.arc(300+r*sin(a),300-r*cos(a),on?17:12,0,TAU);
      c.fillStyle=on?colors[k]:'#29384f';c.fill();
      if(i===Math.floor(tick)&&seqEnabled){c.strokeStyle='white';c.lineWidth=4;c.stroke();c.lineWidth=1;}
    });
  }
  c.fillStyle='#fff';c.font='bold 29px system-ui';c.textAlign='center';c.fillText(bpm,300,300);
  c.font='18px system-ui';c.fillText('BPM',300,326);
}
function localXY(canvas,e) {
  const rect=canvas.getBoundingClientRect();
  return [(e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height];
}
pad.onclick=e=>{
  const [a,b]=localXY(pad,e),x=a-300,y=b-300;
  const k=Math.round((Math.hypot(x,y)-115)/78);
  if(k<0 || k>2) return;
  const i=(Math.round(Math.atan2(x,-y)*16/TAU)+16)%16;
  rows[k][i]=!rows[k][i];
  if(!seqEnabled) el('seqGo').click(); else drumStart();
};

// Prepare the following phrase off the audio thread and schedule its first sample.
function cancelSet(){
  if(!session) return;
  halt(session.nextNode);
  session=null;
  el('endless').textContent='Iniciar sesión';
  el('setInfo').textContent='';
}
async function prepareSet(s){
  const p={...s.recipe,seed:1+Math.floor(Math.random()*999999)};
  const raw=await compose(p,async()=>{
    if(session!==s) throw Error('cancel');
    await new Promise(resolve=>setTimeout(resolve,5));
  });
  const file=new File([raw],'Sesion-'+s.number+'.wav',{type:'audio/wav'});
  const audio=await ctx.decodeAudioData(raw);
  return {audio,tr:['Sesión '+s.number,styles[p.style],p.bpm,file,null,null,p]};
}
function scheduleNext(){
  const s=session;
  if(!s?.next || !playing || current!==s.world || s.nextNode) return;
  const when=start+buf.duration*(1+Math.floor(Math.max(0,ctx.currentTime-start)/buf.duration));
  if(when<=ctx.currentTime) return;
  s.nextNode=ctx.createBufferSource();
  s.nextNode.buffer=s.next.audio;
  s.nextNode.connect(busA);
  s.boundary=when;
  s.nextNode.start(when);
  node.loop=false;
}
async function generateNext(s){
  try {
    s.number++;
    const item=await prepareSet(s);
    if(session!==s) return;
    if(!s.world){
      s.world={name:'Sesión continua',theme:0,tracks:[item.tr]};
      worlds.push(s.world);
      chosen(s.world,true,item.audio);
      el('endless').textContent='Terminar sesión';
      generateNext(s);
    } else {
      s.next=item;
      scheduleNext();
    }
    el('setInfo').textContent='Sesión activa · '+s.recipe.bpm+' BPM';
  } catch {
    if(session===s){cancelSet();el('setInfo').textContent='No se pudo generar la sesión.';}
  }
}
function nextPhrase(){
  const s=session;
  if(!s?.nextNode || current!==s.world) return false;
  node.disconnect();
  start=s.boundary;
  node=s.nextNode;
  node.loop=true;
  node.onended=onEnd;
  buf=s.next.audio;
  tracks[0]=s.next.tr;
  s.nextNode=s.next=null;
  detected=analyze(buf,tracks[0][2]);
  profiles[0]=musicalDNA(buf,signature(bands,flux,detected),tracks[0][6]);
  setTempo(detected);
  el('name').textContent=el('name').title=tracks[0][0];
  generateNext(s);
  return true;
}
el('endless').onclick=()=>{
  if(session){cancelSet();if(node)node.loop=loop;return;}
  ctx.resume();
  const style=el('setGenre').selectedIndex;
  const p={...settings(),style,bpm:[136,124,128][style],bars:16,key:style*3};
  session={recipe:p,number:0};
  el('endless').textContent='Cancelar';
  el('setInfo').textContent='Creando el primer tramo…';
  generateNext(session);
};

// The atlas is built from the current library, including imported worlds.
let routePath=[], mapNodes=[];
function catalogue(){
  const entries=[];
  for(const w of worlds) w.tracks.forEach((tr,i)=>{
    const [title,genre,,,id]=tr;
    const parts=title.split(' - ');
    const artist=tr[6]?'Estudio orbital':id>=9?genre:tr[3]?(parts.length>=2?parts[0]:'Local'):w.name;
    const kind=id>=9?'Electrónica libre':tr[3]&&!tr[6]?'Colección local':genre;
    const album=tr[3]&&parts.length>=3?parts[1]:w.name;
    entries.push({w,i,path:[kind,artist,album,title]});
  });
  return entries;
}
function atlas(){
  const list=catalogue().filter(o=>routePath.every((v,i)=>v===o.path[i]));
  if(!list.length && routePath.length){routePath=[];return atlas();}
  const depth=routePath.length;
  const names=depth===3?list.map(o=>o.path[3]):[...new Set(list.map(o=>o.path[depth]))];
  el('atlasName').textContent=routePath.at(-1)||'Universo';
  el('atlasPath').textContent=[...routePath,['Cúmulos · género','Galaxias · artista','Sistemas · álbum','Planetas · pista'][depth]].join(' / ');
  el('atlasBack').hidden=!depth;
  el('atlasItems').replaceChildren();
  mapNodes=[];
  names.forEach((name,i)=>{
    const a=i*2.39996, d=names.length===1?0:Math.sqrt((i+0.45)/names.length);
    const x=320+265*d*cos(a), y=200+157*d*sin(a);
    const button=document.createElement('button');
    button.textContent=(i+1)+' · '+name+(depth===3?'  ▶':'  ›');
    button.onclick=()=>{
      if(depth===3){
        panel.hidden=true;
        startAt(list[i].w,list[i].i,true);
        autopilot(true);
      } else {routePath.push(name);atlas();}
    };
    el('atlasItems').append(button);
    mapNodes.push({x,y,button});
  });
  $('.liveBody').scrollTop=0;
}
el('atlasBack').onclick=()=>{routePath.pop();atlas();};
mapPad.onclick=e=>{
  const [x,y]=localXY(mapPad,e);
  const o=mapNodes.find(v=>Math.hypot(v.x-x,v.y-y)<39);
  o?.button.click();
};
function mapPaint(t){
  const c=mapPad.getContext('2d');
  c.clearRect(0,0,640,400);
  mapNodes.forEach(({x,y},i)=>{
    const hue=(178+i*51)%360;
    c.save();c.translate(x,y);
    c.fillStyle='hsl('+hue+' 100% 72%)';
    c.rotate(i*2.4+t*0.06);
    c.scale(1,0.55);
    c.shadowBlur=10;c.shadowColor=c.fillStyle;
    c.beginPath();c.arc(0,0,routePath.length===3?20:9,0,TAU);c.fill();
    c.shadowBlur=0;
    for(let j=0;j<125;j++){
      const a=j*0.069+j%2*Math.PI, d=j*0.39;
      c.globalAlpha=1-j/150;
      c.fillRect(cos(a)*d,sin(a)*d+4*sin(j*42),3,3);
    }
    c.restore();
    c.fillStyle='#fff';c.font='22px system-ui';c.fillText(i+1,x+15,y+25);
  });
};

// Only composite the scene, never the DOM controls, into the recording.
const backplate=new Image();
backplate.src='space.webp';
let clipURL='';
const formats=['video/webm;codecs=vp8,opus','video/webm','video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4'];
if(window.MediaRecorder && sky.captureStream && ctx.createMediaStreamDestination){
  for(const mime of formats){
    const name=mime.includes('mp4')?'MP4':'WebM';
    if(MediaRecorder.isTypeSupported(mime) && !Array.from(el('codec').options).some(o=>o.text===name))
      el('codec').add(new Option(name,mime));
  }
}
if(!el('codec').length){
  el('recordGo').disabled=true;
  el('recInfo').textContent='Este navegador no permite grabar el lienzo con audio.';
}
function captureFrame(t){
  const {canvas,c,artist,song,last}=rec;
  if(performance.now()-last<31) return;
  rec.last=performance.now();
  const w=canvas.width,h=canvas.height;
  c.fillStyle='#03050d';c.fillRect(0,0,w,h);
  if(backplate.naturalWidth) c.drawImage(backplate,0,0,w,h);
  const scale=live.mixing()?Math.min(w/W,h/H):Math.max(w/W,h/H);
  const ox=live.mixing()?(w-W*scale)/2:clamp(w/2-X*scale,w-W*scale,0),oy=live.mixing()?(h-H*scale)/2:clamp(h/2-Y*scale,h-H*scale,0);
  c.drawImage(sky,ox,oy,W*scale,H*scale);
  if(song || artist){
    const grad=c.createLinearGradient(0,h-185,0,h);
    grad.addColorStop(0,'transparent');grad.addColorStop(1,'#02040bec');
    c.fillStyle=grad;c.fillRect(0,h-185,w,185);
    c.fillStyle='#78fae0';c.font='600 20px system-ui';c.fillText(artist,42,h-91,w-84);
    c.fillStyle='white';c.font='bold 34px system-ui';c.fillText(song,42,h-45,w-84);
  }
  el('stopClip').textContent='● Detener · '+clock((performance.now()-rec.since)/1000);
}
function finishClip(r){
  if(!r || r.done) return;
  r.done=true;
  master.disconnect(r.audio);
  for(const track of r.stream.getTracks()) track.stop();
  rec=null;
  el('stopClip').hidden=true;
  el('recordGo').disabled=false;
  el('recordGo').textContent='Grabar videoclip';
  if(!r.chunks.length || r.failed) {
    el('recInfo').textContent='No se pudo grabar. Probá otro formato o una toma más breve.';
    return;
  }
  const blob=new Blob(r.chunks,{type:r.mime});
  if(clipURL) URL.revokeObjectURL(clipURL);
  clipURL=URL.createObjectURL(blob);
  const link=el('getClip');
  link.href=clipURL;
  link.download='Orbita-'+Date.now()+(r.mime.includes('mp4')?'.mp4':'.webm');
  link.hidden=false;
  el('recInfo').textContent='Toma lista · '+(blob.size/1048576).toFixed(1)+' MB';
  panel.hidden=false;
  page('video');
}
function endRecording(){
  if(rec && rec.writer.state!=='inactive'){
    rec.writer.stop();
    el('stopClip').hidden=true;
    el('recordGo').disabled=true;
    if(document.body.classList.contains('focus')) focusMode(false);
  }
}
el('stopClip').onclick=endRecording;
el('recordGo').onclick=()=>{
  if(rec) return endRecording();
  if(!buf) return el('recInfo').textContent='Esperá a que cargue la pista.';
  const canvas=document.createElement('canvas');
  [canvas.width,canvas.height]=[[1280,720],[720,1280],[900,900]][el('aspect').selectedIndex];
  const mime=el('codec').value, titles=el('showTitle').checked;
  let stream,audio;
  try{
    ctx.resume();
    stream=canvas.captureStream(30);
    audio=ctx.createMediaStreamDestination();
    master.connect(audio);
    stream.addTrack(audio.stream.getAudioTracks()[0]);
    const writer=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5200000});
    const r={canvas,c:canvas.getContext('2d'),stream,audio,writer,mime,chunks:[],last:-100,since:performance.now(),
      artist:titles?el('credit').value:'',song:titles?(el('caption').value||tracks[index][0]):''};
    writer.ondataavailable=e=>{if(e.data.size)r.chunks.push(e.data);};
    writer.onstop=()=>finishClip(r);
    writer.onerror=()=>{r.failed=true;finishClip(r);};
    writer.start(1000);
    rec=r;
    el('recordGo').textContent='Detener grabación';
    panel.hidden=true;
    el('stopClip').hidden=false;
    if(!playing) toggle();
  }catch{
    if(audio)master.disconnect(audio);
    stream?.getTracks().forEach(track=>track.stop());
    rec=null;
    el('recInfo').textContent='No se pudo iniciar la grabación. Probá otro formato.';
  }
};

live={
  busA,
  continuous:()=>!!session?.world,
  snapshot(){
    return {life:+el('life').value,film:el('film').selectedIndex,route:el('route').selectedIndex,
      cut:+el('cut').value,pattern:rows.map(r=>r.slice()),volume:+el('beatVolume').value,
      enabled:seqEnabled,shots:shots.slice()};
  },
  restore(v){
    el('life').value=v?.life??(reduced?0:75);
    el('life').oninput();
    el('film').selectedIndex=v?.film??1;
    el('route').selectedIndex=v?.route??0;
    el('cut').value=v?.cut??16;
    shots.splice(0,shots.length,...(v?.shots||[]));
    el('saveShot').textContent='Guardar plano'+(shots.length?' · '+shots.length:'');
    (v?.pattern||initialRows).forEach((r,k)=>rows[k]=r.slice());
    el('beatVolume').value=v?.volume??55;
    el('beatVolume').oninput();
    seqEnabled=v?.enabled??false;
    el('seqGo').textContent=seqEnabled?'Silenciar patrón':'Activar patrón';
  },
  stop(){
    if(deck && bNode) deck.offset=(deck.offset+(ctx.currentTime-deck.when)*bNode.playbackRate.value)%deck.audio.duration;
    bNode=halt(bNode);drumNode=halt(drumNode);
    if(session) session.nextNode=halt(session.nextNode);
  },
  load(){
    if(session && (session.world!==current || index!==0)) cancelSet();
    fadeStart=null;
    if(!panel.hidden && livePage==='decks') optionsB();
  },
  start(){if(fadeStart)fadeStart.last=ctx.currentTime;playB();drumStart();scheduleNext();},
  tempo(){if(playing){playB();drumStart();}},
  nextPhrase,
  sceneTime(t){
    const first=quiet[Math.floor(t*200)];
    return first && buf && !deck && !seqEnabled && +el('life').value ? (first-1)/200 : t;
  },
  before(t,dt){
    sceneState(t);
    if(fadeStart && playing) {
      fadeStart.elapsed+=(ctx.currentTime-fadeStart.last)*bpm/60;
      fadeStart.last=ctx.currentTime;
      const q=fadeStart.elapsed/8;
      el('cross').value=Math.round(mix(fadeStart.from,fadeStart.to,ease(q)));
      crossfade();
      if(q>=1) fadeStart=null;
    }
    if(!panel.hidden){
      showNow();
      if(livePage==='seq') padPaint(t);
      if(livePage==='atlas') mapPaint(t);
    }
  },
  paint(t){
    if(seqEnabled && playing){
      const beat=t*bpm/60-phase, step=((Math.floor(beat*4)%16)+16)%16;
      for(let k=0;k<3;k++) if(rows[k][step]){
        const age=(beat*4-Math.floor(beat*4));
        glow(W/2,H*0.45,Math.min(W,H)*0.4,colors[k],(1-age)*0.12);
      }
    }
    if (vitality && !deck && !seqEnabled && quiet[Math.floor(time()*200)]) {
      g.save();
      g.globalAlpha=0.6*vitality*ease((time()-t)*4);
      g.fillStyle='#030614';
      g.fillRect(0,0,W,H);
      g.restore();
    }
    if(rec) captureFrame(t);
  },
  mixing:()=>!!deck && !traveling,
  recording:()=>!!rec,
  drawMix
};
page('cine');
