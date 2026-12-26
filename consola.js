"use strict";
// La consola DJ de la aplicación, rehecha para la web: la misma distribución, los mismos
// controles y el mismo dibujo (ver app/DjView.cs y app/DjControls.cs). Todo ocurre en el navegador.
(()=>{
const desk=$("desk");if(!desk)return;
const RATE=22050,WPS=200,HOT=4,RANGES=[.08,.16,.5],TURN=1.8,SAMPLES=["Bocina","Sirena","Subida","Golpe"];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),fmt=(v,d=1)=>v.toFixed(d).replace(".",",");
const clock=s=>`${s/60|0}:${String((s|0)%60).padStart(2,"0")}`;
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
function add(parent,...kids){parent.append(...kids);return parent}
function btn(cls,text,tip,run){const b=el("button",cls,text);b.type="button";if(tip)b.title=tip;if(run)b.onclick=run;return b}

/* ---------- colores del tema de la página ---------- */
let theme={};
function readTheme(){
  const s=getComputedStyle(document.documentElement),v=n=>s.getPropertyValue(n).trim();
  theme={accent:v("--accent"),back:v("--back"),surface:v("--surface"),line:v("--line"),text:v("--text"),muted:v("--muted")};
}
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const tint=(h,a)=>`rgba(${rgb(h)},${a})`;
const blend=(a,b,p)=>{const x=rgb(a),y=rgb(b);return `rgb(${x.map((c,i)=>c+(y[i]-c)*p|0)})`};
function surface(c){
  const dpr=devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;if(!w||!h)return null;
  const W=Math.round(w*dpr),H=Math.round(h*dpr);if(c.width!==W||c.height!==H){c.width=W;c.height=H}
  const g=c.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);return {g,w,h};
}

/* ---------- canciones ---------- */
// La onda guarda tres alturas por tramo: el total, los graves y los agudos.
function analyse(data,rate){
  const size=rate/WPS,n=Math.ceil(data.length/size),height=new Float32Array(n),low=new Float32Array(n),high=new Float32Array(n);
  const k=1-Math.exp(-2*Math.PI*180/rate);let lp=0,prev=0;
  for(let i=0;i<data.length;i++){
    const v=data[i],c=i/size|0;lp+=(v-lp)*k;const edge=(v-prev)*.7;prev=v;
    const a=Math.abs(v),b=Math.abs(lp)*1.4,d=Math.abs(edge);
    if(a>height[c])height[c]=a;if(b>low[c])low[c]=b;if(d>high[c])high[c]=d;
  }
  return {height,low,high};
}
// Dos pistas de prueba de unos 40 s, con entrada, parte llena y descanso.
function demo(name,bpm,notes,seed){
  const beat=60/bpm,bars=Math.round(40/(beat*4)),n=Math.round(beat*4*bars*RATE),d=new Float32Array(n);
  let r=seed;const noise=()=>(r=(r*16807)%2147483647)/1073741823.5-1;
  const hit=(at,len,fn)=>{const s=Math.round(at*RATE);for(let i=0;i<len*RATE&&s+i<n;i++)d[s+i]+=fn(i/RATE)};
  for(let k=0;k<bars*4;k++){
    const t=k*beat,bar=k/4|0,intro=bar<4,rest=bar>=12&&bar<16;
    if(!rest)hit(t,.22,x=>(intro?.6:.82)*Math.sin(2*Math.PI*(48*x+(110/30)*(1-Math.exp(-30*x))))*Math.exp(-14*x));
    hit(t+beat/2,.07,x=>.17*noise()*Math.exp(-60*x));
    if(k%2&&!intro)hit(t,.14,x=>.28*noise()*Math.exp(-28*x));
    if(!intro)for(const [o,m] of [[.5,1],[.75,k%4===3?1.5:1]]){const f=notes[bar%4]*m;hit(t+beat*o,beat*.22,x=>.24*(Math.sin(2*Math.PI*f*x)+.35*Math.sin(4*Math.PI*f*x))*Math.min(1,x*200)*Math.exp(-7*x))}
    if(rest)hit(t,beat,x=>.07*(Math.sin(2*Math.PI*notes[bar%4]*4*x)+Math.sin(2*Math.PI*notes[bar%4]*6*x))*Math.min(1,x*9));
  }
  return {name,artist:"",bpm,first:0,cue:0,hot:Array(HOT).fill(null),data:d,rate:RATE,seconds:n/RATE,wave:analyse(d,RATE),mine:false};
}
const songs=[demo("Pista de prueba A",124,[55,55,65.4,49],7),demo("Pista de prueba B",128,[65.4,61.7,73.4,55],101)];

