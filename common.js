"use strict";
const $=id=>document.getElementById(id);
const memory={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
const THEMES={"Órbita":["#050A12","#0A121E","#1B3145","#E6F2FA","#8FA9BD","#A9E4FF","#3F6F8F"],"Pizarra":["#0E1114","#14181D","#262E37","#E4E9EE","#8E9AA7","#7FCFC4","#4F7F9F"],"Bosque":["#0C100E","#131A16","#25322A","#E3EBE4","#8FA095","#A3CCA8","#6E9A8A"],"Ámbar":["#110F0A","#191610","#302A1E","#EDE6D8","#A3977F","#DDB06A","#AF7F55"],"Niebla":["#E8EBEE","#F6F7F8","#D2D8DE","#1D252D","#596470","#2C6A88","#7396AA"]};
function setTheme(name){if(!THEMES[name])return;["back","surface","line","text","muted","accent","accent2"].forEach((k,i)=>document.documentElement.style.setProperty("--"+k,THEMES[name][i]));memory.set("tema",name)}
setTheme(memory.get("tema"));

// El movimiento se recuerda al cambiar de pagina. Con las animaciones desactivadas
// en el sistema, todo espera a que se pida.
const saved=memory.get("movimiento");
let paused=saved?saved==="no":matchMedia("(prefers-reduced-motion: reduce)").matches;
// Las pantallas grandes (2K o 4K) reciben el video en 4K; el resto, en 1080p, que pesa menos.
const BIG=innerWidth>=900&&screen.width*devicePixelRatio>=2400&&!navigator.connection?.saveData;
const videoFor=file=>BIG?`video/4k/${file}.mp4`:`video/${file}.mp4`;
if(BIG)for(const v of document.querySelectorAll(".home video"))v.src=videoFor("orbita");
const loops=[...document.querySelectorAll("video.loop")], seen=new Set(), motion=[...document.querySelectorAll(".motion")];
function sync(){
  document.documentElement.classList.toggle("moving",!paused);
  for(const v of loops){if(!paused&&seen.has(v))v.play().catch(()=>{});else v.pause()}
  for(const b of motion)b.textContent=paused?"Ver en movimiento":"Pausar el movimiento";
}
const watch=new IntersectionObserver(list=>{list.forEach(e=>e.isIntersecting?seen.add(e.target):seen.delete(e.target));sync()});
loops.forEach(v=>watch.observe(v));
motion.forEach(b=>b.onclick=()=>{paused=!paused;memory.set("movimiento",paused?"no":"si");sync()});
sync();

const bar=document.querySelector("header"), onTop=!!document.querySelector(".home");
const onScroll=()=>bar.classList.toggle("top",onTop&&scrollY<40);
addEventListener("scroll",onScroll,{passive:true});onScroll();

const reveal=new IntersectionObserver(list=>list.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");reveal.unobserve(e.target)}}),{rootMargin:"0px 0px -8% 0px"});
document.querySelectorAll(".reveal").forEach(e=>reveal.observe(e));

addEventListener("error",e=>{
  const img=e.target;if(!(img instanceof HTMLImageElement))return;
  const n=+(img.dataset.retry||0);if(n>=4)return;img.dataset.retry=n+1;
  const src=img.src.split("?")[0];setTimeout(()=>img.src=src+"?r="+(n+1),400*(n+1));
},true);

// A veces el navegador deja un video congelado (al volver a la pestaña o si el equipo
// va justo). Si deberia moverse y no avanza, se le empuja; si sigue igual, se recarga.
const last=new Map();
setInterval(()=>{
  if(paused||document.hidden)return last.clear();
  for(const v of loops){
    if(!seen.has(v)){last.delete(v);continue}
    const s=last.get(v)||{t:-1,stuck:0};
    if(Math.abs(v.currentTime-s.t)<.01){
      s.stuck++;
      if(s.stuck===1&&v.readyState>0)v.currentTime=(v.currentTime+.1)%(v.duration||12);
      else if(s.stuck>=4){v.load();s.stuck=0}
      v.play().catch(()=>{});
    }else s.stuck=0;
    s.t=v.currentTime;last.set(v,s);
  }
},1200);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){last.clear();sync()}});
