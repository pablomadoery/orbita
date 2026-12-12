const shots = [];
let sceneFx, spectrum, vitality = 0;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function sceneState(t) {
  vitality = buf && (playing || t>0) ? +el('life').value/100 : 0;
  spectrum = vitality ? skyPulse(t,bpm,phase,bands,flux) : {high:0,mid:0,kick:0};
  sceneFx = skyScene(t,buf?.duration || 0,bpm,drops,spectrum);
}

function nebula(t) {
  if (!vitality) return;
  const {mid,high} = spectrum, {rise,blast,power} = sceneFx;
  const hue = traits(index).hue;
  g.save();
  g.globalCompositeOperation='lighter';
  for (let i=0;i<5;i++) {
    const d = i/4;
    glow(W*(0.12+0.76*d+0.05*sin(t*0.17+i)),H*(0.68-d*0.43+0.07*cos(t*0.13+i)),
      Math.min(W,H)*(0.48+high*0.08), 'hsl('+ (hue+55*d)+' 84% 46%)',
      vitality*(0.09*mid+0.075*rise+0.028*power));
  }
  if (blast && traveling && el('film').selectedIndex >=2) {
    g.globalAlpha = vitality*blast*0.6;
    g.strokeStyle='#a5eaff';
    g.lineWidth=1;
    g.beginPath();
    for(let i=0;i<46;i++){
      const angle=i*2.4, a=Math.hypot(W,H)*(0.095+((i*0.37+t*0.9)%1)*0.56);
      g.moveTo(X+cos(angle)*a,Y+sin(angle)*a);
      g.lineTo(X+cos(angle)*a*(1+blast*0.55),Y+sin(angle)*a*(1+blast*0.55));
    }
    g.stroke();
  }
  g.restore();
}

function aura(x,y,r,o,t) {
  if (!vitality || r<3) return;
  const {blast,fade,ending,rise,power} = sceneFx;
  const {high,kick,mid} = spectrum;
  g.save();
  g.translate(x,y);
  g.globalCompositeOperation='lighter';
  glow(0,0,r*(1.35+rise*1.3+kick*0.38),o.color,vitality*(0.15*power+rise*0.32));
  if (blast>0) {
    glow(0,0,r*(2+3*(1-blast)),o.color,blast*0.75*vitality);
    for(let k=0;k<2;k++) {
      g.beginPath();
      g.arc(0,0,r*(1+(1-blast)*(4+k)),0,TAU);
      g.strokeStyle=k?o.color:'#fff';
      g.lineWidth=1+blast*2;
      g.globalAlpha=vitality*blast**2;
      g.stroke();
    }
  }
  if (fade<1) for(let i=0;i<120;i++) {
    const a=i*2.399+0.19*t, d=r*(1-fade)*(1+(i%23)*0.11);
    g.globalAlpha=(1-fade)*vitality*(ending?fade:1);
    disc(cos(a)*d,sin(a)*d,0.6+i%3*0.38,o.color);
  }
  g.restore();
}

// Two passes keep the inclined particle belt behind the planet on its far side.
function belt(x,y,r,o,t,front,rot) {
  if(!vitality || r<6) return;
  const {high,mid,kick}=spectrum;
  g.save();
  g.translate(x,y);
  const co=cos(rot),si=sin(rot);
  const a=axes.map(v=>dot(v,[co,si,0]));
  const b=axes.map(v=>dot(v,[-si*0.37,co*0.37,0.929]));
  const n=portrait?112:200;
  for(let i=0;i<n;i++){
    const angle=i*2.39996+t*0.24, u=cos(angle), v=sin(angle);
    if ((u*a[2]+v*b[2]<0)!==front) continue;
    const strength=[kick,mid,high][i%3];
    const d=r*(1.19+Math.min(0.7,(o.duration||60)/430)+0.11*sin(i*139)+0.15*strength);
    g.globalAlpha=vitality*(0.17+0.67*strength);
    disc((a[0]*u+b[0]*v)*d,(a[1]*u+b[1]*v)*d,0.5+strength*1.35,i%4?o.color:'#fff');
  }
  g.restore();
}