/* ---------- sonido ---------- */
let ac,master,limiter,general,noiseBuffer,spectrum,recorder;
function audio(){
  if(ac){if(ac.state==="suspended")ac.resume();return}
  ac=new (window.AudioContext||window.webkitAudioContext)();
  general=ac.createGain();limiter=ac.createDynamicsCompressor();limiter.threshold.value=-6;limiter.ratio.value=16;
  spectrum=ac.createAnalyser();spectrum.fftSize=256;spectrum.smoothingTimeConstant=.7;
  general.connect(limiter).connect(spectrum).connect(ac.destination);master=general;
  noiseBuffer=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const nd=noiseBuffer.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
  sides.forEach(wire);mix();
}
function wire(s){
  const f=(type,freq,q)=>{const n=ac.createBiquadFilter();n.type=type;n.frequency.value=freq;if(q)n.Q.value=q;return n};
  s.input=ac.createGain();s.low=f("lowshelf",220);s.mid=f("peaking",1100,.8);s.high=f("highshelf",3800);s.sweep=f("allpass",1000,1.1);
  s.tap=ac.createAnalyser();s.tap.fftSize=512;s.vol=ac.createGain();s.cross=ac.createGain();
  s.input.connect(s.low).connect(s.mid).connect(s.high).connect(s.sweep).connect(s.tap).connect(s.vol).connect(s.cross).connect(master);
  // Eco al ritmo de la canción.
  s.echoSend=ac.createGain();s.echoSend.gain.value=0;s.delay=ac.createDelay(2);const back=ac.createGain();back.gain.value=.5;
  s.sweep.connect(s.echoSend).connect(s.delay).connect(back).connect(s.delay);s.delay.connect(s.vol);
  // Flanger: una copia con un retraso que se mueve.
  s.flangeSend=ac.createGain();s.flangeSend.gain.value=0;const d=ac.createDelay(.02);d.delayTime.value=.004;
  const lfo=ac.createOscillator(),depth=ac.createGain();lfo.frequency.value=.25;depth.gain.value=.0032;lfo.connect(depth).connect(d.delayTime);lfo.start();
  const fb=ac.createGain();fb.gain.value=.6;s.sweep.connect(s.flangeSend).connect(d).connect(fb).connect(d);d.connect(s.vol);
}
function buffer(t){
  if(!t.buffer){t.buffer=ac.createBuffer(1,t.data.length,t.rate);t.buffer.getChannelData(0).set(t.data)}
  return t.buffer;
}
function silence(s){if(s.src){s.src.stop();s.src.disconnect();s.src=null}}
function sound(s){
  silence(s);const src=ac.createBufferSource(),t=s.track;src.buffer=buffer(t);src.playbackRate.value=s.tempo;
  src.loop=true;if(s.loop){src.loopStart=s.loop.start;src.loopEnd=s.loop.start+s.loop.length}
  src.connect(s.input);src.start(0,s.pos);s.src=src;s.last=ac.currentTime;
}
function advance(s){
  if(!s.playing||!ac||s.scratch!==null)return;
  const now=ac.currentTime,dt=now-s.last;s.last=now;
  let p=s.pos+dt*s.tempo*s.speed;
  if(s.loop&&p>=s.loop.start+s.loop.length)p=s.loop.start+(p-s.loop.start)%s.loop.length;
  if(s.shadow!==null)s.shadow+=dt*s.tempo;
  if(p>=s.track.seconds){p=s.track.seconds;halt(s)}
  s.pos=p;
}
function halt(s){s.playing=false;s.speed=1;silence(s);paint(s)}
function play(s){
  if(!s.track)return;audio();advance(s);
  if(s.playing){halt(s)}else{if(s.pos>=s.track.seconds-.05)s.pos=0;s.playing=true;sound(s)}
  paint(s);run();
}
function seek(s,at){
  if(!s.track)return;advance(s);s.pos=clamp(at,0,s.track.seconds-.01);
  if(s.loop&&(s.pos<s.loop.start||s.pos>s.loop.start+s.loop.length))s.loop=null;
  if(s.playing&&s.scratch===null)sound(s);paint(s);run();
}
const beatOf=s=>s.track&&s.track.bpm?60/s.track.bpm:0;
const snap=(s,at)=>{const b=beatOf(s);return b?s.track.first+Math.round((at-s.track.first)/b)*b:at};

/* ---------- perillas y deslizadores: una línea y un punto ---------- */
const dials=[];
function dial(kind,min,max,home,label,changed){
  const c=el("canvas","dial "+kind);c.tabIndex=0;c.setAttribute("role","slider");c.setAttribute("aria-label",label);
  c.setAttribute("aria-valuemin",min);c.setAttribute("aria-valuemax",max);c.title=label+". Doble clic: volver al inicio";
  const d={c,value:home,set(v,quiet){
    v=clamp(v,min,max);const same=v===d.value;d.value=v;c.setAttribute("aria-valuenow",v.toFixed(2));d.draw();if(!same&&!quiet)changed(v);
  },draw(){
    const s=surface(c);if(!s)return;const {g,w,h}=s,t=(d.value-min)/(max-min),zero=home===min?0:(home-min)/(max-min);
    g.lineCap="butt";g.lineWidth=2.5;
    if(kind==="knob"){
      const r=Math.min(w,h)/2-1.5,cx=w/2,cy=h/2,ang=p=>(135+270*p)*Math.PI/180;
      const arc=(color,a,b)=>{if(Math.abs(b-a)<.005)return;g.strokeStyle=color;g.beginPath();g.arc(cx,cy,r,ang(Math.min(a,b)),ang(Math.max(a,b)));g.stroke()};
      arc(theme.line,0,1);arc(theme.accent,zero,t);
      g.fillStyle=theme.surface;g.strokeStyle=theme.line;g.lineWidth=1;g.beginPath();g.arc(cx,cy,r-5,0,7);g.fill();g.stroke();
      g.strokeStyle=theme.text;g.lineWidth=2;g.beginPath();g.moveTo(cx+Math.cos(ang(t))*(r-5)*.35,cy+Math.sin(ang(t))*(r-5)*.35);g.lineTo(cx+Math.cos(ang(t))*(r-7),cy+Math.sin(ang(t))*(r-7));g.stroke();
      return;
    }
    const up=kind==="vertical",at=p=>up?[w/2,h-11-p*(h-22)]:[14+p*(w-28),h/2];
    const line=(color,a,b)=>{g.strokeStyle=color;g.beginPath();g.moveTo(...at(a));g.lineTo(...at(b));g.stroke()};
    g.lineWidth=2;line(theme.line,0,1);g.lineWidth=2.5;line(theme.accent,zero,t);
    g.fillStyle=theme.surface;g.strokeStyle=theme.accent;g.lineWidth=1.5;g.beginPath();g.arc(...at(t),8,0,7);g.fill();g.stroke();
    g.fillStyle=theme.text;g.beginPath();g.arc(...at(t),2.5,0,7);g.fill();
  }};
  let from=null;
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);from={x:e.clientX,y:e.clientY,v:d.value}};
  c.onpointermove=e=>{if(!from)return;const travel=kind==="horizontal"?(e.clientX-from.x)/Math.max(40,c.clientWidth-24):-(e.clientY-from.y)/(kind==="vertical"?Math.max(40,c.clientHeight-16):160);d.set(from.v+travel*(max-min))};
  c.onpointerup=c.onpointercancel=()=>from=null;
  c.ondblclick=()=>d.set(home);
  c.onkeydown=e=>{const step={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[e.key];if(step){e.preventDefault();d.set(d.value+step*(max-min)/50)}else if(e.key==="Home"){e.preventDefault();d.set(home)}};
  c.addEventListener("wheel",e=>{if(document.activeElement!==c)return;e.preventDefault();d.set(d.value-Math.sign(e.deltaY)*(max-min)/50)},{passive:false});
  c.setAttribute("aria-valuenow",home);dials.push(d);return d;
}

