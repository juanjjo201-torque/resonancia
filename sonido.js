"use strict";
const FREQS=[31.25,62.5,125,250,500,1000,2000,4000,8000,16000];
const LABELS=["31","62","125","250","500","1k","2k","4k","8k","16k"];
const PRESETS={"Plano":[0,0,0,0,0,0,0,0,0,0],"Música":[3,5,3.5,0,-3,-2,0,3,5.5,6.5],"Cine":[5,6,3.5,-.5,-2.5,-.5,1,0,-1.5,-3],"Juegos":[-5,-4,-3.5,-2.5,-1,1.5,4.5,6,4,1],"Voz":[-4,-3,-2,-1,0,1,2,2,0,-1],"Noche":[-3,-2,-1,0,0,0,1,1,0,0]};
const MAX=12;
const calm=paused;
const gains=PRESETS["Música"].slice(), shown=gains.slice();
let color={};
function readColors(){const s=getComputedStyle(document.documentElement);for(const k of ["back","line","text","muted","accent","accent2"])color[k]=s.getPropertyValue("--"+k).trim()}

function chips(host,names,active,onPick){
  for(const name of names){
    const b=document.createElement("button");b.textContent=name;b.setAttribute("aria-pressed",name===active);
    b.onclick=()=>{mark(host,name);onPick(name)};host.append(b);
  }
}
function mark(host,name){for(const b of host.children)b.setAttribute("aria-pressed",b.textContent===name)}

chips($("themes"),Object.keys(THEMES),memory.get("tema")||"Órbita",name=>{setTheme(name);readColors()});
chips($("presets"),Object.keys(PRESETS),"Música",name=>PRESETS[name].forEach((v,i)=>setBand(i,v,true)));

// Controles equivalentes para teclado y lectores de pantalla
const inputs=FREQS.map((f,i)=>{
  const r=document.createElement("input");r.type="range";r.min=-MAX;r.max=MAX;r.step=.5;r.value=gains[i];
  r.setAttribute("aria-label",`Banda de ${LABELS[i]} Hz, en decibelios`);
  r.oninput=()=>{setBand(i,+r.value);focused=i};r.onfocus=()=>focused=i;r.onblur=()=>focused=-1;
  $("sliders").append(r);return r;
});

/* ---------- audio ---------- */
let ac,filters=[],input,analyser,source=null,timer=0,mediaEl=null,mediaNode=null,playing=false;
function initAudio(){
  if(ac)return;
  ac=new (window.AudioContext||window.webkitAudioContext)();
  input=ac.createGain();input.gain.value=.55;
  let node=input;
  filters=FREQS.map((f,i)=>{const b=ac.createBiquadFilter();b.type="peaking";b.frequency.value=f;b.Q.value=1.41;b.gain.value=gains[i];node.connect(b);return node=b});
  const limit=ac.createDynamicsCompressor();limit.threshold.value=-6;limit.ratio.value=20;limit.knee.value=0;
  analyser=ac.createAnalyser();analyser.fftSize=4096;analyser.smoothingTimeConstant=.78;
  node.connect(limit);limit.connect(analyser);analyser.connect(ac.destination);
}
function setBand(i,v,preset){
  gains[i]=Math.max(-MAX,Math.min(MAX,v));inputs[i].value=gains[i];
  if(filters[i])filters[i].gain.setTargetAtTime(gains[i],ac.currentTime,.03);
  if(!preset)mark($("presets"),"");
}