function weather(x,y,r,o,t,angle) {
  if(!vitality || r<4) return;
  const {high,kick,mid}=spectrum;
  g.save();
  g.translate(x,y);
  g.globalCompositeOperation='lighter';
  g.rotate(-0.22);
  // Curved luminous curtains over the polar cap.
  for(let i=0;i<17;i++) {
    g.beginPath();
    for(let k=-20;k<=20;k++) {
      const u=k/20, v=-0.57-0.16*Math.cos(u*3)+0.047*sin(u*8+t*1.7)+0.009*i;
      g.lineTo(u*r,v*r);
    }
    g.strokeStyle='hsl('+(o.hue+65+i*2)+' 97% 68%)';
    g.lineWidth=Math.max(0.65,r*0.015);
    g.globalAlpha=vitality*mid*(1-i/18)*0.47;
    g.stroke();
  }
  // Rotating fissures and short lightning discharges.
  for(let k=0;k<9;k++){
    const lightning = k>=6;
    const strength=lightning? Math.max(0,high-0.48):kick;
    if(strength<0.04) continue;
    const seed=o.s%97+k*43+(lightning?Math.floor(t*6):0);
    const longitude=angle+seed;
    if(cos(longitude)<0) continue;
    g.beginPath();
    for(let i=0;i<18;i++){
      const v=sin(seed*6)*0.48+(i-8)*0.034;
      const u=sin(longitude+0.04*sin(i*7+seed)+0.1*sin(i*0.4))*Math.sqrt(1-v*v);
      g.lineTo(u*r,v*r);
    }
    g.lineWidth=Math.max(0.85,r*0.009);
    g.globalAlpha=vitality*strength;
    g.strokeStyle=lightning?'#d7edff':'#ffaf61';
    g.shadowColor=g.strokeStyle;
    g.shadowBlur=5;
    g.stroke();
  }
  g.globalCompositeOperation='source-over';
  g.shadowBlur=0;
  const darkness=sceneFx.eclipse;
  if(darkness>0){
    g.globalAlpha=darkness*0.93*vitality;
    disc((1-darkness)*r*1.7,0,r*0.97,'#030614');
  }
  g.restore();
}

function director(t, center, r, rot, near, eye, aim, lens) {
  const style=el('film').selectedIndex, route=el('route').selectedIndex;
  const beat=t*bpm/60, span=+el('cut').value, segment=beat/span;
  const u=segment%1, n=Math.floor(segment);
  const point=(x,y,z)=>add3(center,[x,y,z],r);
  if(route===4 && shots.length>1) {
    const a=shots[n%shots.length], b=shots[(n+1)%shots.length], q=ease(u);
    return [blend(a.eye,b.eye,q),blend(a.aim,b.aim,q),mix(a.f,b.f,q)];
  }
  const angle=beat*[0.028,0.065,0.105,0.16][style];
  if (route===1) {
    eye=point(1.34*sin(angle),-0.51,-1.34*cos(angle));
    aim=point(0.78*cos(angle),-0.35,0.78*sin(angle));
    lens=near*0.97;
  } else if (route===2) {
    const k=visible[2]?2:visible[1]?1:0;
    const theta=(beat-phase)*TAU/(2**k)*(el('slow').checked?0.5:1)+[0.82,3.55,6.13][k];
    const inc=[0.63,0.54,0.45][k], roll=rot+[0,0.11,-0.06][k];
    const satellite = a => {
      const x=cos(a),y=sin(a)*sin(inc),d=[1.55,2.18,2.85][k];
      return point((x*cos(roll)-y*sin(roll))*d,(x*sin(roll)+y*cos(roll))*d,d*sin(a)*cos(inc));
    };
    aim=satellite(theta);
    eye=add3(satellite(theta-0.6),[-sin(roll)*cos(inc),cos(roll)*cos(inc),-sin(inc)],-0.85*r);
    lens=near;
  } else if (route===3) {
    const h=2.7*cos(segment*Math.PI);
    eye=point(-h*sin(rot),h*cos(rot)-0.95,-1.96);
    aim=point(0.64,-0.45,0);
    lens=near*0.89;
  } else if(style===0) {
    const d=6.8+1.5*cos(segment*Math.PI);
    eye=point(d*sin(angle),1.3*sin(angle*0.7),-d*cos(angle));
    aim=center;
    lens=near*1.45;
  } else if(style>=2) {
    const d=style===2?5.2:3.7;
    eye=point(d*sin(angle),1.35*sin(segment*Math.PI),-d*cos(angle));
    aim=center;
    lens=near*(1.25+0.34*cos(segment*Math.PI)+spectrum.kick*(style===2?0.08:0.2));
  }
  if (route===0 && sceneFx) lens*=1-vitality*(sceneFx.rise*0.29+sceneFx.blast*0.26);
  return [eye,aim,lens];
}