/* ---------- ondas ---------- */
function drawWave(s,c,overview){
  const sf=surface(c);if(!sf)return;const {g,w,h}=sf,mid=h/2,t=s.track;
  g.fillStyle=theme.surface;g.fillRect(0,0,w,h);
  if(!t){g.fillStyle=tint(theme.accent,.3);g.fillRect(6,mid,w-12,1);return}
  const step=2,pos=s.pos,view=6*s.tempo,count=(w/step|0)+1,body=[],bass=[],top=[],W=t.wave;
  for(let n=0;n<count;n++){
    const x=n*step,from=overview?x/w*t.seconds:pos+(x/w-.5)*view,to=overview?(x+step)/w*t.seconds:from+step/w*view;
    let i=Math.floor(from*WPS),H=0,L=0,T=0;const end=Math.max(i+1,to*WPS|0);
    if(i>=0)for(;i<end&&i<W.height.length;i++){H=Math.max(H,W.height[i]);L=Math.max(L,W.low[i]);T=Math.max(T,W.high[i])}
    body[n]=Math.min(1,H)*(mid-2);bass[n]=body[n]*Math.min(1,L)*.78;top[n]=body[n]*Math.min(1,T*1.6)*.42;
  }
  const layer=(half,color)=>{g.fillStyle=color;g.beginPath();g.moveTo(0,mid-half[0]-.5);for(let n=1;n<count;n++)g.lineTo(n*step,mid-half[n]-.5);for(let n=count-1;n>=0;n--)g.lineTo(n*step,mid+half[n]+.5);g.fill()};
  layer(body,theme.accent);layer(bass,blend(theme.accent,theme.back,.45));layer(top,blend(theme.accent,"#ffffff",.8));
  const place=sec=>overview?sec/t.seconds*w:w/2+(sec-pos)/view*w;
  if(!overview&&t.bpm){
    const beat=60/t.bpm,first=Math.floor((pos-view/2-t.first)/beat);
    for(let k=first;k<first+view/beat+2;k++){const bar=((k%4)+4)%4===0;g.fillStyle=tint(theme.text,bar?.6:.22);g.fillRect(place(t.first+k*beat),0,1,bar?h:h*.18)}
  }
  if(s.loop){g.fillStyle=tint(theme.accent,.22);g.fillRect(place(s.loop.start),0,Math.max(2,place(s.loop.start+s.loop.length)-place(s.loop.start)),h)}
  const flag=(sec,color,text)=>{const x=place(sec);if(x<-12||x>w+12)return;g.fillStyle=color;g.fillRect(x-1,0,2,h);g.fillRect(x-1,0,14,13);g.fillStyle="#000";g.font="10px Bahnschrift, 'Segoe UI', sans-serif";g.textBaseline="top";g.fillText(text,x+3,1)};
  flag(t.cue,theme.text,"C");t.hot.forEach((at,i)=>{if(at!==null)flag(at,blend(theme.accent,theme.text,.3),String(i+1))});
  if(overview){g.fillStyle=tint(theme.back,.6);g.fillRect(0,0,Math.max(0,place(pos)),h)}
  else for(const [wide,a] of [[18,.08],[9,.16]]){g.fillStyle=tint(theme.accent,a);g.fillRect(place(pos)-wide/2,0,wide,h)}
  g.fillStyle=theme.text;g.fillRect(place(pos)-1,0,2,h);
}

