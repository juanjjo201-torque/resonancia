"use strict";
// Los efectos de clic de la aplicación, sobre los videos de la página: la misma deformación
// (gota, remolino, lente, onda) y las mismas partículas.
window.Toque = (() => {
  const LIFE = 2, GAP = 340, MAX = 4;
  const BEND = { water: 0, drop: 0, swirl: 1, lens: 2, blast: 3, warp: 3, nova: 3, shock: 3, firework: -1 };
  const VERTEX = "attribute vec2 a;varying vec2 uv;void main(){uv=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}";
  const FRAGMENT = `
precision mediump float;
varying vec2 uv;
uniform sampler2D picture;
uniform vec4 T[4];          // x, y, edad, fuerza
uniform vec4 K;             // ancho/alto, tipo, achatado
uniform vec4 C;             // recorte del video: escala y origen
void main(){
  vec2 move = vec2(0.);
  float light = 0., hole = 0., rim = 0., split = 0.;
  for (int i = 0; i < 4; i++) {
    vec4 t = T[i];
    if (t.w <= 0.) continue;
    float flatness = t.y > .6 ? K.z : 1.;
    vec2 d = (uv - t.xy) * vec2(K.x, flatness);
    float r = length(d) + .0001;
    vec2 way = d / r;
    float age = t.z;
    if (K.y < .5) {
      float front = age * .42;
      float env = clamp((front - r) * 40. + 1., 0., 1.) * exp(-max(front - r, 0.) * 8.) * exp(-age * 1.5) * t.w;
      float wave = sin((front - r) * 95.) * env;
      move += way * wave * .022 / vec2(1., flatness);
      light += wave * .32;
    } else if (K.y < 1.5) {
      float turn = 5. * t.w * exp(-age * 1.5) * clamp(age * 5., 0., 1.) * exp(-r * r * 26.);
      float s = sin(turn), c = cos(turn);
      move += vec2(d.x * c - d.y * s, d.x * s + d.y * c) - d;
      light += turn * .02 * sin(atan(d.y, d.x) * 5. + r * 90. - age * 9.);
    } else if (K.y < 2.5) {
      float size = .075 * t.w * clamp(age * 5., 0., 1.) * clamp((2. - age) * 1.6, 0., 1.);
      move -= way * min(size * size / r, r * 2.) * exp(-r * 4.);
      hole = max(hole, clamp((size * .62 - r) * 300., 0., 1.));
      float e = (r - size * .72) * 190.;
      rim += exp(-e * e) * clamp(size * 30., 0., 1.);
    } else {
      float e = (r - age * 1.05) * 17.;
      float band = exp(-e * e) * exp(-age * 2.) * t.w;
      move -= way * band * .055;
      split += band;
      light += band * .16;
    }
  }
  vec2 at = move / vec2(K.x, 1.);
  vec2 p = (uv + at) * C.xy + C.zw;
  vec3 col = texture2D(picture, p).rgb;
  float k = clamp(split * 4., 0., 1.);
  col.r = mix(col.r, texture2D(picture, (uv + at * 1.45) * C.xy + C.zw).r, k);
  col.b = mix(col.b, texture2D(picture, (uv + at * .55) * C.xy + C.zw).b, k);
  col += light * vec3(.75, .88, 1.);
  col = mix(col, vec3(0.), hole);
  col += vec3(1., .7, .36) * rim * (1. - hole);
  gl_FragColor = vec4(col, 1.);
}`;

  const between = (a, b) => a + Math.random() * (b - a);

  // host: la caja donde se hace clic; video: lo que se deforma; still(): imagen de reserva.
  function attach(host, video, styleOf, still) {
    const bend = document.createElement("canvas"), dust = document.createElement("canvas");
    for (const c of [bend, dust]) {
      c.className = "toque";
      c.setAttribute("aria-hidden", "true");
    }
    video.after(bend, dust);
    bend.hidden = dust.hidden = true;

    let gl = null, program = null, broken = false;
    function init() {
      if (gl || broken) return;
      gl = bend.getContext("webgl", { antialias: false });
      if (!gl) { broken = true; return; }
      program = gl.createProgram();
      for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, code);
        gl.compileShader(s);
        gl.attachShader(program, s);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { broken = true; return; }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(program, "a");
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
    }

    let touches = [], bits = [], style = "drop", last = 0, before = 0, running = false;

    function scatter(kind, x, y, count, speed, hue) {
      for (let i = 0; i < count; i++) {
        const a = between(0, Math.PI * 2), v = speed * Math.sqrt(Math.random()), life = between(.6, 1.5);
        bits.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, full: life, size: between(.002, .006), hue: hue + between(-18, 43) });
      }
    }
    function splash(x, y) {
      for (let i = 0; i < 34; i++) {
        const a = -Math.PI / 2 + between(-1.1, 1.1), v = between(.12, .42), life = between(.5, 1);
        bits.push({ kind: "drop", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, full: life, size: between(.0022, .0055) });
      }
    }
    function rocket(x, y, hue) {
      for (let i = 0; i < 190; i++) {
        const a = between(0, Math.PI * 2), v = .42 * Math.sqrt(Math.random()), life = between(1, 1.8);
        bits.push({ kind: "ember", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, full: life, size: between(.002, .004), hue: hue + (i % 5 ? 0 : 45) });
      }
    }

    // px, py entre 0 y 1 dentro de la caja.
    function burst(px, py) {
      const now = performance.now();
      if (now - last < GAP) return;
      last = now;
      const next = styleOf(), r = host.getBoundingClientRect(), x = px * r.width / r.height, hue = between(0, 360);
      if (next !== style) touches = [];
      style = next;
      if (touches.length === MAX) touches.shift();
      touches.push({ x: px, y: py, age: 0 });
      if (style === "water") splash(x, py);
      if (style === "blast") scatter("ember", x, py, 150, .75, hue);
      if (style === "nova") scatter("star", x, py, 90, .5, hue);
      if (style === "swirl") scatter("star", x, py, 45, .22, hue);
      if (style === "warp") scatter("star", x, py, 55, .8, 200);
      if (style === "shock") scatter("ember", x, py, 70, .55, hue);
      if (style === "firework") rocket(x, py, hue);
      bits.length = Math.min(bits.length, 520);
      if (!running) { running = true; before = now; requestAnimationFrame(frame); }
    }

    function drawPicture(w, h, aspect) {
      const kind = BEND[style];
      if (kind < 0 || !touches.length) return false;
      init();
      if (broken) return false;
      const source = video.readyState >= 2 ? video : still();
      const sw = source.videoWidth || source.naturalWidth, sh = source.videoHeight || source.naturalHeight;
      if (!sw) return false;
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source); }
      catch { broken = true; return false; }   // abierta desde un archivo: quedan las partículas
      // Mismo recorte que object-fit: cover.
      const scale = Math.max(w / sw, h / sh), cx = w / (sw * scale), cy = h / (sh * scale);
      const points = new Float32Array(16);
      touches.forEach((t, i) => points.set([t.x, t.y, t.age,
        Math.min(1, (LIFE - t.age) * 2) * (style === "drop" ? .75 : style === "nova" ? .7 : 1)], i * 4));
      gl.viewport(0, 0, w, h);
      gl.uniform4fv(gl.getUniformLocation(program, "T"), points);
      gl.uniform4f(gl.getUniformLocation(program, "K"), aspect, kind, style === "water" ? 2.6 : 1, 0);
      gl.uniform4f(gl.getUniformLocation(program, "C"), cx, cy, (1 - cx) / 2, (1 - cy) / 2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }

    function frame(now) {
      const dt = Math.min(.05, Math.max(0, (now - before) / 1000));
      before = now;
      for (const t of touches) t.age += dt;
      touches = touches.filter(t => t.age < LIFE);
      for (const b of bits) {
        b.life -= dt;
        const drag = Math.max(0, 1 - (b.kind === "drop" ? .4 : 2) * dt);
        b.vx *= drag;
        b.vy = b.vy * drag + (b.kind === "drop" ? .85 : b.kind === "ember" ? .28 : 0) * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      bits = bits.filter(b => b.life > 0);

      const r = host.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.5);
      const w = Math.round(Math.min(r.width * d, 1440)), h = Math.round(w * r.height / r.width);
      for (const c of [bend, dust]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      bend.hidden = !drawPicture(w, h, r.width / r.height);

      const g = dust.getContext("2d");
      g.clearRect(0, 0, w, h);
      g.lineCap = "round";
      g.globalCompositeOperation = "lighter";
      for (const b of bits) {
        const fade = Math.max(0, b.life / b.full), x = b.x * h, y = b.y * h, size = b.size * h;
        const colour = b.kind === "drop" ? "#bee1ff" : `hsl(${b.hue} 90% ${b.kind === "star" ? 75 : 45 + 25 * fade}%)`;
        g.strokeStyle = g.fillStyle = colour;
        g.globalAlpha = fade;
        g.beginPath();
        if (b.kind === "star") {
          const arm = size * (1 + 1.6 * Math.abs(Math.sin(b.life * 9)));
          g.lineWidth = 1.4;
          g.moveTo(x - arm, y); g.lineTo(x + arm, y);
          g.moveTo(x, y - arm); g.lineTo(x, y + arm);
          g.stroke();
        } else {
          const tail = b.kind === "drop" ? .025 : .05;
          g.lineWidth = b.kind === "drop" ? size : size * fade + 1;
          g.moveTo(x - b.vx * h * tail, y - b.vy * h * tail); g.lineTo(x, y);
          g.stroke();
        }
        g.beginPath();
        g.arc(x, y, size * .6, 0, Math.PI * 2);
        g.fill();
      }
      dust.hidden = !bits.length;
      if (touches.length || bits.length) requestAnimationFrame(frame);
      else { running = false; bend.hidden = dust.hidden = true; }
    }

    host.addEventListener("click", e => {
      if (e.target.closest("a,button,input,label")) return;
      const r = host.getBoundingClientRect();
      burst((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    });
    return { burst, clear() { touches = []; bits = []; } };
  }
  return { attach };
})();