// Bucle musical generado en el momento (no usa ningún archivo)
function makeDemo(){
  const out=ac.createGain();out.connect(input);
  const noise=ac.createBuffer(1,ac.sampleRate*.2,ac.sampleRate),d=noise.getChannelData(0);
  for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const env=(node,t,peak,len)=>{const g=ac.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+.008);g.gain.exponentialRampToValueAtTime(.001,t+len);node.connect(g);g.connect(out);node.start(t);node.stop(t+len+.02)};
  const tone=(type,f,t,peak,len)=>{const o=ac.createOscillator();o.type=type;o.frequency.value=f;env(o,t,peak,len)};
  const chords=[[220,261.63,329.63],[174.61,220,261.63],[261.63,329.63,392],[196,246.94,293.66]];
  const step=60/108/4;let n=0,next=ac.currentTime+.05;
  const tick=()=>{
    if(next<ac.currentTime)next=ac.currentTime+.05;
    for(;next<ac.currentTime+1.2;next+=step,n++){
      const s=n%16,chord=chords[(n>>4)%4];
      if(s%4===0){const o=ac.createOscillator();o.frequency.setValueAtTime(130,next);o.frequency.exponentialRampToValueAtTime(42,next+.12);env(o,next,.9,.3)}
      if(s%4===2){const h=ac.createBufferSource(),f=ac.createBiquadFilter();h.buffer=noise;f.type="highpass";f.frequency.value=7000;h.connect(f);const g=ac.createGain();g.gain.setValueAtTime(.3,next);g.gain.exponentialRampToValueAtTime(.001,next+.09);f.connect(g);g.connect(out);h.start(next);h.stop(next+.1)}
      if(s%2===0)tone("triangle",chord[0]/4,next,.35,step*1.8);
      if(s===0)chord.forEach(f=>tone("sawtooth",f,next,.07,step*15));
      tone("sine",chord[[0,1,2,1][n%4]]*4,next,.06,step*1.4);
    }
  };
  tick();timer=setInterval(tick,200);
  return out;
}
function stop(){
  clearInterval(timer);
  if(source){source.disconnect();source=null}
  if(mediaEl)mediaEl.pause();
  playing=false;$("play").textContent="Escuchar la demo";$("play").setAttribute("aria-pressed","false");
}
function started(label){playing=true;$("play").textContent=label;$("play").setAttribute("aria-pressed","true")}
$("play").onclick=()=>{
  if(playing){stop();return}
  initAudio();ac.resume();source=makeDemo();started("Detener");
};
$("pick").onclick=()=>$("file").click();
$("file").onchange=()=>{
  const file=$("file").files[0];if(!file)return;
  stop();initAudio();ac.resume();
  if(!mediaEl){mediaEl=new Audio();mediaEl.loop=true;mediaNode=ac.createMediaElementSource(mediaEl);mediaNode.connect(input)}
  else URL.revokeObjectURL(mediaEl.src);
  mediaEl.src=URL.createObjectURL(file);
  mediaEl.play().then(()=>{started("Detener");$("status").textContent="Sonando: "+file.name},
    ()=>{$("status").textContent="El navegador no puede reproducir ese archivo. Prueba con un MP3 o WAV."});
  $("file").value="";
};

/* ---------- espectro ---------- */
let bins=new Uint8Array(2048);
function level(f){ // 0..1 en la frecuencia f
  if(!playing||!analyser)return 0;
  const i=Math.min(bins.length-1,Math.max(1,Math.round(f/ac.sampleRate*analyser.fftSize)));
  return (bins[i]/255)**1.6;
}