/* ---------- el plato ---------- */
function drawDisc(s){
  const sf=surface(s.disc);if(!sf)return;const {g,w,h}=sf,outer=Math.min(w,h)/2-2;if(outer<=20)return;
  const r=outer*.84,t=s.track,cx=w/2,cy=h/2,beat=beatOf(s);
  const phase=s.playing&&beat?(((s.pos-t.first)/beat)%1+1)%1:1,pulse=s.playing?Math.pow(1-phase,3):0,peak=Math.min(1,s.level*1.4);
  const on=(turns,rad)=>{const a=(turns-.25)*2*Math.PI;return [cx+Math.cos(a)*rad,cy+Math.sin(a)*rad]};
  const halo=g.createRadialGradient(cx,cy,outer*.8,cx,cy,outer*1.15);halo.addColorStop(0,tint(theme.accent,.15+.47*pulse));halo.addColorStop(1,tint(theme.accent,0));
  g.fillStyle=halo;g.beginPath();g.arc(cx,cy,outer*1.15,0,7);g.fill();
  // Corona de luces: la forma de la canción alrededor de la aguja.
  const done=t?s.pos/t.seconds:0;g.lineWidth=3;g.lineCap="butt";
  for(let i=0;i<72;i++){
    let size=.15;
    if(t&&s.playing){const col=(s.pos*WPS|0)-Math.min(i,72-i)*2;if(col>=0&&col<t.wave.height.length)size=.15+.85*Math.min(1,t.wave.height[col])*peak}
    g.strokeStyle=tint(theme.accent,i/72<=done?1:.27);g.beginPath();g.moveTo(...on(i/72,r+4));g.lineTo(...on(i/72,r+4+(outer-r-4)*size));g.stroke();
  }
  g.fillStyle=theme.surface;g.strokeStyle=tint(theme.accent,.43+.39*pulse);g.lineWidth=1.5;g.beginPath();g.arc(cx,cy,r,0,7);g.fill();g.stroke();
  g.strokeStyle=tint(theme.text,.05);g.lineWidth=1;for(let q=.56;q<.92;q+=.11){g.beginPath();g.arc(cx,cy,r*q,0,7);g.stroke()}
  g.save();g.translate(cx,cy);g.rotate(s.pos/TURN*2*Math.PI);g.lineCap="round";
  g.strokeStyle=theme.accent;g.lineWidth=4;g.beginPath();g.moveTo(0,-r*.86);g.lineTo(0,-r*.62);g.stroke();
  g.fillStyle=theme.accent;g.beginPath();g.arc(0,0,r*(.4+.025*pulse),0,7);g.fill();
  g.strokeStyle=theme.back;g.lineWidth=r*.055;
  for(const [x,half] of [[-.14,.09],[0,.19],[.14,.13]]){const tall=half*(1+.5*peak*(s.playing?1:0));g.beginPath();g.moveTo(x*r,-tall*r);g.lineTo(x*r,tall*r);g.stroke()}
  g.restore();
  if(beat){const now=((Math.floor((s.pos-t.first)/beat)%4)+4)%4;for(let i=0;i<4;i++){g.fillStyle=tint(theme.accent,i===now?1:.22);g.fillRect(cx-27+i*14,cy+r*.66,10,4)}}
}

/* ---------- la ventana ---------- */
const sides=["A","B"].map(letter=>({letter,track:null,pos:0,tempo:1,speed:1,range:0,playing:false,scratch:null,loop:null,shadow:null,level:0,src:null,last:0,echo:false,flanger:false,grain:0}));
const [left,right]=sides,other=s=>s===left?right:left;

const status=el("p","d-status"),specCanvas=el("canvas","d-spectrum");status.setAttribute("role","status");specCanvas.setAttribute("aria-hidden","true");
const say=t=>status.textContent=t;
const tabs=add(el("div","d-tabs"),add(el("a","d-tab"),el("i","mark-r"),el("span","","Resonancia")),add(el("span","d-tab on"),el("i","mark-dj"),el("span","","DJ")));
tabs.firstChild.href="sonido.html";
const stage=el("a","d-btn","Escenario");stage.href="escenarios.html";stage.title="Los escenarios que mueve tu mezcla en la aplicación";
const record=btn("d-btn","Grabar","Graba la mezcla y la descarga en tu equipo",()=>{
  audio();
  if(recorder){recorder.stop();return}
  if(!window.MediaRecorder){say("Este navegador no puede grabar");return}
  const out=ac.createMediaStreamDestination(),parts=[];limiter.connect(out);
  recorder=new MediaRecorder(out.stream);recorder.ondataavailable=e=>parts.push(e.data);
  recorder.onstop=()=>{
    const type=recorder.mimeType,a=el("a");a.href=URL.createObjectURL(new Blob(parts,{type}));
    a.download="Mezcla Resonancia."+(type.includes("mp4")?"mp4":type.includes("ogg")?"ogg":"webm");a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    limiter.disconnect(out);recorder=null;record.textContent="Grabar";record.classList.remove("lit");say("Mezcla guardada en tus descargas");
  };
  recorder.start();record.textContent="Detener grabación";record.classList.add("lit");say("Grabando la mezcla");
});
const header=add(el("div","d-head"),status,specCanvas,add(el("div","d-actions"),stage,record));

const waves=el("div","d-waves");
for(const s of sides){s.wave=el("canvas","d-near");s.wave.setAttribute("aria-hidden","true");waves.append(s.wave)}

