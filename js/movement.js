// Easter egg: tap the analog clock's face to look inside.
// A 3D, pixel-rendered clock movement whose gear train is driven by the real time:
//   mainspring barrel → centre wheel (minutes) → third → fourth (seconds) → escape wheel
//   → pallet fork ↔ balance wheel, plus the 12:1 motion works for the hour hand.
// Every ratio is real, every mesh is phased so the teeth interlock, and the escapement
// releases the train one tick per second, in step with the balance.

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
const MOD = 0.05; // gear module: pitch radius = MOD * teeth / 2

const COL = {
  barrel: "#8e6a9e", centre: "#f3b52e", third: "#2f9e5b", fourth: "#3e7bf0",
  escape: "#ea4a3b", steel: "#a7adb5", dark: "#2b2b27", gold: "#f3b52e",
  cream: "#efe6cf", plate: "#e6d8b8", ruby: "#c8243c", hand: "#232320", red: "#ea4a3b",
  spring: "#3e7bf0", dial: "#fffdf7",
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/* ---------------- geometry (non-indexed triangles) ---------------- */
function G() { return { p: [], n: [] }; }
function tri(g, a, b, c, n) { g.p.push(...a, ...b, ...c); g.n.push(...n, ...n, ...n); }
function quad(g, a, b, c, d, n) { tri(g, a, b, c, n); tri(g, a, c, d, n); }

// extrude a ring between an outer profile (CCW points) and an inner circle
function ring(g, prof, ri, z0, z1) {
  const N = prof.length;
  for (let i = 0; i < N; i++) {
    const P = prof[i], Pn = prof[(i + 1) % N];
    const a = Math.atan2(P[1], P[0]), an = Math.atan2(Pn[1], Pn[0]);
    const Q = [Math.cos(a) * ri, Math.sin(a) * ri], Qn = [Math.cos(an) * ri, Math.sin(an) * ri];
    quad(g, [P[0], P[1], z1], [Pn[0], Pn[1], z1], [Qn[0], Qn[1], z1], [Q[0], Q[1], z1], [0, 0, 1]);
    quad(g, [P[0], P[1], z0], [Q[0], Q[1], z0], [Qn[0], Qn[1], z0], [Pn[0], Pn[1], z0], [0, 0, -1]);
    const dx = Pn[0] - P[0], dy = Pn[1] - P[1], l = Math.hypot(dx, dy) || 1;
    quad(g, [P[0], P[1], z0], [Pn[0], Pn[1], z0], [Pn[0], Pn[1], z1], [P[0], P[1], z1], [dy / l, -dx / l, 0]);
    if (ri > 0.001) {
      const m = (a + an) / 2;
      quad(g, [Q[0], Q[1], z0], [Q[0], Q[1], z1], [Qn[0], Qn[1], z1], [Qn[0], Qn[1], z0], [-Math.cos(m), -Math.sin(m), 0]);
    }
  }
  return g;
}
// convex polygon prism (fan caps)
function prism(g, pts, z0, z1) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  for (let i = 0; i < pts.length; i++) {
    const P = pts[i], Pn = pts[(i + 1) % pts.length];
    tri(g, [cx, cy, z1], [P[0], P[1], z1], [Pn[0], Pn[1], z1], [0, 0, 1]);
    tri(g, [cx, cy, z0], [Pn[0], Pn[1], z0], [P[0], P[1], z0], [0, 0, -1]);
    const dx = Pn[0] - P[0], dy = Pn[1] - P[1], l = Math.hypot(dx, dy) || 1;
    quad(g, [P[0], P[1], z0], [Pn[0], Pn[1], z0], [Pn[0], Pn[1], z1], [P[0], P[1], z1], [dy / l, -dx / l, 0]);
  }
  return g;
}
// a bar from a to b of width w
function bar(g, a, b, w, z0, z1) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
  return prism(g, [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], z0, z1);
}
const circle = (r, seg = 72) => Array.from({ length: seg }, (_, i) => [Math.cos((i / seg) * TAU) * r, Math.sin((i / seg) * TAU) * r]);
function gearProfile(n) {
  const r = (MOD * n) / 2, s = TAU / n, root = r - 1.25 * MOD, tip = r + MOD;
  const out = [];
  const at = (rad, a) => out.push([Math.cos(a) * rad, Math.sin(a) * rad]);
  for (let k = 0; k < n; k++) { // tooth centred on k*s
    const c = k * s;
    at(root, c - 0.5 * s); at(root, c - 0.24 * s); at(tip, c - 0.11 * s); at(tip, c + 0.11 * s); at(root, c + 0.24 * s);
  }
  return out;
}
function escapeProfile(n, r) {
  const s = TAU / n, root = r * 0.78, out = [];
  const at = (rad, a) => out.push([Math.cos(a) * rad, Math.sin(a) * rad]);
  for (let k = 0; k < n; k++) {
    const c = k * s;
    at(root, c - 0.45 * s); at(r * 0.9, c - 0.2 * s); at(r, c - 0.03 * s); at(r, c + 0.05 * s); at(root, c + 0.1 * s);
  }
  return out;
}
// a spoked wheel, or a solid pinion for small tooth counts
function wheel(n, t, spokes = 4) {
  const g = G(), r = (MOD * n) / 2;
  if (n <= 16) return ring(g, gearProfile(n), 0, -t / 2, t / 2);
  const rim = r - 1.25 * MOD - Math.max(0.06, r * 0.1);
  ring(g, gearProfile(n), rim, -t / 2, t / 2);
  const hub = Math.max(0.09, r * 0.14);
  ring(g, circle(hub, 40), 0, -t / 2 - 0.01, t / 2 + 0.01);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU + 0.3;
    bar(g, [Math.cos(a) * hub * 0.6, Math.sin(a) * hub * 0.6], [Math.cos(a) * (rim + 0.02), Math.sin(a) * (rim + 0.02)], Math.max(0.05, r * 0.09), -t / 2 + 0.01, t / 2 - 0.01);
  }
  return g;
}
const rod = () => ring(G(), circle(0.045, 28), 0, 0, 1);

