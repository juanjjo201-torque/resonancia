document.documentElement.classList.add("js");
// Nadie puede meter esta pagina dentro de otra para engañar con los clics.
if(window.top!==window.self){document.documentElement.hidden=true;try{window.top.location=window.self.location.href}catch{}}