function buildDeck(s){
  const root=el("div","d-deck "+s.letter.toLowerCase()),L=s.letter;
  s.title=el("span","d-title");s.time=el("span","d-time");s.bpm=el("span","d-bpm");
  s.over=el("canvas","d-over");s.over.title="Clic para saltar";s.over.setAttribute("aria-label","Canción entera del plato "+L);
  s.over.onpointerdown=e=>{if(s.track){const r=s.over.getBoundingClientRect();seek(s,(e.clientX-r.left)/r.width*s.track.seconds)}};
  s.disc=el("canvas","d-disc");s.disc.title="Arrastra en círculo para mover la canción a mano";s.disc.setAttribute("aria-label","Plato "+L);
  const angle=e=>{const r=s.disc.getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)/(2*Math.PI)};
  s.disc.onpointerdown=e=>{if(!s.track)return;audio();advance(s);s.disc.setPointerCapture(e.pointerId);s.scratch=angle(e);silence(s);run()};
  s.disc.onpointermove=e=>{
    if(s.scratch===null)return;const now=angle(e);let turned=now-s.scratch;turned-=Math.round(turned);s.scratch=now;
    const before=s.pos;s.pos=clamp(s.pos+turned*TURN,0,s.track.seconds-.01);
    // Un grano corto en cada movimiento: así se oye al rayar.
    if(ac.currentTime-s.grain>.035&&Math.abs(s.pos-before)>.004){
      s.grain=ac.currentTime;const g=ac.createBufferSource(),gain=ac.createGain();g.buffer=buffer(s.track);
      g.playbackRate.value=clamp(Math.abs(s.pos-before)/.03,.3,2.5);gain.gain.setValueAtTime(.9,ac.currentTime);gain.gain.linearRampToValueAtTime(0,ac.currentTime+.06);
      g.connect(gain).connect(s.input);g.start(0,s.pos,.06);
    }
  };
  s.disc.onpointerup=s.disc.onpointercancel=()=>{if(s.scratch===null)return;s.scratch=null;if(s.playing)sound(s);paint(s);run()};

  s.speedText=el("span","d-percent","0,0 %");
  s.rangeButton=btn("d-btn mini","±8%","Cuánto recorre el deslizador",()=>{s.range=(s.range+1)%RANGES.length;applyTempo(s)});
  s.tempoDial=dial("vertical",-1,1,0,"Velocidad de la canción del plato "+L,()=>applyTempo(s));
  const speed=add(el("div","d-speed"),el("span","d-cap","Velocidad"),s.tempoDial.c,s.speedText,s.rangeButton);

  s.playButton=btn("d-round go","","Reproducir o pausar el plato "+L,()=>play(s));
  const cue=btn("d-round cue","Cue","Marca de inicio",()=>{
    if(!s.track)return;advance(s);
    if(s.playing){halt(s);s.pos=s.track.cue}else if(Math.abs(s.pos-s.track.cue)>.02)s.track.cue=snap(s,s.pos);
    paint(s);run();
  });
  s.syncButton=btn("d-btn","Sincronizar","Iguala tempo y golpes con "+(L==="A"?"B":"A"),()=>sync(s));
  const fix=el("div","d-fix");fix.hidden=true;
  const grid=btn("d-btn","Rejilla","Corregir las líneas de los golpes de esta canción",()=>{fix.hidden=!fix.hidden;run()});
  const adjust=change=>()=>{if(s.track){advance(s);change(s.track);paint(s);run()}};
  for(const [text,change] of [["÷2",t=>t.bpm/=2],["×2",t=>t.bpm*=2],["BPM −",t=>t.bpm-=.1],["BPM +",t=>t.bpm+=.1],["← 10 ms",t=>t.first-=.01],["10 ms →",t=>t.first+=.01],["Golpe aquí",t=>t.first=s.pos]])fix.append(btn("d-pad",text,"",adjust(change)));
  const transport=add(el("div","d-transport"),s.syncButton,add(el("div","d-main"),cue,s.playButton),grid);

  const row=(name,...pads)=>add(el("div","d-row"),el("span","d-cap",name),add(el("div","d-pads"),...pads));
  s.hotPads=Array.from({length:HOT},(_,i)=>{
    const p=btn("d-pad",String(i+1),"Clic: marcar o saltar. Clic derecho: borrar",()=>{
      if(!s.track)return;advance(s);const at=s.track.hot[i];
      if(at===null)s.track.hot[i]=snap(s,s.pos);else seek(s,at);paint(s);run();
    });
    p.oncontextmenu=e=>{e.preventDefault();if(s.track){s.track.hot[i]=null;paint(s);run()}};
    return p;
  });
  const setLoop=(beats)=>{
    if(!s.track||!beatOf(s))return;advance(s);const len=beats*beatOf(s);
    s.loop=s.loop&&s.loop.beats===beats?null:{beats,length:len,start:s.loop?s.loop.start:clamp(snap(s,s.pos),0,s.track.seconds-len)};
    if(s.loop&&(s.pos<s.loop.start||s.pos>s.loop.start+len))s.pos=s.loop.start;
    if(s.playing)sound(s);paint(s);run();
  };
  s.loopPads=[1,2,4,8].map(n=>{const p=btn("d-pad",String(n),`Repetir ${n} golpes`,()=>setLoop(n));p.dataset.beats=n;return p});
  const roll=(text,fraction)=>{
    const p=btn("d-pad",text,"Mantén pulsado: repite un trocito y al soltar sigue por donde iba");
    const start=()=>{if(!s.playing||s.shadow!==null||!beatOf(s))return;advance(s);const len=fraction*beatOf(s);s.shadow=s.pos;s.loop={beats:0,length:len,start:s.pos};sound(s);p.classList.add("lit")};
    const end=()=>{if(s.shadow===null)return;advance(s);s.pos=Math.min(s.shadow,s.track.seconds-.01);s.shadow=null;s.loop=null;if(s.playing)sound(s);p.classList.remove("lit");paint(s)};
    p.onpointerdown=e=>{p.setPointerCapture(e.pointerId);start()};p.onpointerup=p.onpointercancel=end;
    p.onkeydown=e=>{if((e.key===" "||e.key==="Enter")&&!e.repeat){e.preventDefault();start()}};p.onkeyup=end;
    return p;
  };
  s.echoPad=btn("d-pad","Eco","Eco al ritmo de la canción",()=>{audio();s.echo=!s.echo;mix();paint(s)});
  s.flangerPad=btn("d-pad","Flanger","Barrido de avión",()=>{audio();s.flanger=!s.flanger;mix();paint(s)});
  const brake=btn("d-pad","Freno","La canción se frena como un vinilo y para",()=>{
    if(!s.playing||!s.src)return;advance(s);const t=ac.currentTime,src=s.src,from=performance.now();
    src.playbackRate.setValueAtTime(s.tempo,t);src.playbackRate.linearRampToValueAtTime(.001,t+.9);
    (function slow(){if(s.src!==src)return;s.speed=Math.max(0,1-(performance.now()-from)/900);if(s.speed>0)requestAnimationFrame(slow);else{advance(s);halt(s)}})();
  });
  const spin=btn("d-pad","Atrás","Tirón hacia atrás y para",()=>{
    if(!s.playing)return;advance(s);halt(s);
    const t=s.track,back=ac.createBufferSource();
    if(!t.reverse){t.reverse=ac.createBuffer(1,t.data.length,t.rate);t.reverse.getChannelData(0).set(Float32Array.from(t.data).reverse())}
    back.buffer=t.reverse;back.playbackRate.value=3;back.connect(s.input);back.start(0,t.seconds-s.pos,1.4);
    const from=performance.now(),at=s.pos;(function pull(){const x=Math.min(.45,(performance.now()-from)/1000);if(s.playing)return back.stop();s.pos=Math.max(0,at-x*3);draw();if(x<.45)requestAnimationFrame(pull);else back.stop()})();
  });
  add(root,add(el("div","d-who"),el("span","d-badge",L),s.title,s.time,s.bpm),s.over,add(el("div","d-middle"),s.disc,speed),transport,fix,
    row("Saltos",...s.hotPads),row("Bucles",...s.loopPads),row("Efectos",roll("Roll ¼",.25),roll("Roll ½",.5),s.echoPad,s.flangerPad,brake,spin));
  return root;
}
function applyTempo(s){
  advance(s);const range=RANGES[s.range];s.tempo=1+s.tempoDial.value*range;
  if(s.src)s.src.playbackRate.value=s.tempo;
  s.rangeButton.textContent=`±${range*100|0}%`;mix();paint(s);run();
}
function sync(s){
  const o=other(s);if(!s.track||!o.track||!s.track.bpm||!o.track.bpm){say("Para sincronizar hacen falta dos canciones con un pulso reconocible");return}
  audio();advance(s);advance(o);
  let ratio=o.track.bpm*o.tempo/s.track.bpm;while(ratio>1.5)ratio/=2;while(ratio<.67)ratio*=2;
  while(Math.abs(ratio-1)>RANGES[s.range]&&s.range<RANGES.length-1)s.range++;
  s.tempoDial.set((ratio-1)/RANGES[s.range],true);applyTempo(s);
  const mine=beatOf(s),phase=(((o.pos-o.track.first)/beatOf(o))%1+1)%1;
  seek(s,s.track.first+(Math.round((s.pos-s.track.first)/mine-phase)+phase)*mine);
}