/* ---------- ecualizador circular ---------- */
const orbit=$("orbit");let focused=-1,drag=-1;
function fit(c){
  const r=c.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2),w=Math.round(r.width*d),h=Math.round(r.height*d);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  const g=c.getContext("2d");g.setTransform(d,0,0,d,0,0);return [g,r.width,r.height];
}
const angle=i=>-Math.PI/2+i/10*Math.PI*2; // 31 Hz arriba, sentido del reloj
function geo(w){return {c:w/2,zero:w*.235,span:w*.11}}
const radius=(G,v)=>G.zero+v/MAX*G.span;
function curve(g,G,values){ // spline cerrado entre las diez bandas
  const p=values.map((v,i)=>[G.c+Math.cos(angle(i))*radius(G,v),G.c+Math.sin(angle(i))*radius(G,v)]);
  g.beginPath();g.moveTo(p[0][0],p[0][1]);
  for(let i=0;i<10;i++){
    const a=p[(i+9)%10],b=p[i],c=p[(i+1)%10],d=p[(i+2)%10];
    g.bezierCurveTo(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,c[0],c[1]);
  }
}
function drawOrbit(t){
  const [g,w]=fit(orbit),G=geo(w);g.clearRect(0,0,w,w);
  g.lineCap="round";
  // corona de espectro, alineada en frecuencia con las bandas
  const N=110;g.strokeStyle=color.accent;g.lineWidth=Math.max(2,w*.0065);
  for(let k=0;k<N;k++){
    const pos=k/N*10,a=-Math.PI/2+k/N*Math.PI*2;
    const idle=calm?.18:.18+.12*Math.sin(t/900+k*.23)*Math.sin(t/1700-k*.09);
    let v=playing?level(31.25*2**(pos>9.5?(10-pos)*19-.5:pos)):idle;
    const r0=w*.385,r1=r0+w*.012+v*w*.095;
    g.globalAlpha=.4+Math.min(.6,v);
    g.beginPath();g.moveTo(G.c+Math.cos(a)*r0,G.c+Math.sin(a)*r0);g.lineTo(G.c+Math.cos(a)*r1,G.c+Math.sin(a)*r1);g.stroke();
  }
  g.globalAlpha=1;
  g.setLineDash([3,6]);g.lineWidth=1;g.strokeStyle=color.accent2;g.beginPath();g.arc(G.c,G.c,G.zero,0,Math.PI*2);g.stroke();g.setLineDash([]);
  g.strokeStyle=color.line;
  for(let i=0;i<10;i++){const a=angle(i);g.beginPath();g.moveTo(G.c+Math.cos(a)*radius(G,-MAX),G.c+Math.sin(a)*radius(G,-MAX));g.lineTo(G.c+Math.cos(a)*radius(G,MAX),G.c+Math.sin(a)*radius(G,MAX));g.stroke()}
  for(let i=0;i<10;i++)shown[i]+=(gains[i]-shown[i])*(calm?1:.16);
  curve(g,G,shown);g.fillStyle=color.accent;g.globalAlpha=.1;g.fill();g.globalAlpha=1;g.strokeStyle=color.accent;g.lineWidth=2;g.stroke();
  g.textAlign="center";g.textBaseline="middle";g.font=`${Math.max(10,w*.022)}px "Segoe UI",sans-serif`;
  for(let i=0;i<10;i++){
    const a=angle(i),r=radius(G,shown[i]),x=G.c+Math.cos(a)*r,y=G.c+Math.sin(a)*r,on=i===drag||i===focused;
    g.beginPath();g.arc(x,y,on?10:6.5,0,Math.PI*2);g.fillStyle=on?color.accent:color.back;g.fill();g.stroke();
    g.fillStyle=color.muted;g.fillText(LABELS[i],G.c+Math.cos(a)*w*.368,G.c+Math.sin(a)*w*.368);
  }
  const i=drag>=0?drag:focused;
  g.fillStyle=color.text;g.font=`300 ${w*.05}px "Segoe UI",sans-serif`;
  if(i>=0)g.fillText(`${gains[i]>0?"+":""}${gains[i].toFixed(1).replace(".",",")} dB`,G.c,G.c);
  else{g.strokeStyle=color.accent;g.lineWidth=w*.014;for(const [dx,h] of [[-.045,.03],[0,.063],[.045,.043]]){g.beginPath();g.moveTo(G.c+dx*w,G.c-h*w);g.lineTo(G.c+dx*w,G.c+h*w);g.stroke()}}
}
function pointer(e){const r=orbit.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top,geo(r.width)]}
function move(e){
  const [x,y,G]=pointer(e),a=angle(drag);
  const along=(x-G.c)*Math.cos(a)+(y-G.c)*Math.sin(a);
  setBand(drag,Math.round((along-G.zero)/G.span*MAX*2)/2);
}
function hit(e){
  const [x,y,G]=pointer(e);
  let best=-1,dist=28;
  for(let i=0;i<10;i++){const r=radius(G,gains[i]),d=Math.hypot(x-G.c-Math.cos(angle(i))*r,y-G.c-Math.sin(angle(i))*r);if(d<dist){dist=d;best=i}}
  return best;
}
orbit.onpointerdown=e=>{drag=hit(e);if(drag>=0){orbit.setPointerCapture(e.pointerId);move(e)}};
orbit.onpointermove=e=>{if(drag>=0)move(e)};
orbit.onpointerup=orbit.onpointercancel=()=>drag=-1;
orbit.ondblclick=e=>{const i=hit(e);if(i>=0)setBand(i,0)};
// En pantallas táctiles, fuera de los puntos se puede desplazar la página
orbit.addEventListener("touchstart",e=>{if(hit(e.touches[0])>=0)e.preventDefault()},{passive:false});
orbit.style.touchAction="pan-y";

/* ---------- cadena de sonido y cifras ---------- */
const steps=[...document.querySelectorAll(".chain button")];
function explain(b){steps.forEach(s=>s.setAttribute("aria-pressed",s===b));$("step").innerHTML="";const n=document.createElement("b");n.textContent=b.textContent+". ";$("step").append(n,b.dataset.text)}
steps.forEach(b=>b.onclick=b.onmouseenter=b.onfocus=()=>explain(b));
explain(steps[2]);
for(const card of document.querySelectorAll(".stats div"))card.onpointermove=e=>{const r=card.getBoundingClientRect();card.style.setProperty("--x",e.clientX-r.left+"px");card.style.setProperty("--y",e.clientY-r.top+"px")};
const counting=new IntersectionObserver(list=>list.forEach(e=>{
  if(!e.isIntersecting)return;counting.unobserve(e.target);
  if(paused)return;
  const b=e.target,{count,pre="",post=""}=b.dataset,start=performance.now();
  (function up(now){const k=Math.max(0,Math.min(1,(now-start)/1200));b.textContent=pre+Math.round(count*(1-(1-k)**3))+post;if(k<1)requestAnimationFrame(up)})(start);
}),{threshold:.6});
document.querySelectorAll("[data-count]").forEach(b=>counting.observe(b));

/* ---------- bucle: solo dibuja lo que está en pantalla ---------- */
const visible=new Set();
const io=new IntersectionObserver(list=>list.forEach(e=>e.isIntersecting?visible.add(e.target.id):visible.delete(e.target.id)));
io.observe(orbit);
readColors();
(function frame(t=0){
  if(playing)analyser.getByteFrequencyData(bins);
  if(visible.has("orbit"))drawOrbit(t);
  requestAnimationFrame(frame);
})();
