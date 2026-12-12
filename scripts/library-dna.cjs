// Run from repository root with Node 24 and ffmpeg when replacing bundled MP3 files.
const fs=require('node:fs'), cp=require('node:child_process'),vm=require('node:vm');
const source=fs.readFileSync('dist/app.js','utf8');
const signatures=Array.from(source.matchAll(/stamp: (\d+),\s*bpm: [\d.]+,/g),m=>Number(m[1]));
if(signatures.length!==15)throw Error('Expected fifteen preset signatures');
const context=vm.createContext({Math});
vm.runInContext(fs.readFileSync('dist/music.js','utf8'),context);
const dna=signatures.map((stamp,i)=>{
  const raw=cp.execFileSync('ffmpeg',['-v','error','-i','dist/'+i+'.mp3','-af','pan=mono|c0=c0','-ar','32000','-f','f32le','-'],{maxBuffer:80000000});
  const data=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
  const {duration,energyLevel,keyName,hue}=context.musicalDNA({sampleRate:32000,duration:data.length/32000,getChannelData:()=>data},{stamp,accents:[]});
  return {duration,energyLevel,keyName,hue};
});
fs.writeFileSync('dist/library-dna.js','const libraryDNA = '+JSON.stringify(dna,null,2)+';\n');
