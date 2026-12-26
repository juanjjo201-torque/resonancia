"use strict";
const home=document.querySelector(".home"), sky=home.querySelector("video"), poster=new Image();
poster.src="video/orbita.jpg";
Toque.attach(home,sky,()=>"lens",()=>poster);

// Un brillo sigue al cursor sobre cada tarjeta.
for(const card of document.querySelectorAll(".card-door"))card.addEventListener("pointermove",e=>{
  const r=card.getBoundingClientRect();card.style.setProperty("--x",e.clientX-r.left+"px");card.style.setProperty("--y",e.clientY-r.top+"px");
});

/* ---------- la orbita suena: musica generada aqui mismo y un ecualizador de verdad ---------- */
const FREQS=[31.25,62.5,125,250,500,1000,2000,4000,8000,16000];
const PRESETS={"Plano":[0,0,0,0,0,0,0,0,0,0],"Música":[3,5,3.5,0,-3,-2,0,3,5.5,6.5],"Cine":[5,6,3.5,-.5,-2.5,-.5,1,0,-1.5,-3],"Juegos":[-5,-4,-3.5,-2.5,-1,1.5,4.5,6,4,1]};
let ac,filters,analyser,out,timer=0,playing=false,profile="Música",noise;
const bins=new Uint8Array(1024);
function init(){
  if(ac)return;
  ac=new (window.AudioContext||window.webkitAudioContext)();
  const input=ac.createGain();input.gain.value=.5;let node=input;
  filters=FREQS.map((f,i)=>{const b=ac.createBiquadFilter();b.type="peaking";b.frequency.value=f;b.Q.value=1.41;b.gain.value=PRESETS[profile][i];node.connect(b);return node=b});
  const limit=ac.createDynamicsCompressor();limit.threshold.value=-6;limit.ratio.value=20;limit.knee.value=0;
  analyser=ac.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.8;
  node.connect(limit);limit.connect(analyser);analyser.connect(ac.destination);
  out=input;
  noise=ac.createBuffer(1,ac.sampleRate*.2,ac.sampleRate);const d=noise.getChannelData(0);
  for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
}
function song(){
  const mix=ac.createGain();mix.connect(out);
  const env=(node,t,peak,len,attack=.008)=>{const g=ac.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+attack);g.gain.exponentialRampToValueAtTime(.001,t+len);node.connect(g);g.connect(mix);node.start(t);node.stop(t+len+.02)};
  const tone=(type,f,t,peak,len,attack)=>{const o=ac.createOscillator();o.type=type;o.frequency.value=f;env(o,t,peak,len,attack)};
  const chords=[[220,261.63,329.63],[174.61,220,261.63],[261.63,329.63,392],[196,246.94,293.66]];
  const step=60/96/4;let n=0,next=ac.currentTime+.05;
  const tick=()=>{
    if(next<ac.currentTime)next=ac.currentTime+.05;
    for(;next<ac.currentTime+1.2;next+=step,n++){
      const s=n%16,chord=chords[(n>>4)%4];
      if(s%4===0){const o=ac.createOscillator();o.frequency.setValueAtTime(120,next);o.frequency.exponentialRampToValueAtTime(40,next+.14);env(o,next,.85,.34)}
      if(s%4===2){const h=ac.createBufferSource(),f=ac.createBiquadFilter();h.buffer=noise;f.type="highpass";f.frequency.value=8000;h.connect(f);const g=ac.createGain();g.gain.setValueAtTime(.16,next);g.gain.exponentialRampToValueAtTime(.001,next+.07);f.connect(g);g.connect(mix);h.start(next);h.stop(next+.09)}
      if(s%2===0)tone("triangle",chord[0]/4,next,.3,step*1.8);
      if(s===0)chord.forEach(f=>{tone("sawtooth",f,next,.045,step*16,.5);tone("sine",f*2,next,.05,step*16,.7)});
      if(s%3===0)tone("sine",chord[(n/3|0)%3]*4,next,.07,step*3);
    }
  };
  tick();timer=setInterval(tick,200);
  return mix;
}
let mix=null;
const listen=$("listen"), sound=$("sound"), wave=$("wave");
listen.onclick=()=>{
  if(playing){clearInterval(timer);mix.disconnect();playing=false}
  else{init();ac.resume();mix=song();playing=true;draw()}
  listen.textContent=playing?"Silenciar":"Escuchar la órbita";listen.setAttribute("aria-pressed",playing);
  sound.hidden=!playing;
};
for(const b of sound.children)b.onclick=()=>{
  profile=b.dataset.p;
  for(const o of sound.children)o.setAttribute("aria-pressed",o===b);
  filters.forEach((f,i)=>f.gain.setTargetAtTime(PRESETS[profile][i],ac.currentTime,.05));
};

/* ---------- profundidad con el raton y onda que sigue a la musica ---------- */
let mx=0,my=0,tx=0,ty=0,bass=0;
home.addEventListener("pointermove",e=>{if(paused)return;tx=(e.clientX/innerWidth-.5)*-18;ty=(e.clientY/innerHeight-.5)*-12;if(!playing)ease()});
let easing=false;
function ease(){
  if(easing)return;easing=true;
  (function step(){mx+=(tx-mx)*.08;my+=(ty-my)*.08;place();if(!playing&&Math.abs(tx-mx)+Math.abs(ty-my)>.2)requestAnimationFrame(step);else easing=false})();
}
function place(){sky.style.setProperty("--mx",mx+"px");sky.style.setProperty("--my",my+"px");sky.style.setProperty("--zoom",1.06+bass*.035)}
function draw(){
  const d=Math.min(devicePixelRatio||1,1.5),w=Math.round(wave.clientWidth*d),h=Math.round(wave.clientHeight*d);
  if(wave.width!==w||wave.height!==h){wave.width=w;wave.height=h}
  const g=wave.getContext("2d");g.clearRect(0,0,w,h);
  if(!playing){bass=0;place();return}
  analyser.getByteFrequencyData(bins);
  let low=0;for(let i=1;i<8;i++)low+=bins[i]/255/7;
  bass+=(low*low-bass)*.2;mx+=(tx-mx)*.08;my+=(ty-my)*.08;place();
  // La onda es simetrica: graves en el centro, agudos hacia los lados.
  const count=96,gap=w/count;
  g.lineCap="round";g.lineWidth=Math.max(2,gap*.28);
  for(let i=0;i<count;i++){
    const side=Math.abs(i-(count-1)/2)/(count/2);
    const bin=Math.min(1023,Math.round(2*Math.pow(300,side)));
    const v=Math.pow(bins[bin]/255,1.8),x=(i+.5)*gap;
    g.strokeStyle=`hsla(${34+side*170},90%,70%,${.3+v*.6})`;
    g.beginPath();g.moveTo(x,h-6*d);g.lineTo(x,h-6*d-v*(h-12*d));g.stroke();
  }
  requestAnimationFrame(draw);
}
document.addEventListener("visibilitychange",()=>{if(ac)document.hidden?ac.suspend():ac.resume()});
