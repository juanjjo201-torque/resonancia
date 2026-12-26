"use strict";
// Platos: giran solos con el movimiento activado y se pueden arrastrar.
const decks=[...document.querySelectorAll(".deck")].map((el,i)=>{
  const deck={disc:el.firstElementChild,angle:i*140,speed:0,hold:null};
  const at=e=>{const r=el.getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)*180/Math.PI};
  el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);deck.hold=at(e);deck.speed=0};
  el.onpointermove=e=>{if(deck.hold===null)return;const a=at(e),d=((a-deck.hold+540)%360)-180;deck.angle+=d;deck.speed=d;deck.hold=a};
  el.onpointerup=el.onpointercancel=()=>deck.hold=null;
  return deck;
});
(function spin(){
  for(const d of decks){
    if(d.hold===null){d.speed+=((paused?0:.9)-d.speed)*.04;d.angle+=d.speed}
    d.disc.style.transform=`rotate(${d.angle}deg)`;
  }
  requestAnimationFrame(spin);
})();