// Mezclador.
const meters=[];
function meter(s){const c=el("canvas","d-meter");c.setAttribute("aria-hidden","true");meters.push({s,c,shown:0});return c}
const knob=(label,d)=>add(el("div","d-knob"),d.c,el("span","d-cap",label));
function strip(s){
  const set=(name,v)=>{s[name]=v;mix()};
  Object.assign(s,{gainValue:1,highValue:1,midValue:1,lowValue:1,filterValue:0,volumeValue:1});
  const col=el("div","d-strip");
  for(const [label,name,min,max,home] of [["Ganancia","gainValue",0,2,1],["Agudos","highValue",0,2,1],["Medios","midValue",0,2,1],["Graves","lowValue",0,2,1],["Filtro","filterValue",-1,1,0]])
    col.append(knob(label,dial("knob",min,max,home,`${label} del plato ${s.letter}`,v=>set(name,v))));
  return col;
}
const general$=dial("knob",0,1.2,.9,"Volumen general",()=>mix()),cross=dial("horizontal",-1,1,0,"Mezcla entre A y B",()=>mix());
function channel(s){
  const phones=btn("d-btn mini",s.letter,"En la aplicación: escuchar este plato en los auriculares");phones.disabled=true;
  return add(el("div","d-channel"),phones,add(el("div","d-fader"),dial("vertical",0,1,1,`Volumen del plato ${s.letter}`,v=>{s.volumeValue=v;mix()}).c,meter(s)));
}
function mix(){
  if(!ac)return;const x=cross.value;general.gain.value=general$.value;
  for(const s of sides){
    const db=v=>v<1?(v-1)*30:(v-1)*9,t=ac.currentTime;
    s.input.gain.value=s.gainValue;s.high.gain.value=db(s.highValue);s.mid.gain.value=db(s.midValue);s.low.gain.value=db(s.lowValue);
    const f=s.filterValue;s.sweep.type=f<-.02?"lowpass":f>.02?"highpass":"allpass";s.sweep.frequency.setTargetAtTime(f<0?18000*Math.pow(.012,-f):40*Math.pow(120,f),t,.01);
    s.vol.gain.value=s.volumeValue;
    const away=s===left?x:-x;s.cross.gain.value=away<=0?1:Math.cos(away*Math.PI/2);
    s.echoSend.gain.value=s.echo?.6:0;s.delay.delayTime.value=Math.min(1.9,.75*(beatOf(s)||.5)/s.tempo);
    s.flangeSend.gain.value=s.flanger?.7:0;
  }
}
const phonesSelect=el("select","d-select");phonesSelect.disabled=true;phonesSelect.title="En la aplicación: segunda salida para preescuchar un plato";phonesSelect.append(el("option","","Auriculares: ninguno"));phonesSelect.setAttribute("aria-label","Auriculares");
const pads=SAMPLES.map((name,i)=>btn("d-pad big",name,"Tecla "+(i+1),()=>fire(i)));
const mixer=add(el("div","d-mixer"),
  add(el("div","d-board"),strip(left),channel(left),add(el("div","d-general"),knob("General",general$),meter(null)),channel(right),strip(right)),
  cross.c,phonesSelect,el("span","d-cap center","Sonidos (teclas 1 a 4)"),add(el("div","d-samples"),...pads));

