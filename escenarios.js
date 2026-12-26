"use strict";
const SCENES=[
  ["Concierto","concierto","El escenario al fondo, gradas llenas de luces y la multitud delante."],
  ["Fuegos","fuegos","Medellín de noche desde un mirador, con diez tipos de fuego y un metro de fiesta."],
  ["Hiperespacio","hiperespacio","Un túnel de luz que acelera con cada golpe."],
  ["Galaxia","galaxia","Una espiral entre nebulosas que se enciende con los graves."],
  ["Aurora","aurora","La aurora sobre montañas nevadas, con luna, cabaña y un lago que lo refleja todo."],
  ["Órbita","orbita","Un agujero negro y su disco de luz, con la Tierra girando a lo lejos."],
  ["Chimenea","chimenea","Fuego vivo en una chimenea de mármol, con velas y llamas en ámbar, violeta y azul."],
  ["Horizonte","horizonte","Atardecer sobre el mar, con faro, isla de palmeras, velero y montañas."],
  ["Constelación","constelacion","Nebulosas, constelaciones con sus estrellas principales y un observatorio bajo el cielo."],
  ["Columnas","columnas","Dos anillos de columnas que suben y bajan con cada banda."],
  ["Respiración","respiracion","Un ritmo para inhalar, pausar y exhalar."]
];
// Qué hace el clic en cada escenario, en el mismo orden que la lista.
const EFFECTS=[["blast","explosión con chispas"],["firework","un cohete estalla ahí"],["warp","onda de choque"],["swirl","remolino"],["water","gota de agua"],["lens","un agujero negro que curva la luz"],["blast","chispas que saltan"],["water","gota de agua"],["nova","una estrella que estalla"],["shock","onda con chispas"],["drop","gota suave"]];
const shot=$("shot"), box=$("stagebox"), stills={};
const still=name=>{if(!stills[name]){stills[name]=new Image();stills[name].src=`video/${name}.jpg`}return stills[name]};
let current=0;
const touch=Toque.attach(box,shot,()=>EFFECTS[current][0],()=>still(SCENES[current][1]));
const thumbs=SCENES.map(([name,file],i)=>{
  const b=document.createElement("button"),img=new Image();
  img.src=`video/mini/${file}.jpg`;img.alt="";img.width=1280;img.height=720;
  b.append(img,name);b.onclick=()=>choose(i);
  $("strip").append(b);return b;
});
// Las flechas y los bordes difuminados aparecen solo cuando no caben todas.
const strip=$("strip");
function edges(){
  const rest=strip.scrollWidth-strip.clientWidth-strip.scrollLeft;
  $("prev").hidden=strip.scrollLeft<4;$("next").hidden=rest<4;
  strip.classList.toggle("more-left",strip.scrollLeft>=4);strip.classList.toggle("more-right",rest>=4);
}
strip.addEventListener("scroll",edges,{passive:true});addEventListener("resize",edges);new ResizeObserver(edges).observe(strip);
$("prev").onclick=()=>strip.scrollBy({left:-strip.clientWidth*.7,behavior:"smooth"});
$("next").onclick=()=>strip.scrollBy({left:strip.clientWidth*.7,behavior:"smooth"});
strip.addEventListener("wheel",e=>{if(strip.scrollWidth>strip.clientWidth&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){const to=strip.scrollLeft+e.deltaY;if(to>0&&to<strip.scrollWidth-strip.clientWidth){e.preventDefault();strip.scrollLeft=to}}},{passive:false});
function choose(i){
  current=(i+SCENES.length)%SCENES.length;
  const [name,file,text]=SCENES[current];
  thumbs.forEach((b,k)=>b.setAttribute("aria-pressed",k===current));
  if(!shot.src.endsWith("/"+videoFor(file))){shot.poster=`video/${file}.jpg`;shot.src=videoFor(file);sync()}
  shot.setAttribute("aria-label",`Escenario ${name} en movimiento`);
  $("name").textContent=name;$("caption").textContent=text;$("effect").textContent=EFFECTS[current][1];
  touch.clear();still(file);history.replaceState(null,"","#"+file);
  // La miniatura elegida queda a la vista, sin mover la pagina.
  const b=thumbs[current];strip.scrollTo({left:b.offsetLeft-(strip.clientWidth-b.offsetWidth)/2,behavior:"smooth"});
}
choose(Math.max(0,SCENES.findIndex(s=>"#"+s[1]===location.hash)));
$("try").onclick=()=>touch.burst(.5,EFFECTS[current][0]==="water"?.8:.42);
// Sin textos: solo el escenario y un boton para volver.
const clean=on=>{box.classList.toggle("clean",on);$("clean").setAttribute("aria-pressed",on);$("clean").textContent=on?"Mostrar textos":"Ver sin textos"};
$("clean").onclick=()=>clean(!box.classList.contains("clean"));
addEventListener("keydown",e=>{if(e.key==="Escape")clean(false)});
$("full").onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else box.requestFullscreen?.()};
addEventListener("fullscreenchange",()=>$("full").textContent=document.fullscreenElement?"Salir de pantalla completa":"Pantalla completa");
addEventListener("keydown",e=>{if(e.key==="ArrowRight")choose(current+1);if(e.key==="ArrowLeft")choose(current-1)});
