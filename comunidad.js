"use strict";
/* ---------- experiencias y apoyo (datos en config.js) ---------- */
const CFG=window.CONFIG||{}, add=(host,tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;host.append(n);return n};
// Solo se habla con Supabase por HTTPS y con una clave que sea pública.
function claveSecreta(k){
  if(k.startsWith("sb_secret_"))return true;
  try{return JSON.parse(atob(k.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role!=="anon"}catch{return false}
}
const BASE=/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(CFG.supabaseUrl||"")?CFG.supabaseUrl.replace(/\/$/,""):"";
const KEY=BASE&&CFG.supabaseKey&&!claveSecreta(CFG.supabaseKey)?CFG.supabaseKey:"";
function api(query,options={}){
  const headers={apikey:KEY,...options.headers};
  if(KEY.startsWith("eyJ"))headers.Authorization="Bearer "+KEY;
  return fetch(BASE+"/rest/v1/experiencias"+query,{...options,headers,referrerPolicy:"strict-origin",signal:AbortSignal.timeout(10000)});
}
// Todo lo que escriben otras personas se pone como texto, nunca como HTML.
function empty(){add($("voices"),"div","Todavía no hay experiencias publicadas. La tuya puede ser la primera.","card empty")}
function show(list){
  if(!list.length)return empty();
  for(const x of list){
    const card=add($("voices"),"div","","card"),n=Math.max(1,Math.min(5,x.estrellas|0));
    add(card,"p","★".repeat(n)).setAttribute("aria-label",n+" de 5 estrellas");add(card,"p",String(x.texto));add(card,"h3",String(x.nombre));
  }
}
if(KEY)api("?select=nombre,estrellas,texto&aprobada=is.true&order=created_at.desc&limit=30").then(r=>r.ok?r.json():[]).then(show).catch(empty);
else empty();
let rating=5;
const stars=[1,2,3,4,5].map(n=>{const b=add($("stars"),"button","★");b.type="button";b.setAttribute("aria-label",n+" estrellas");b.onclick=()=>rate(n);return b});
function rate(n){rating=n;stars.forEach((b,i)=>{b.classList.toggle("on",i<n);b.setAttribute("aria-pressed",i===n-1)})}
rate(5);
const form=$("opinion"),send=form.querySelector("[type=submit]");
if(!KEY){send.disabled=true;$("sent").textContent="El envío de experiencias se activará pronto."}
form.onsubmit=async e=>{
  e.preventDefault();if(!KEY)return;
  const data=new FormData(form),say=text=>$("sent").textContent=text;
  if(data.get("web"))return form.reset(); // casilla trampa: solo la rellenan los robots
  const body={nombre:String(data.get("nombre")||"").trim(),estrellas:rating,texto:String(data.get("texto")||"").trim()};
  if(body.nombre.length<2||body.texto.length<10)return say("Escribe tu nombre y al menos diez letras de experiencia.");
  if(/https?:\/\/|www\./i.test(body.nombre+" "+body.texto))return say("Quita los enlaces para poder enviarlo.");
  send.disabled=true;say("Enviando…");
  try{
    const r=await api("",{method:"POST",body:JSON.stringify(body),headers:{"Content-Type":"application/json",Prefer:"return=minimal"}});
    if(!r.ok)throw 0;
    form.reset();rate(5);say("Gracias. Tu experiencia se revisará antes de publicarse.");
  }catch{say("No se pudo enviar. Inténtalo de nuevo más tarde.")}
  send.disabled=false;
};
const donate=$("donate");
if(/^https:\/\//.test(CFG.donar||"")){donate.href=CFG.donar;donate.rel="noopener noreferrer"}else{donate.textContent="Donaciones muy pronto";donate.setAttribute("aria-disabled","true")}
// En el computador se copia el enlace; en el teléfono se abre el menú de compartir.
$("share").onclick=async()=>{
  const b=$("share"),url=location.origin+location.pathname.replace(/[^/]*$/,"");
  try{
    if(navigator.share&&matchMedia("(pointer:coarse)").matches)await navigator.share({title:"Resonancia",url});
    else{await navigator.clipboard.writeText(url);b.textContent="Enlace copiado"}
  }catch(e){if(e.name!=="AbortError")b.textContent=url}
  setTimeout(()=>{b.textContent="Compartir la página"},4000);
};