// Los cuatro sonidos.
function tone(type,points,len,level){
  const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type=type;
  points.forEach(([at,f],i)=>o.frequency[i?"linearRampToValueAtTime":"setValueAtTime"](f,t+at));
  g.gain.setValueAtTime(level,t);g.gain.setValueAtTime(level,t+len-.06);g.gain.linearRampToValueAtTime(0,t+len);
  o.connect(g).connect(master);o.start(t);o.stop(t+len);
}
const FX=[
  ()=>{for(const f of [392,494])tone("sawtooth",[[0,f*.96],[.06,f]],.8,.14)},
  ()=>tone("triangle",[[0,500],[.35,1100],[.7,500],[1.05,1100],[1.4,500]],1.4,.22),
  ()=>{const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain(),t=ac.currentTime;s.buffer=noiseBuffer;s.loop=true;f.type="bandpass";f.Q.value=3;f.frequency.setValueAtTime(200,t);f.frequency.exponentialRampToValueAtTime(8000,t+1.8);g.gain.setValueAtTime(.02,t);g.gain.linearRampToValueAtTime(.5,t+1.8);g.gain.linearRampToValueAtTime(0,t+1.9);s.connect(f).connect(g).connect(master);s.start(t);s.stop(t+1.9)},
  ()=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.frequency.setValueAtTime(130,t);o.frequency.exponentialRampToValueAtTime(32,t+.7);g.gain.setValueAtTime(.8,t);g.gain.exponentialRampToValueAtTime(.001,t+1);o.connect(g).connect(master);o.start(t);o.stop(t+1)}
];
function fire(i){audio();FX[i]();pads[i].classList.add("lit");setTimeout(()=>pads[i].classList.remove("lit"),180)}

/* ---------- biblioteca ---------- */
const mine=new Set();
const lists=el("select","d-select");lists.setAttribute("aria-label","Lista");
for(const n of ["Toda la música","Mi lista"])lists.append(el("option","",n));
const folderName=el("span","d-folder"),search=el("input","d-search"),rows=el("div","d-songs"),empty=el("p","d-empty");
search.type="search";search.setAttribute("aria-label","Buscar");
const picker=el("input");picker.type="file";picker.accept="audio/*";picker.multiple=true;picker.hidden=true;
const choose=btn("d-btn","Elegir canciones","Se abren en tu navegador; no se suben a ningún sitio",()=>picker.click());
const analyseButton=btn("d-btn","Analizar tempo","Calcula el BPM de las canciones que se ven",async()=>{
  const pending=shown().filter(t=>!t.bpm);if(!pending.length){say("Todas las canciones visibles ya tienen BPM");return}
  for(let i=0;i<pending.length;i++){say(`Analizando ${i+1} de ${pending.length}`);await new Promise(r=>setTimeout(r,30));tempoOf(pending[i])}
  say("");list();sides.forEach(paint);run();
});
// El pulso es la distancia a la que la canción más se parece a sí misma.
function tempoOf(t){
  const H=t.wave.low,hop=2,n=Math.min(H.length,WPS*90)/hop|0,onset=new Float32Array(n);
  for(let i=1;i<n;i++)onset[i]=Math.max(0,H[i*hop]-H[(i-1)*hop]);
  const rate=WPS/hop;let best=0,score=0;
  for(let bpm=70;bpm<=180;bpm+=.5){const lag=rate*60/bpm;let sum=0;for(let i=0;i+lag*4<n-1;i++)for(let m=1;m<=4;m++){const x=i+lag*m,j=x|0;sum+=onset[i]*(onset[j]+(onset[j+1]-onset[j])*(x-j))}
    sum*=bpm>=90&&bpm<=160?1.1:1;if(sum>score){score=sum;best=bpm}}
  if(!best)return;t.bpm=best;
  const beat=60/best;let top=0;for(let k=0;k<40;k++){const offset=beat*k/40;let sum=0;for(let at=offset;at*rate<n;at+=beat)sum+=onset[at*rate|0];if(sum>top){top=sum;t.first=offset}}
}
picker.onchange=async()=>{
  audio();const files=[...picker.files].slice(0,30);let bad=0;
  for(let i=0;i<files.length;i++){
    say(`Cargando ${i+1} de ${files.length}`);
    try{
      const decoded=await ac.decodeAudioData(await files[i].arrayBuffer()),data=Float32Array.from(decoded.getChannelData(0));
      songs.push({name:files[i].name.replace(/\.[^.]+$/,""),artist:"",bpm:0,first:0,cue:0,hot:Array(HOT).fill(null),data,rate:decoded.sampleRate,seconds:decoded.duration,wave:analyse(data,decoded.sampleRate),mine:true});
    }catch{bad++}
  }
  picker.value="";say(bad?`No se pudieron abrir ${bad} archivos`:"");list();
};
function load(s,t){
  if(s.playing){say(`El plato ${s.letter} está sonando: páralo antes de cargar otra canción`);return}
  Object.assign(s,{track:t,pos:0,loop:null,shadow:null,speed:1});mix();paint(s);run();say("");
}
const shown=()=>{
  const words=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return songs.filter(t=>(lists.selectedIndex===0||mine.has(t))&&words.every(w=>(t.name+" "+t.artist).toLowerCase().includes(w)));
};
function list(){
  const own=songs.filter(t=>t.mine).length;folderName.textContent=own?`tus canciones (${own}) y la demo`:"demo (2 canciones)";
  const found=shown();rows.replaceChildren(...found.map(t=>{
    const plus=btn("d-pick"+(mine.has(t)?" lit":""),"+","Añadir a Mi lista o quitar",()=>{mine.has(t)?mine.delete(t):mine.add(t);list()});
    return add(el("div","d-song"),btn("d-pick","A","Cargar en el plato A",()=>load(left,t)),btn("d-pick","B","Cargar en el plato B",()=>load(right,t)),plus,
      el("span","name",t.name),el("span","artist",t.artist),el("span","num",t.bpm?fmt(t.bpm).replace(",0",""):""),el("span","num",clock(t.seconds)));
  }));
  empty.textContent=found.length?"":search.value.trim()?"Nada coincide con la búsqueda":"No hay canciones aquí. Elige canciones o añade alguna con +";
}
search.oninput=list;lists.onchange=list;
const columns=add(el("div","d-columns"),el("span","name","Título"),el("span","artist","Artista"),el("span","num","BPM"),el("span","num","Duración"));
const library=add(el("div","d-library"),add(el("div","d-tools"),choose,lists,analyseButton,folderName,add(el("label","d-find"),el("span","","Buscar"),search),picker),columns,rows,empty);