/* ---------------- tiny mat4 (column-major) ---------------- */
function persp(f, asp, n, fa) {
  const t = 1 / Math.tan(f / 2);
  return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0];
}
function lookAt(e, c, u) {
  let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; let l = Math.hypot(...z); z = z.map((v) => v / l);
  let x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]]; l = Math.hypot(...x); x = x.map((v) => v / l);
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const d = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1];
}
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s;
  }
  return o;
}
const M = (x, y, z, ang = 0, sx = 1, sy = 1, sz = 1) => {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [c * sx, s * sx, 0, 0, -s * sy, c * sy, 0, 0, 0, 0, sz, 0, x, y, z, 1];
};

/* ---------------- shaders ---------------- */
const VS = `#version 300 es
in vec3 aPos; in vec3 aNor;
uniform mat4 uM, uVP;
out vec3 vN; out vec3 vW;
void main(){ vec4 w = uM * vec4(aPos,1.0); vW = w.xyz; vN = mat3(uM) * aNor; gl_Position = uVP * w; }`;
const FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vW;
uniform vec3 uCol, uEye; uniform float uMetal, uId, uNight;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oNor;
void main(){
  vec3 n = normalize(vN); vec3 v = normalize(uEye - vW);
  if (dot(n, v) < 0.0) n = -n;
  vec3 l = normalize(vec3(-0.45, 0.75, 0.6));
  float d = dot(n, l);
  float band = mix(0.66, 0.83, smoothstep(0.09, 0.15, d));
  band = mix(band, 1.0, smoothstep(0.52, 0.58, d));
  vec3 h = normalize(l + v);
  float sp = pow(max(dot(n, h), 0.0), 36.0);
  vec3 c = uCol * band + smoothstep(0.5, 0.6, sp) * vec3(0.22 + 0.25 * uMetal);
  c = mix(c, c * vec3(0.72, 0.76, 0.95), uNight * 0.45);
  oCol = vec4(c, 1.0);
  oNor = vec4(n * 0.5 + 0.5, uId);
}`;
const QVS = `#version 300 es
out vec2 vUV;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUV = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const QFS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uC, uN, uD; uniform vec2 uLow; uniform float uNight; uniform vec2 uNF; uniform int uK; uniform int uW; uniform float uS;
out vec4 o;
float lin(float d){ float z = d * 2.0 - 1.0; return (2.0 * uNF.x * uNF.y) / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
vec3 shade(ivec2 p) {
  ivec2 mx = ivec2(uLow) - 1;
  float d0 = texelFetch(uD, p, 0).r;
  vec3 ink = mix(vec3(0.086,0.086,0.078), vec3(0.02,0.02,0.035), uNight);
  ivec2 dirs[4] = ivec2[4](ivec2(1,0), ivec2(-1,0), ivec2(0,1), ivec2(0,-1));
  if (d0 >= 1.0) {
    for (int w = 1; w <= 4; w++) { if (w > uW) break;
      for (int i = 0; i < 4; i++) { ivec2 q = clamp(p + dirs[i] * w, ivec2(0), mx); if (texelFetch(uD, q, 0).r < 1.0) return ink; } }
    vec2 uv = vec2(p) / uLow;
    vec3 a = mix(vec3(0.968,0.956,0.925), vec3(0.075,0.082,0.12), uNight);
    vec3 b = mix(vec3(0.915,0.898,0.85), vec3(0.11,0.12,0.17), uNight);
    vec3 bg = mix(a, b, smoothstep(0.2, 1.3, length(uv - vec2(0.5, 0.55)) * 1.4));
    ivec2 c = ivec2(vec2(p) / uS);
    if (c.x % 14 == 0 && c.y % 14 == 0) bg *= mix(0.92, 1.3, uNight);
    return bg;
  }
  float l0 = lin(d0);
  vec4 n0 = texelFetch(uN, p, 0);
  for (int w = 1; w <= 4; w++) { if (w > uW) break;
    for (int i = 0; i < 4; i++) {
      ivec2 q = clamp(p + dirs[i] * w, ivec2(0), mx);
      float dq = texelFetch(uD, q, 0).r;
      if (dq >= 1.0) continue;
      float lq = lin(dq);
      vec4 nq = texelFetch(uN, q, 0);
      bool farther = lq - l0 > 0.05 + l0 * 0.01;
      bool fwd = i % 2 == 0;
      bool crease = fwd && dot(n0.xyz * 2.0 - 1.0, nq.xyz * 2.0 - 1.0) < 0.55;
      bool part = fwd && abs(n0.a - nq.a) > 0.002 && abs(lq - l0) > 0.015;
      if (farther || crease || part) return ink;
    }
  }
  return texelFetch(uC, p, 0).rgb;
}
void main(){
  ivec2 base = ivec2(floor(gl_FragCoord.xy)) * uK;
  vec3 acc = vec3(0.0);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { if (x >= uK || y >= uK) continue; acc += shade(base + ivec2(x, y)); }
  o = vec4(acc / float(uK * uK), 1.0);
}`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

/* ---------------- the movement ---------------- */
const r = (n) => (MOD * n) / 2;
const polar = (o, deg, d) => [o[0] + Math.cos((deg * Math.PI) / 180) * d, o[1] + Math.sin((deg * Math.PI) / 180) * d];
function layoutArbors(landscape) {
  const A = {};
  A.C = [0, 0];
  A.B = polar(A.C, 225, r(80) + r(10));
  A.T = polar(A.C, 10, r(64) + r(8));
  A.F = polar(A.T, 95, r(60) + r(8));
  A.E = polar(A.F, 150, r(32) + r(16));
  A.P = polar(A.E, 120, 1.0);
  A.BAL = polar(A.P, 120, 1.22);
  A.MW = polar(A.C, 300, r(10) + r(30));
  if (landscape) for (const k in A) A[k] = [A[k][1], -A[k][0]]; // balance to the right
  return A;
}

// layers front-to-back (z = layer * spacing)
const LAYER = { barrel: 1, cpin: 1, cwheel: 2, tpin: 2, twheel: 3, fpin: 3, fwheel: 4, epin: 4, ewheel: 5, pallet: 5, balance: 5.7, cannon: 7, mwheel: 7, mpin: 7.6, hwheel: 7.6, dial: 9, hhand: 9.45, mhand: 9.75, shand: 10.05 };

const LABELS = [
  { k: "barrel", name: "Mainspring barrel", sub: "1 turn / 8 h", tip: "A coiled spring inside slowly unwinds. That's all the power this clock has." },
  { k: "cwheel", name: "Centre wheel", sub: "minutes · 1 turn / h", tip: "Turns once an hour and carries the minute hand on its arbor." },
  { k: "twheel", name: "Third wheel", sub: "1 turn / 7.5 min", tip: "Pure gearing: speeds the train up 8× on its way to the seconds." },
  { k: "fwheel", name: "Fourth wheel", sub: "seconds · 1 turn / min", tip: "Turns once a minute. The little red seconds hand rides on it." },
  { k: "ewheel", name: "Escape wheel", sub: "12° per tick", tip: "Lets the whole train move one tooth at a time, and never faster." },
  { k: "pallet", name: "Pallet fork", sub: "the tick-tock", tip: "Rocks left, right, left: locks the escape wheel, then lets it go. That's the tick you hear." },
  { k: "balance", name: "Balance wheel", sub: "1 beat / s", tip: "Swings back and forth on its hairspring. This is the real timekeeper; everything else just counts." },
  { k: "mwheel", name: "Motion works", sub: "12 : 1 → hour hand", tip: "Two small gear pairs divide the minutes by 12, so the hour hand crawls." },
];

let api = null;
export function openMovement(fromEl) { if (!api) api = build(); api.open(fromEl); }

function build() {
  const root = document.createElement("div");
  root.className = "mv";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Inside the clock");
  root.innerHTML = `
    <div class="mv-win">
      <header class="mv-bar">
        <span class="mv-dots" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="mv-title pixel">movement.3d</span>
        <span class="mv-sub mono">inside the clock</span>
        <button class="mv-x" aria-label="Close"><span class="px-x"></span></button>
      </header>
      <div class="mv-stage">
        <canvas class="mv-canvas"></canvas>
        <div class="mv-labels" aria-hidden="true"></div>
        <div class="mv-read"><b class="mv-time">--:--:--</b><span class="mono mv-speed">real time</span></div>
        <p class="mv-hint mono">drag to orbit · scroll or pinch to zoom · tap a label</p>
        <p class="mv-fallback mono" hidden>Your browser can't draw this one in 3D. In short: a spring turns a chain of gears, and a swinging balance wheel lets them move exactly one tick per second.</p>
      </div>
      <footer class="mv-ctrl">
        <div class="mv-seg" role="group" aria-label="Speed">
          <button data-sp="1" class="is-on">1×</button><button data-sp="60">60×</button><button data-sp="720">720×</button>
        </div>
        <label class="mv-range mono">explode<input type="range" min="0" max="100" value="62" aria-label="Explode view" /></label>
        <button class="mv-btn mv-lbl mono" data-act="labels" aria-pressed="true"><i class="mv-led" aria-hidden="true"></i><span>labels on</span></button>
        <button class="mv-btn mv-now mono" data-act="now" title="Snap back to the real time"><i class="mv-now-ico" aria-hidden="true"></i><span>now</span></button>
        <p class="mv-tip mono" aria-live="polite">Tap a label to see what it does.</p>
      </footer>
    </div>`;
  document.body.appendChild(root);
  const win = root.querySelector(".mv-win");
  const stage = root.querySelector(".mv-stage");
  const canvas = root.querySelector(".mv-canvas");
  const labelsEl = root.querySelector(".mv-labels");
  const timeEl = root.querySelector(".mv-time");
  const speedEl = root.querySelector(".mv-speed");
  const tipEl = root.querySelector(".mv-tip");
  const range = root.querySelector(".mv-range input");
  const labelBtn = root.querySelector('[data-act="labels"]');

  let isOpen = false, raf = 0;
  const close = () => {
    if (!isOpen) return;
    isOpen = false;
    const a = win.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.96) translateY(8px)" }], { duration: reduced ? 1 : 180, easing: "ease-in" });
    root.classList.remove("is-open");
    a.onfinish = () => { if (!isOpen) { root.hidden = true; cancelAnimationFrame(raf); } };
  };
  root.querySelector(".mv-x").addEventListener("click", close);
  root.addEventListener("pointerdown", (e) => { if (e.target === root) close(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen) close(); });

  /* --- time --- */
  const midnightSecs = () => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; };
  let speed = 1, anchorReal = 0, anchorV = 0;
  const vNow = () => anchorV + ((performance.now() - anchorReal) / 1000) * speed;
  const setSpeed = (sp) => {
    anchorV = vNow(); anchorReal = performance.now(); speed = sp;
    root.querySelectorAll(".mv-seg button").forEach((b) => b.classList.toggle("is-on", +b.dataset.sp === sp));
    speedEl.textContent = sp === 1 ? "real time" : `${sp}× · time-lapse`;
  };
  root.querySelectorAll(".mv-seg button").forEach((b) => b.addEventListener("click", () => setSpeed(+b.dataset.sp)));
  const nowBtn = root.querySelector('[data-act="now"]');
  nowBtn.addEventListener("click", () => {
    anchorV = midnightSecs(); anchorReal = performance.now(); setSpeed(1);
    nowBtn.classList.remove("is-snap"); void nowBtn.offsetWidth; nowBtn.classList.add("is-snap");
  });

  let gl = null, prog, qprog;
  try {
    gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (gl) { prog = program(gl, VS, FS); qprog = program(gl, QVS, QFS); }
  } catch (err) { console.warn("movement: 3D unavailable", err); gl = null; }
  if (!gl) {
    root.querySelector(".mv-fallback").hidden = false;
    root.classList.add("is-flat");
    return { open() { root.hidden = false; isOpen = true; requestAnimationFrame(() => root.classList.add("is-open")); } };
  }

  /* --- meshes --- */
  const U = (n) => gl.getUniformLocation(prog, n);
  const u = { M: U("uM"), VP: U("uVP"), col: U("uCol"), eye: U("uEye"), metal: U("uMetal"), id: U("uId"), night: U("uNight") };
  const aPos = gl.getAttribLocation(prog, "aPos"), aNor = gl.getAttribLocation(prog, "aNor");
  function vao(g) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    const put = (data, loc) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0); };
    put(g.p, aPos); put(g.n, aNor);
    gl.bindVertexArray(null);
    return { v, count: g.p.length / 3 };
  }
  const T = 0.09; // wheel thickness
  const mesh = {
    barrel: vao(wheel(80, T, 5)),
    drum: vao(ring(G(), circle(r(80) * 0.86, 48), r(80) * 0.2, -0.42, -0.06)),
    cpin: vao(wheel(10, 0.16)), cwheel: vao(wheel(64, T, 4)),
    tpin: vao(wheel(8, 0.16)), twheel: vao(wheel(60, T, 4)),
    fpin: vao(wheel(8, 0.16)), fwheel: vao(wheel(32, T, 4)),
    epin: vao(wheel(16, 0.16)),
    ewheel: vao((() => { const g = G(), R = 0.62; ring(g, escapeProfile(15, R), R * 0.66, -T / 2, T / 2); ring(g, circle(0.09, 20), 0, -T / 2 - 0.01, T / 2 + 0.01); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; bar(g, [0, 0], [Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7], 0.05, -T / 2 + 0.01, T / 2 - 0.01); } return g; })()),
    cannon: vao(wheel(10, 0.14)), mwheel: vao(wheel(30, T, 4)), mpin: vao(wheel(8, 0.14)),
    hwheel: vao((() => { const g = G(); ring(g, gearProfile(32), 0.12, -T / 2, T / 2); return g; })()),
    pallet: vao((() => { const g = G(); bar(g, [0, 0], [-0.42, -0.5], 0.07, -0.04, 0.04); bar(g, [0, 0], [0.42, -0.5], 0.07, -0.04, 0.04); bar(g, [0, 0], [0, 0.93], 0.055, -0.035, 0.035); bar(g, [-0.07, 0.9], [-0.07, 1.02], 0.04, -0.035, 0.035); bar(g, [0.07, 0.9], [0.07, 1.02], 0.04, -0.035, 0.035); ring(g, circle(0.085, 18), 0, -0.05, 0.05); return g; })()),
    stones: vao((() => { const g = G(); bar(g, [-0.44, -0.47], [-0.36, -0.64], 0.07, -0.05, 0.05); bar(g, [0.44, -0.47], [0.36, -0.64], 0.07, -0.05, 0.05); return g; })()),
    balance: vao((() => { const g = G(); ring(g, circle(0.95, 128), 0.83, -0.06, 0.06); ring(g, circle(0.1, 18), 0, -0.07, 0.07); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 2; bar(g, [0, 0], [Math.cos(a) * 0.85, Math.sin(a) * 0.85], 0.06, -0.035, 0.035); } for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; const c = [Math.cos(a) * 0.99, Math.sin(a) * 0.99]; bar(g, [c[0] * 0.98, c[1] * 0.98], [c[0] * 1.09, c[1] * 1.09], 0.07, -0.04, 0.04); } return g; })()),
    roller: vao((() => { const g = G(); ring(g, circle(0.3, 28), 0, -0.2, -0.13); return g; })()),
    pin: vao((() => { const g = G(); ring(g, circle(0.04, 10), 0, -0.25, -0.1); return g; })()),
    spring: vao((() => { const g = G(); let prev = null; for (let i = 0; i <= 220; i++) { const a = i * 0.16, rr = 0.11 + i * 0.0021; const pt = [Math.cos(a) * rr, Math.sin(a) * rr]; if (prev) { const dx = pt[0] - prev[0], dy = pt[1] - prev[1], l = Math.hypot(dx, dy) || 1; quad(g, [prev[0], prev[1], -0.02], [pt[0], pt[1], -0.02], [pt[0], pt[1], 0.02], [prev[0], prev[1], 0.02], [dy / l, -dx / l, 0]); } prev = pt; } return g; })()),
    rod: vao(rod()),
    jewel: vao(ring(G(), circle(0.1, 32), 0, 0.005, 0.03)),
    // the pop-up clock's face, in 3D: cream disc, black rim, block ticks, chunky hands, yellow hub
    dialBack: vao(prism(G(), circle(2.52, 120), -0.045, -0.005)),
    dialFace: vao(prism(G(), circle(2.4, 120), -0.03, 0.03)),
    dialRim: vao(ring(G(), circle(2.52, 120), 2.38, -0.035, 0.05)),
    ticksMajor: vao((() => { const g = G(), U = 2.45 / 82; for (let i = 0; i < 12; i += 3) { const a = Math.PI / 2 - (i / 12) * TAU, ca = Math.cos(a), sa = Math.sin(a); bar(g, [ca * 58 * U, sa * 58 * U], [ca * 72 * U, sa * 72 * U], 9 * U, 0.03, 0.05); } return g; })()),
    ticksMinor: vao((() => { const g = G(), U = 2.45 / 82; for (let i = 0; i < 12; i++) { if (i % 3 === 0) continue; const a = Math.PI / 2 - (i / 12) * TAU, ca = Math.cos(a), sa = Math.sin(a); bar(g, [ca * 64 * U, sa * 64 * U], [ca * 72 * U, sa * 72 * U], 6 * U, 0.03, 0.045); } return g; })()),
    hhand: vao(prism(G(), [[-0.164, -0.18], [0.164, -0.18], [0.164, 1.315], [-0.164, 1.315]], -0.03, 0.03)),
    mhand: vao(prism(G(), [[-0.12, -0.18], [0.12, -0.18], [0.12, 2.03], [-0.12, 2.03]], -0.025, 0.025)),
    shand: vao((() => { const g = G(); bar(g, [0, -0.54], [0, 2.21], 0.09, -0.02, 0.02); prism(g, [[-0.12, 2.03], [0.12, 2.03], [0.12, 2.27], [-0.12, 2.27]], -0.022, 0.022); return g; })()),
    hubBlack: vao(prism(G(), circle(0.33, 48), -0.04, 0.05)),
    hubGold: vao(prism(G(), circle(0.18, 40), 0.05, 0.09)),
  };
  let plate = null;

  /* --- layout + mesh phases --- */
  let A = null, landscape = null, bounds = null, beta = 0;
  const TEETH = { cpin: 10, barrel: 80, cwheel: 64, tpin: 8, twheel: 60, fpin: 8, fwheel: 32, epin: 16, cannon: 10, mwheel: 30, mpin: 8, hwheel: 32 };
  const ARB = { barrel: "B", cpin: "C", cwheel: "C", tpin: "T", twheel: "T", fpin: "F", fwheel: "F", epin: "E", ewheel: "E", cannon: "C", mwheel: "MW", mpin: "MW", hwheel: "C" };
  // [driver, driven]: driven = -(nA/nB)·driver + phase
  const MESHES = [["cpin", "barrel"], ["cwheel", "tpin"], ["twheel", "fpin"], ["fwheel", "epin"], ["cannon", "mwheel"], ["mpin", "hwheel"]];
  const phase = {};
  function relayout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    const ls = w > h * 1.05;
    if (ls === landscape && A) return;
    landscape = ls;
    A = layoutArbors(ls);
    for (const [a, b] of MESHES) {
      const pa = A[ARB[a]], pb = A[ARB[b]];
      const dir = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]);
      const k = TEETH[a] / TEETH[b];
      phase[b] = dir + Math.PI - 0.5 * (TAU / TEETH[b]) + k * dir;
    }
    const u2 = [A.BAL[0] - A.P[0], A.BAL[1] - A.P[1]], l = Math.hypot(...u2);
    beta = Math.atan2(-u2[0] / l, u2[1] / l);
    // plate: rounded rectangle around everything
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const grow = (p, rad) => { x0 = Math.min(x0, p[0] - rad); x1 = Math.max(x1, p[0] + rad); y0 = Math.min(y0, p[1] - rad); y1 = Math.max(y1, p[1] + rad); };
    grow(A.B, r(80) + 0.1); grow(A.C, 2.4); grow(A.T, r(60) + 0.1); grow(A.F, r(32) + 0.1); grow(A.E, 0.7); grow(A.BAL, 1.1); grow(A.P, 0.6);
    bounds = [x0, y0, x1, y1];
    const pad = 0.35, rr = 0.6, pts = [];
    const corner = (cx, cy, a0) => { for (let i = 0; i <= 6; i++) { const a = a0 + (i / 6) * (Math.PI / 2); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); } };
    corner(x1 + pad - rr, y0 - pad + rr, -Math.PI / 2); corner(x1 + pad - rr, y1 + pad - rr, 0); corner(x0 - pad + rr, y1 + pad - rr, Math.PI / 2); corner(x0 - pad + rr, y0 - pad + rr, Math.PI);
    plate = vao(prism(G(), pts, -0.14, 0));
    cam.fit = true;
  }

  /* --- render targets: low-res colour + normal/id + depth, then a pixel/outline pass --- */
  let fbo = null, tC, tN, tD, low = [1, 1], SSK = 1, inkW = 2, ssS = 2;
  function targets() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = stage.clientWidth, h = stage.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    SSK = dpr >= 1.5 ? 1 : 2;                 // supersample low-density screens
    low = [canvas.width * SSK, canvas.height * SSK];
    ssS = dpr * SSK;                           // internal pixels per css pixel
    inkW = Math.max(1, Math.round(ssS * 0.75)); // ~1.5 css px outlines
    if (fbo) { gl.deleteFramebuffer(fbo); [tC, tN, tD].forEach((t) => gl.deleteTexture(t)); }
    const tex = (ifmt, fmt, type) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, low[0], low[1], 0, fmt, type, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    tC = tex(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    tN = tex(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    tD = tex(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tC, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, tN, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tD, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const qU = (n) => gl.getUniformLocation(qprog, n);
  const qu = { C: qU("uC"), N: qU("uN"), D: qU("uD"), low: qU("uLow"), night: qU("uNight"), nf: qU("uNF"), k: qU("uK"), w: qU("uW"), s: qU("uS") };
  const qvao = gl.createVertexArray();

  /* --- camera --- */
  // the camera can swing to a full side view but never round the back. Push past the edge and it
  // strains (rubber band + shake + a buzz); let go and it springs back to centre with a little jiggle.
  const HOME = { yaw: 0.42, pitch: 0.3 };
  const LIM = { yaw: [-1.32, 1.32], pitch: [-0.42, 1.12] };
  const SOFT = 0.22;
  const cam = { yaw: HOME.yaw, pitch: HOME.pitch, vy: 0, vp: 0, ty: HOME.yaw, tp: HOME.pitch, dist: 14, zoom: 1, fit: true, last: 0, strain: 0 };
  const band = (v, [lo, hi]) => (v < lo ? lo - SOFT * Math.tanh((lo - v) / SOFT) : v > hi ? hi + SOFT * Math.tanh((v - hi) / SOFT) : v);
  const over = (v, [lo, hi]) => (v < lo ? lo - v : v > hi ? v - hi : 0);
  let drag = null, raw = null, buzzed = false; const pts = new Map(); let pinch0 = 0, zoom0 = 1;
  canvas.addEventListener("pointerdown", (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {} pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = cam.zoom; drag = null; }
    else { drag = { x: e.clientX, y: e.clientY }; raw = { yaw: cam.yaw, pitch: cam.pitch }; buzzed = false; }
    cam.last = performance.now();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    cam.last = performance.now();
    if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); cam.zoom = Math.min(2.6, Math.max(0.7, zoom0 * (d / (pinch0 || d)))); return; }
    if (!drag) return;
    raw.yaw -= (e.clientX - drag.x) * 0.008;
    raw.pitch += (e.clientY - drag.y) * 0.006;
    drag = { x: e.clientX, y: e.clientY };
    cam.ty = band(raw.yaw, LIM.yaw); cam.tp = band(raw.pitch, LIM.pitch);
    cam.strain = Math.min(1, (over(raw.yaw, LIM.yaw) + over(raw.pitch, LIM.pitch)) / 0.6);
    if (cam.strain > 0.12 && !buzzed) { buzzed = true; try { navigator.vibrate && navigator.vibrate(14); } catch (err) {} }
    if (cam.strain > 0.6 && buzzed !== 2) { buzzed = 2; try { navigator.vibrate && navigator.vibrate([10, 30, 18]); } catch (err) {} }
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (drag && cam.strain > 0.08) {
      // pushed past the stop: snap home with a kick so it wobbles into place
      // pushed past the stop: glide home on an eased curve with one soft overshoot
      cam.ty = HOME.yaw; cam.tp = HOME.pitch;
      cam.tween = { t0: performance.now(), dur: 950, y0: cam.yaw, p0: cam.pitch };
      cam.vy = cam.vp = 0;
      stage.classList.remove("is-strain");
    }
    cam.strain = 0; drag = null; raw = null;
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); cam.zoom = Math.min(2.6, Math.max(0.7, cam.zoom * Math.exp(-e.deltaY * 0.0015))); cam.last = performance.now(); }, { passive: false });

  /* --- labels --- */
  let showLabels = true;
  const tags = LABELS.map((L) => {
    const t = document.createElement("button");
    t.className = "mv-tag";
    t.innerHTML = `<i></i><span><b class="pixel">${L.name}</b><em class="mono">${L.sub}</em></span>`;
    t.addEventListener("click", () => {
      tipEl.innerHTML = `<b>${L.name}.</b> ${L.tip}`;
      tags.forEach((o) => o.el.classList.toggle("is-on", o.el === t));
      focusK = L.k; focusT = performance.now();
    });
    labelsEl.appendChild(t);
    return { ...L, el: t };
  });
  let focusK = null, focusT = 0;
  labelBtn.addEventListener("click", () => {
    showLabels = !showLabels;
    labelBtn.setAttribute("aria-pressed", String(showLabels));
    labelBtn.querySelector("span").textContent = showLabels ? "labels on" : "labels off";
    labelsEl.classList.toggle("is-off", !showLabels);
    labelBtn.animate([{ transform: "scale(.92)" }, { transform: "scale(1.04)" }, { transform: "none" }], { duration: 260, easing: "ease-out" });
  });

  /* --- per-frame --- */
  let openT = 0, ticks0 = 0;
  const backOut = (t) => { const c = 2.0; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const night = () => (document.documentElement.dataset.theme === "night" ? 1 : 0);

  function frame(now) {
    raf = requestAnimationFrame(frame);
    relayout();
    const intro = reduced ? 1 : Math.min(1, Math.max(0, (now - openT - 650) / 1700));
    const ei = easeIO(intro);

    // time: real time ticks with an escapement snap; time-lapse runs smooth
    const Tc = vNow();
    let Ts = Tc;
    if (speed === 1) { const fr = Tc - Math.floor(Tc); Ts = Math.floor(Tc) + (fr < 0.14 ? backOut(fr / 0.14) : 1); }
    const t12 = ((Tc % 86400) + 86400) % 86400;
    const hh = Math.floor(t12 / 3600), mm = Math.floor((t12 % 3600) / 60), ss = Math.floor(t12 % 60);
    timeEl.textContent = [hh, mm, ss].map((v) => String(v).padStart(2, "0")).join(":");
    nowBtn.classList.toggle("is-live", speed === 1 && Math.abs(Tc - midnightSecs()) < 1.5);

    const ang = {};
    ang.cwheel = ang.cpin = ang.cannon = -(Ts / 3600) * TAU;
    const drive = (a, b) => (ang[b] = -(TEETH[a] / TEETH[b]) * ang[a] + phase[b]);
    drive("cpin", "barrel");
    drive("cwheel", "tpin"); ang.twheel = ang.tpin;
    drive("twheel", "fpin"); ang.fwheel = ang.fpin;
    drive("fwheel", "epin"); ang.ewheel = ang.epin;
    drive("cannon", "mwheel"); ang.mpin = ang.mwheel;
    drive("mpin", "hwheel");
    // escapement: the balance crosses zero on every whole second, which is when the pallet flips
    const sw = Math.sin(Math.PI * Tc);
    const balA = (speed === 1 ? 3.5 : 2.2) * sw;
    const palA = 0.16 * Math.tanh(5 * sw);

    // explode: assemble on open, then follow the slider
    const ev = (range.value / 100) * ei;           // 0 = assembled clock, 1 = fully exploded
    const ex = (0.1 + 0.9 * (range.value / 100)) * ei;
    const lid = Math.min(1, Math.max(0, (ev - 0.04) / 0.42));
    const lidA = (lid * lid * (3 - 2 * lid)) * 1.92; // how far the face has opened (0..1.92)
    const LZ = 0.42;
    const z = (k) => 0.14 + LAYER[k] * LZ * (0.16 + ex);

    // camera
    if (cam.fit && bounds) {
      const w = bounds[2] - bounds[0], h = bounds[3] - bounds[1];
      const asp = stage.clientWidth / Math.max(1, stage.clientHeight);
      cam.dist = (Math.max(h, w / asp) / 2 / Math.tan((28 * Math.PI) / 360)) * 1.18 + 2;
      cam.fit = false;
    }
    const dt = Math.min(0.05, (now - (frame.t || now)) / 1000); frame.t = now;
    if (drag) {
      // frame-rate independent smoothing toward the (rubber-banded) target: no jitter at the stop
      const f = 1 - Math.exp(-dt * 18);
      cam.yaw += (cam.ty - cam.yaw) * f; cam.pitch += (cam.tp - cam.pitch) * f; cam.tween = null;
    } else if (cam.tween) {
      const tw = cam.tween, t = Math.min(1, (now - tw.t0) / tw.dur);
      const c1 = 1.25, c3 = c1 + 1, e = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); // easeOutBack
      cam.yaw = tw.y0 + (cam.ty - tw.y0) * e; cam.pitch = tw.p0 + (cam.tp - tw.p0) * e;
      if (t >= 1) cam.tween = null;
    } else {
      const f = 1 - Math.exp(-dt * 9);
      cam.yaw += (cam.ty - cam.yaw) * f; cam.pitch += (cam.tp - cam.pitch) * f;
    }
    stage.classList.toggle("is-strain", cam.strain > 0.12);
    const shake = 0;
    // slow idle drift once nobody has touched it for a few seconds
    const idleK = reduced ? 0 : Math.min(1, Math.max(0, (now - cam.last - 3000) / 2500));
    const swayY = idleK * Math.sin(now / 7600) * 0.1, swayP = idleK * Math.sin(now / 10400) * 0.035;
    const yaw = (cam.yaw + swayY + shake) * ei, pitch = (cam.pitch + swayP + shake * 0.4) * ei;
    const cx = (bounds[0] + bounds[2]) / 2, cy = (bounds[1] + bounds[3]) / 2, cz = z("pallet") * 0.7;
    const dist = (cam.dist / cam.zoom) * (1.25 - 0.25 * ei);
    const eye = [cx + Math.sin(yaw) * Math.cos(pitch) * dist, cy + Math.sin(pitch) * dist, cz + Math.cos(yaw) * Math.cos(pitch) * dist];
    const asp = canvas.width / Math.max(1, canvas.height);
    const near = 0.5, far = dist * 3 + 20;
    const VP = mul(persp((28 * Math.PI) / 180, asp, near, far), lookAt(eye, [cx, cy, cz], [0, 1, 0]));

    // draw scene into the low-res target
    const nt = night();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, low[0], low[1]);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
    gl.clearBufferfv(gl.COLOR, 1, [0.5, 0.5, 1, 0]);
    gl.clearBufferfi(gl.DEPTH_STENCIL, 0, 1, 0);
    gl.useProgram(prog);
    gl.uniformMatrix4fv(u.VP, false, VP);
    gl.uniform3fv(u.eye, eye);
    gl.uniform1f(u.night, nt);
    let id = 1;
    const focusGlow = focusK ? 0.5 + 0.5 * Math.sin((now - focusT) / 160) : 0;
    const draw = (m, mat, col, metal = 0, k = null) => {
      let c = hex(col);
      if (k && k === focusK) c = c.map((v) => Math.min(1, v + 0.18 * focusGlow));
      gl.uniformMatrix4fv(u.M, false, mat);
      gl.uniform3fv(u.col, c);
      gl.uniform1f(u.metal, metal);
      gl.uniform1f(u.id, (id++ % 250) / 255);
      gl.bindVertexArray(m.v);
      gl.drawArrays(gl.TRIANGLES, 0, m.count);
    };
    draw(plate, M(0, 0, 0), nt ? "#5a5242" : COL.plate);
    const at = (k, a = ang[k] || 0, ox = 0) => M(A[ARB[k]][0], A[ARB[k]][1], z(k) + ox, a);
    // arbors + jewels
    const tops = { B: z("barrel"), C: z("shand"), T: z("twheel"), F: z("shand"), E: z("ewheel"), MW: z("mpin"), P: z("pallet"), BAL: z("balance") + 0.12 };
    for (const k in tops) {
      draw(mesh.rod, M(A[k][0], A[k][1], 0, 0, 1, 1, tops[k] + 0.08), COL.steel, 1);
      draw(mesh.jewel, M(A[k][0], A[k][1], 0), COL.ruby, 1);
    }
    draw(mesh.drum, at("barrel"), COL.barrel, 0, "barrel");
    draw(mesh.barrel, at("barrel"), COL.barrel, 0, "barrel");
    draw(mesh.cpin, at("cpin", ang.cpin, -0.02), COL.steel, 1);
    draw(mesh.cwheel, at("cwheel"), COL.centre, 0, "cwheel");
    draw(mesh.tpin, at("tpin", ang.tpin, -0.02), COL.steel, 1);
    draw(mesh.twheel, at("twheel"), COL.third, 0, "twheel");
    draw(mesh.fpin, at("fpin", ang.fpin, -0.02), COL.steel, 1);
    draw(mesh.fwheel, at("fwheel"), COL.fourth, 0, "fwheel");
    draw(mesh.epin, at("epin", ang.epin, -0.02), COL.steel, 1);
    draw(mesh.ewheel, at("ewheel"), COL.escape, 0, "ewheel");
    const palM = M(A.P[0], A.P[1], z("pallet"), beta + palA);
    draw(mesh.pallet, palM, COL.dark, 1, "pallet");
    draw(mesh.stones, palM, COL.ruby, 1, "pallet");
    const balM = M(A.BAL[0], A.BAL[1], z("balance"), beta + balA);
    draw(mesh.balance, balM, COL.gold, 1, "balance");
    draw(mesh.roller, balM, COL.dark, 1, "balance");
    draw(mesh.pin, mul(balM, M(0, -0.27, 0)), COL.ruby, 1, "balance");
    const br = 1 + Math.cos(Math.PI * Tc) * 0.07;
    draw(mesh.spring, M(A.BAL[0], A.BAL[1], z("balance") + 0.11, beta + balA * 0.35, br, br, 1), COL.spring, 1, "balance");
    draw(mesh.cannon, at("cannon"), COL.steel, 1, "mwheel");
    draw(mesh.mwheel, at("mwheel"), COL.cream, 0, "mwheel");
    draw(mesh.mpin, at("mpin", ang.mpin, 0.02), COL.steel, 1, "mwheel");
    draw(mesh.hwheel, at("hwheel"), COL.cream, 0, "mwheel");
    // opening up: the cream face irises away into the hub, leaving the rim and ticks as a frame
    const zd = z("dial"), fs = 1 - lidA / 1.92;
    if (fs > 0.01) {
      draw(mesh.dialBack, M(0.15 * fs, -0.15 * fs, zd, 0, fs, fs, 1), "#161614");
      draw(mesh.dialFace, M(0, 0, zd, 0, fs, fs, 1), nt ? "#e8e2d3" : COL.dial);
    }
    draw(mesh.dialRim, M(0, 0, zd), "#161614");
    draw(mesh.ticksMajor, M(0, 0, zd), "#161614");
    draw(mesh.ticksMinor, M(0, 0, zd), "#9a978f");
    draw(mesh.hhand, M(0, 0, z("hhand"), -(Tc / 43200) * TAU), "#161614", 1);
    draw(mesh.mhand, M(0, 0, z("mhand"), -(Ts / 3600) * TAU), "#2b2b27", 1);
    draw(mesh.shand, M(0, 0, z("shand"), -(Ts / 60) * TAU), COL.red, 0, "fwheel");
    draw(mesh.hubBlack, M(0, 0, z("shand")), "#161614", 1);
    draw(mesh.hubGold, M(0, 0, z("shand")), COL.gold, 1);
    gl.bindVertexArray(null);

    // pixel + ink pass to the screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(qprog);
    [[tC, qu.C], [tN, qu.N], [tD, qu.D]].forEach(([t, loc], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, i); });
    gl.uniform2f(qu.low, low[0], low[1]);
    gl.uniform1f(qu.night, nt);
    gl.uniform2f(qu.nf, near, far);
    gl.uniform1i(qu.k, SSK); gl.uniform1i(qu.w, inkW); gl.uniform1f(qu.s, ssS);
    gl.bindVertexArray(qvao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    // labels follow their parts
    const W = stage.clientWidth, H = stage.clientHeight;
    const anchor = {
      barrel: [A.B, r(80) * 0.7, "barrel"], cwheel: [A.C, r(64) * 0.82, "cwheel"], twheel: [A.T, r(60) * 0.75, "twheel"],
      fwheel: [A.F, r(32) * 0.8, "fwheel"], ewheel: [A.E, 0.5, "ewheel"], pallet: [A.P, 0.0, "pallet"],
      balance: [A.BAL, 0.9, "balance"], mwheel: [A.MW, r(30) * 0.6, "mwheel"],
    };
    tags.forEach((t, i) => {
      const [p, rad, lk] = anchor[t.k];
      const a = 0.9 + i * 0.7;
      const wpt = [p[0] + Math.cos(a) * rad, p[1] + Math.sin(a) * rad, z(lk) + 0.06, 1];
      const c = [0, 1, 2, 3].map((row) => VP[row] * wpt[0] + VP[4 + row] * wpt[1] + VP[8 + row] * wpt[2] + VP[12 + row]);
      const sx = (c[0] / c[3] * 0.5 + 0.5) * W, sy = (1 - (c[1] / c[3] * 0.5 + 0.5)) * H;
      const vis = c[3] > 0 && sx > 4 && sx < W - 4 && sy > 4 && sy < H - 4;
      t.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      t.el.style.opacity = vis ? String(Math.max(0, (intro - 0.6) / 0.4)) : "0";
      t.el.classList.toggle("is-left", sx > W * 0.62);
    });
  }

  new ResizeObserver(() => { if (isOpen) { targets(); landscape = null; } }).observe(stage);

  return {
    open(fromEl) {
      if (isOpen) return;
      isOpen = true;
      root.hidden = false;
      anchorV = midnightSecs(); anchorReal = performance.now(); setSpeed(1);
      cam.ty = cam.yaw = HOME.yaw; cam.tp = cam.pitch = HOME.pitch; cam.vy = cam.vp = 0; cam.zoom = 1; cam.last = performance.now(); cam.strain = 0;
      landscape = null;
      targets();
      requestAnimationFrame(() => root.classList.add("is-open"));
      const from = fromEl && fromEl.getBoundingClientRect();
      const box = win.getBoundingClientRect();
      const kf = from
        ? [{ opacity: 0, transform: `translate(${from.left + from.width / 2 - (box.left + box.width / 2)}px, ${from.top + from.height / 2 - (box.top + box.height / 2)}px) scale(.2)` }, { opacity: 1, transform: "none" }]
        : [{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }];
      win.animate(kf, { duration: reduced ? 1 : 520, easing: "cubic-bezier(.2,.9,.2,1)" });
      openT = performance.now(); ticks0 = Math.floor(vNow());
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
      root.querySelector(".mv-x").focus({ preventScroll: true });
    },
  };
}