add(desk,add(el("div","d-top"),tabs),header,waves,add(el("div","d-decks"),buildDeck(left),mixer,buildDeck(right)),library);

/* ---------- pintar ---------- */
function paint(s){
  const t=s.track;s.title.textContent=t?t.name:`Arrastra una canción o pulsa ${s.letter}`;
  s.bpm.textContent=t&&t.bpm?`${fmt(t.bpm*s.tempo)} BPM`:"";
  s.time.textContent=t?"-"+clock(Math.max(0,(t.seconds-s.pos)/s.tempo)):"";
  s.speedText.textContent=(s.tempo>1.0005?"+":"")+fmt((s.tempo-1)*100)+" %";
  s.playButton.classList.toggle("on",s.playing);s.playButton.setAttribute("aria-pressed",s.playing);s.playButton.setAttribute("aria-label",(s.playing?"Pausar":"Reproducir")+" el plato "+s.letter);
  s.echoPad.classList.toggle("lit",s.echo);s.flangerPad.classList.toggle("lit",s.flanger);
  s.hotPads.forEach((p,i)=>p.classList.toggle("lit",!!t&&t.hot[i]!==null));
  s.loopPads.forEach(p=>p.classList.toggle("lit",!!s.loop&&s.loop.beats===+p.dataset.beats));
}
const bins=new Uint8Array(512),bands=new Uint8Array(128),shownBands=new Float32Array(48);
function loud(s){
  if(!s||!s.tap)return 0;s.tap.getByteTimeDomainData(bins);let p=0;for(const v of bins)p=Math.max(p,Math.abs(v-128)/128);return p;
}
function draw(){
  readTheme();
  for(const s of sides){
    s.level=loud(s);if(s.playing||s.scratch!==null){const t=s.track;s.time.textContent="-"+clock(Math.max(0,(t.seconds-s.pos)/s.tempo))}
    drawWave(s,s.wave,false);drawWave(s,s.over,true);drawDisc(s);
  }
  for(const m of meters){
    const level=m.s?loud(m.s)*m.s.vol?.gain.value*m.s.cross?.gain.value||0:Math.min(1,(loud(left)*(left.cross?.gain.value||0)+loud(right)*(right.cross?.gain.value||0))*general$.value);
    m.shown=Math.max(clamp((20*Math.log10(Math.max(1e-5,level))+40)/40,0,1),m.shown-.04);
    const sf=surface(m.c);if(!sf)continue;const {g,w,h}=sf,cell=h/16;
    for(let i=0;i<16;i++){g.fillStyle=i<m.shown*16?(i>=14?"#FF6B7A":theme.accent):theme.line;g.fillRect(0,h-(i+1)*cell+1,w,Math.max(1,cell-2))}
  }
  const sf=surface(specCanvas);
  if(sf){
    const {g,w,h}=sf,wide=w/48;if(spectrum)spectrum.getByteFrequencyData(bands);
    for(let i=0;i<48;i++){
      const goal=spectrum?bands[i*2]/255:0;shownBands[i]=Math.max(goal,shownBands[i]-.06);if(shownBands[i]<.03)continue;
      g.fillStyle=tint(theme.accent,.35+.65*shownBands[i]);const tall=Math.max(1.5,shownBands[i]*h);g.fillRect(i*wide,h-tall,Math.max(1,wide-1.5),tall);
    }
  }
  for(const d of dials)d.draw();
}
// Solo se redibuja mientras algo se mueve, y un instante más para que caigan los medidores.
let running=false,until=0;
function frame(){
  for(const s of sides)advance(s);
  draw();
  if(sides.some(s=>s.playing||s.scratch!==null))until=performance.now()+900;
  if(performance.now()<until&&!document.hidden)requestAnimationFrame(frame);else{running=false;sides.forEach(s=>paint(s))}
}
function run(){until=Math.max(until,performance.now()+60);if(!running){running=true;requestAnimationFrame(frame)}}

let inView=false;
new IntersectionObserver(l=>{inView=l[0].isIntersecting;if(inView)run()}).observe(desk);
new ResizeObserver(()=>run()).observe(desk);
addEventListener("keydown",e=>{
  if(!inView||e.repeat||e.ctrlKey||e.metaKey||e.altKey||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  const i=+e.key-1;if(i>=0&&i<4){fire(i);return}
  const action={z:()=>left.playButton.parentElement.firstChild.click(),x:()=>play(left),c:()=>sync(left),n:()=>right.playButton.parentElement.firstChild.click(),m:()=>play(right),",":()=>sync(right)}[e.key.toLowerCase()];
  if(action)action();
});
document.addEventListener("visibilitychange",()=>{if(ac&&!document.hidden)run()});

readTheme();
load(left,songs[0]);load(right,songs[1]);left.pos=songs[0].seconds*.42;right.pos=songs[1].seconds*.22;
list();sides.forEach(paint);run();
})();
