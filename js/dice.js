// About → Roll a Fact.
// A rounded, glossy die rendered in WebGL and thrown with real rigid-body physics:
// gravity, bounces, friction and spin. Whatever face it settles on is the roll;
// then it "thinks" a fact in a bubble over its head. Tap to throw, or flick it.

const FACTS = [
  "I edited videos for a YouTube channel with over a million subscribers.",
  "I've presented monetary policy at the Federal Reserve in Washington, D.C.",
  "I speak English, Hindi and Bengali.",
  "I built a food delivery app in college. It came second in a pitch competition.",
  "I spent a semester in London at Queen Mary.",
  "There's a two-deck DJ in this folder. Go scratch something.",
  "This whole site is hand-written HTML, CSS and JS. No frameworks.",
  "I've been to 14 countries so far. The map in ???? has all of them.",
  "There's a slot machine in the Games folder. It's rigged in your favour.",
  "I once beat the S&P 500 by copying congressional stock trades.",
];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------- tiny vector / quaternion / matrix kit ---------------- */
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
const quat = {
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ],
  norm: (q) => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l); },
  axisAngle: (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; },
  rotate: (q, v) => { const p = quat.mul(quat.mul(q, [v[0], v[1], v[2], 0]), [-q[0], -q[1], -q[2], q[3]]); return [p[0], p[1], p[2]]; },
  fromTo: (a, b) => {
    const d = v3.dot(a, b);
    if (d < -0.9999) return [1, 0, 0, 0];
    const c = v3.cross(a, b);
    return quat.norm([c[0], c[1], c[2], 1 + d]);
  },
  slerp: (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map((x) => -x); d = -d; }
    if (d > 0.9995) return quat.norm(a.map((x, i) => x + (b[i] - x) * t));
    const th = Math.acos(d), s = Math.sin(th);
    const wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
    return a.map((x, i) => x * wa + b[i] * wb);
  },
  mat3: (q) => {
    const [x, y, z, w] = q;
    return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w),
      2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w),
      2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
  },
};
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function lookAt(eye, at, up) {
  const z = v3.norm(v3.sub(eye, at)), x = v3.norm(v3.cross(up, z)), y = v3.cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -v3.dot(x, eye), -v3.dot(y, eye), -v3.dot(z, eye), 1];
}
function mmul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

/* ---------------- the die mesh: a rounded box ---------------- */
function roundedBox(seg = 14, r = 0.2) {
  const pos = [], nor = [], idx = [];
  const k = 1 - r;
  const faces = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];
  for (const [a, b, c, s] of faces) {
    const base = pos.length / 3;
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= seg; j++) {
      const p = [0, 0, 0];
      p[c] = s; p[a] = -1 + (2 * i) / seg; p[b] = (-1 + (2 * j) / seg) * s;
      const q = p.map((x) => Math.max(-k, Math.min(k, x)));
      const n = v3.norm(v3.sub(p, q));
      pos.push(...v3.add(q, v3.mul(n, r)));
      nor.push(...n);
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < seg; j++) {
      const p0 = base + i * (seg + 1) + j, p1 = p0 + seg + 1;
      idx.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx) };
}

const DIE_VS = `
attribute vec3 aPos; attribute vec3 aNor;
uniform mat4 uModel; uniform mat4 uVP; uniform mat3 uRot;
varying vec3 vObj; varying vec3 vON; varying vec3 vN; varying vec3 vW;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz; vObj = aPos; vON = aNor; vN = uRot * aNor;
  gl_Position = uVP * w;
}`;
const DIE_FS = `
precision highp float;
varying vec3 vObj; varying vec3 vON; varying vec3 vN; varying vec3 vW;
uniform vec3 uEye; uniform float uNight;
float pip(vec2 uv, vec2 c) { return 1.0 - smoothstep(0.155, 0.175, length(uv - c)); }
float pipRim(vec2 uv, vec2 c) { float d = length(uv - c); return smoothstep(0.12, 0.165, d) * (1.0 - smoothstep(0.165, 0.18, d)); }
float pips(float f, vec2 uv, out float rim) {
  float m = 0.0; rim = 0.0;
  if (mod(f, 2.0) > 0.5) { m = max(m, pip(uv, vec2(0.0))); rim = max(rim, pipRim(uv, vec2(0.0))); }
  if (f > 1.5) { m = max(m, pip(uv, vec2(-0.5, -0.5))); m = max(m, pip(uv, vec2(0.5, 0.5)));
                 rim = max(rim, max(pipRim(uv, vec2(-0.5, -0.5)), pipRim(uv, vec2(0.5, 0.5)))); }
  if (f > 3.5) { m = max(m, pip(uv, vec2(-0.5, 0.5))); m = max(m, pip(uv, vec2(0.5, -0.5)));
                 rim = max(rim, max(pipRim(uv, vec2(-0.5, 0.5)), pipRim(uv, vec2(0.5, -0.5)))); }
  if (f > 5.5) { m = max(m, pip(uv, vec2(-0.5, 0.0))); m = max(m, pip(uv, vec2(0.5, 0.0)));
                 rim = max(rim, max(pipRim(uv, vec2(-0.5, 0.0)), pipRim(uv, vec2(0.5, 0.0)))); }
  return m;
}
void main() {
  vec3 a = abs(vON); float f; vec2 uv;
  if (a.y >= a.x && a.y >= a.z) { f = vON.y > 0.0 ? 1.0 : 6.0; uv = vObj.xz; }
  else if (a.x >= a.z) { f = vON.x > 0.0 ? 3.0 : 4.0; uv = vObj.zy; }
  else { f = vON.z > 0.0 ? 2.0 : 5.0; uv = vObj.xy; }
  float flatK = smoothstep(0.96, 0.995, max(a.x, max(a.y, a.z)));
  float rim; float m = pips(f, uv, rim) * flatK; rim *= flatK;
  vec3 N = normalize(vN), V = normalize(uEye - vW);
  vec3 L1 = normalize(vec3(-0.45, 0.85, 0.5)), L2 = normalize(vec3(0.8, 0.35, 0.3));
  vec3 base = vec3(0.972, 0.962, 0.938);
  vec3 ink = f < 1.5 ? vec3(0.74, 0.05, 0.11) : vec3(0.055, 0.055, 0.065);
  vec3 col = mix(base, ink, m);
  float hemi = 0.5 + 0.5 * N.y;
  vec3 amb = mix(vec3(0.62, 0.58, 0.55), vec3(0.92, 0.94, 1.0), hemi) * mix(1.0, 0.7, uNight);
  float d1 = max(dot(N, L1), 0.0), d2 = max(dot(N, L2), 0.0) * 0.35;
  // a soft wrap so the shadow side stays creamy, like real resin
  float wrap = max((dot(N, L1) + 0.35) / 1.35, 0.0) * 0.25;
  vec3 H1 = normalize(L1 + V), H2 = normalize(L2 + V);
  float gloss = mix(1.0, 0.55, m);
  float spec = (pow(max(dot(N, H1), 0.0), 90.0) * 0.9 + pow(max(dot(N, H2), 0.0), 40.0) * 0.2) * gloss;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 c = col * (amb * 0.5 + vec3(1.0, 0.97, 0.92) * (d1 * 0.62 + wrap) + vec3(0.85, 0.9, 1.0) * d2);
  c *= 1.0 - rim * 0.35;              // the bevel where each pip is drilled in
  c += spec + fres * vec3(0.85, 0.9, 1.0) * 0.16 * (1.0 - m);
  gl_FragColor = vec4(c, 1.0);
}`;
const FLOOR_VS = `
attribute vec3 aPos; uniform mat4 uVP; varying vec3 vW;
void main() { vW = aPos; gl_Position = uVP * vec4(aPos, 1.0); }`;
const FLOOR_FS = `
precision highp float;
varying vec3 vW; uniform vec3 uDie; uniform float uH; uniform float uNight;
void main() {
  vec2 off = vec2(0.45, -0.3) * (0.5 + uH * 0.6);
  vec2 d = (vW.xz - uDie.xz - off) * vec2(1.0, 1.25);
  float r = 1.35 + uH * 0.45;
  float soft = (1.0 - smoothstep(r * 0.25, r, length(d))) / (1.0 + uH * 0.55);
  float contact = (1.0 - smoothstep(0.55, 1.25, length((vW.xz - uDie.xz) * vec2(1.0, 1.2)))) * (1.0 - smoothstep(0.0, 0.9, uH));
  float a = soft * 0.42 + contact * 0.4;
  gl_FragColor = vec4(0.06, 0.05, 0.04, a * mix(1.0, 1.4, uNight));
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

/* ---------------- physics ---------------- */
const G = -38, E = 0.42, MU = 0.5, INV_M = 1, INV_I = 1.5, CR = 0.93;
const CORNERS = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) CORNERS.push([x * CR, y * CR, z * CR]);
const AXES = [[0, 1, 0, 1], [0, -1, 0, 6], [1, 0, 0, 3], [-1, 0, 0, 4], [0, 0, 1, 2], [0, 0, -1, 5]];

export function initDice() {
  const root = document.getElementById("dice");
  if (!root) return;
  root.innerHTML = `
    <div class="rf-stage" id="rf-stage">
      <canvas class="rf-canvas" id="rf-canvas" aria-label="A die on a table"></canvas>
      <div class="rf-thought" id="rf-thought" aria-hidden="true">
        <span class="rf-dot d1"></span><span class="rf-dot d2"></span><span class="rf-dot d3"></span>
        <div class="rf-bubble"><p id="rf-fact"></p></div>
      </div>
      <p class="rf-hint mono" id="rf-hint">tap to throw · or flick it</p>
    </div>
    <div class="rf-bar">
      <button class="px-btn rf-roll" id="rf-roll"><span class="rf-roll-ico"></span>Roll</button>
      <span class="rf-meta mono" id="rf-meta" aria-live="polite">${FACTS.length} facts inside</span>
    </div>`;

  const stage = root.querySelector("#rf-stage");
  const canvas = root.querySelector("#rf-canvas");
  const thought = root.querySelector("#rf-thought");
  const factEl = root.querySelector("#rf-fact");
  const meta = root.querySelector("#rf-meta");
  const hint = root.querySelector("#rf-hint");

  let gl = canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: false });
  let dieP, floorP;
  try { if (gl) { dieP = program(gl, DIE_VS, DIE_FS); floorP = program(gl, FLOOR_VS, FLOOR_FS); } }
  catch (err) { console.warn("dice: WebGL unavailable, using the plain version", err); gl = null; }
  let lastFact = -1;
  function pickFact() {
    let i;
    do { i = Math.floor(Math.random() * FACTS.length); } while (i === lastFact && FACTS.length > 1);
    return (lastFact = i);
  }
  if (!gl) {
    // no WebGL: still hand out facts
    const go = () => { const i = pickFact(); factEl.textContent = FACTS[i]; thought.classList.add("is-on", "is-flat"); meta.textContent = `fact ${i + 1} of ${FACTS.length}`; };
    root.querySelector("#rf-roll").addEventListener("click", go);
    stage.addEventListener("click", go);
    return;
  }

  /* --- GL setup --- */
  const mesh = roundedBox();
  const buf = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
  const bPos = buf(mesh.pos), bNor = buf(mesh.nor), bIdx = buf(mesh.idx, gl.ELEMENT_ARRAY_BUFFER);
  const F = 40;
  const bFloor = buf(new Float32Array([-F, 0, -F, F, 0, -F, -F, 0, F, F, 0, F]));
  const U = (p, n) => gl.getUniformLocation(p, n);
  const dieU = { model: U(dieP, "uModel"), vp: U(dieP, "uVP"), rot: U(dieP, "uRot"), eye: U(dieP, "uEye"), night: U(dieP, "uNight") };
  const floorU = { vp: U(floorP, "uVP"), die: U(floorP, "uDie"), h: U(floorP, "uH"), night: U(floorP, "uNight") };
  const aPos = gl.getAttribLocation(dieP, "aPos"), aNor = gl.getAttribLocation(dieP, "aNor"), fPos = gl.getAttribLocation(floorP, "aPos");

  const EYE = [0, 7.2, 13.5], AT = [0, 2.1, 0], FOV = (30 * Math.PI) / 180;
  let VP = null, W = 0, H = 0, wallX = 4, wallZ = 1.7;

  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(1, stage.clientWidth); H = Math.max(1, stage.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    VP = mmul(perspective(FOV, W / H, 0.1, 100), lookAt(EYE, AT, [0, 1, 0]));
    const dist = v3.len(v3.sub(EYE, AT));
    wallX = Math.max(2.6, Math.tan(FOV / 2) * dist * (W / H) - 1.5);
    return r;
  }

  /* --- body state --- */
  const body = { p: [0, 1, 0], v: [0, 0, 0], q: quat.norm(quat.mul(quat.axisAngle([0, 1, 0], 0.55), quat.axisAngle([1, 0, 0], 0))), w: [0, 0, 0] };
  const night = () => (document.documentElement.dataset.theme === "night" ? 1 : 0);

  function draw() {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // shadow on the floor
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(floorP);
    gl.uniformMatrix4fv(floorU.vp, false, VP);
    gl.uniform3fv(floorU.die, body.p);
    gl.uniform1f(floorU.h, Math.max(0, body.p[1] - 1));
    gl.uniform1f(floorU.night, night());
    gl.bindBuffer(gl.ARRAY_BUFFER, bFloor);
    gl.enableVertexAttribArray(fPos); gl.vertexAttribPointer(fPos, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(fPos);
    // the die
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(dieP);
    const R = quat.mat3(body.q);
    const M = [R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, body.p[0], body.p[1], body.p[2], 1];
    gl.uniformMatrix4fv(dieU.model, false, M);
    gl.uniformMatrix4fv(dieU.vp, false, VP);
    gl.uniformMatrix3fv(dieU.rot, false, R);
    gl.uniform3fv(dieU.eye, EYE);
    gl.uniform1f(dieU.night, night());
    gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bNor); gl.enableVertexAttribArray(aNor); gl.vertexAttribPointer(aNor, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx);
    gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0);
  }

  /* --- physics step: sequential impulses against floor and walls --- */
  function contact(r, n, depth) {
    const vp = v3.add(body.v, v3.cross(body.w, r));
    const vn = v3.dot(vp, n);
    if (depth > 0) body.p = v3.add(body.p, v3.mul(n, depth * 0.6));
    if (vn >= 0) return;
    const rn = v3.cross(r, n);
    const e = vn < -2.2 ? E : 0;
    const jn = (-(1 + e) * vn) / (INV_M + INV_I * v3.dot(rn, rn));
    body.v = v3.add(body.v, v3.mul(n, jn * INV_M));
    body.w = v3.add(body.w, v3.mul(rn, jn * INV_I));
    // friction
    const vp2 = v3.add(body.v, v3.cross(body.w, r));
    const vt = v3.sub(vp2, v3.mul(n, v3.dot(vp2, n)));
    const vtl = v3.len(vt);
    if (vtl < 1e-5) return;
    const t = v3.mul(vt, 1 / vtl), rt = v3.cross(r, t);
    let jt = -vtl / (INV_M + INV_I * v3.dot(rt, rt));
    jt = Math.max(-MU * jn, Math.min(MU * jn, jt));
    body.v = v3.add(body.v, v3.mul(t, jt * INV_M));
    body.w = v3.add(body.w, v3.mul(rt, jt * INV_I));
  }
  function step(dt) {
    body.v[1] += G * dt;
    body.p = v3.add(body.p, v3.mul(body.v, dt));
    const wl = v3.len(body.w);
    if (wl > 1e-6) body.q = quat.norm(quat.mul(quat.axisAngle(v3.mul(body.w, 1 / wl), wl * dt), body.q));
    let grounded = false;
    for (const c of CORNERS) {
      const r = quat.rotate(body.q, c), p = v3.add(body.p, r);
      if (p[1] < 0) { contact(r, [0, 1, 0], -p[1]); grounded = true; }
      if (p[0] > wallX) contact(r, [-1, 0, 0], p[0] - wallX);
      if (p[0] < -wallX) contact(r, [1, 0, 0], -wallX - p[0]);
      if (p[2] > wallZ) contact(r, [0, 0, -1], p[2] - wallZ);
      if (p[2] < -wallZ) contact(r, [0, 0, 1], -wallZ - p[2]);
    }
    if (grounded) { body.w = v3.mul(body.w, 0.996); body.v = [body.v[0] * 0.997, body.v[1], body.v[2] * 0.997]; }
    else body.w = v3.mul(body.w, 0.9995);
  }

  /* --- the roll --- */
  let raf = 0, rolling = false, stillFor = 0, tRoll = 0, settle = null;
  const upFace = () => {
    let best = AXES[0], by = -2;
    for (const ax of AXES) { const y = quat.rotate(body.q, ax)[1]; if (y > by) { by = y; best = ax; } }
    return best;
  };

  function headScreen(up = 1.25) {
    const p = [body.p[0], body.p[1] + up, body.p[2]];
    const c = [0, 1, 2, 3].map((r) => VP[r] * p[0] + VP[4 + r] * p[1] + VP[8 + r] * p[2] + VP[12 + r]);
    return [(c[0] / c[3] * 0.5 + 0.5) * W, (1 - (c[1] / c[3] * 0.5 + 0.5)) * H];
  }
  function showThought(i) {
    factEl.textContent = FACTS[i];
    const [hx, hy] = headScreen();
    const bw = Math.min(300, W - 32);
    const left = Math.max(16, Math.min(W - bw - 16, hx - bw / 2 + 24));
    thought.style.setProperty("--bw", bw + "px");
    thought.style.setProperty("--bl", left + "px");
    thought.style.setProperty("--dx", hx - left + "px");
    // keep the bubble inside the stage. Normally it floats above the die's head;
    // if there isn't room, it drops below the die instead.
    const bh = thought.querySelector(".rf-bubble").offsetHeight || 90;
    const roomAbove = hy - 52 - bh, footY = headScreen(-2.4)[1];
    const below = roomAbove < 10 && H - footY - 14 > bh;
    thought.classList.toggle("is-below", below);
    thought.style.setProperty("--hy", (below ? hy : Math.max(hy, bh + 62)) + "px");
    thought.style.setProperty("--fy", Math.min(footY + 34, H - bh - 10) + "px");
    thought.classList.add("is-on");
  }

  function frame(now) {
    const dt = Math.min(0.033, (now - (frame.t || now)) / 1000) || 0.016;
    frame.t = now;
    if (settle) {
      const k = Math.min(1, (now - settle.t0) / settle.dur), e = 1 - Math.pow(1 - k, 3);
      body.q = quat.slerp(settle.q0, settle.q1, e);
      body.p = settle.p0.map((x, i) => x + (settle.p1[i] - x) * e);
      draw();
      if (k < 1) { raf = requestAnimationFrame(frame); return; }
      settle = null; rolling = false;
      const f = upFace()[3], i = pickFact();
      stage.dataset.face = f;
      meta.textContent = `rolled a ${f} · fact ${i + 1} of ${FACTS.length}`;
      showThought(i);
      return;
    }
    const sub = 6;
    for (let s = 0; s < sub; s++) step(dt / sub);
    draw();
    const moving = v3.len(body.v) > 0.12 || v3.len(body.w) > 0.25 || body.p[1] > 1.15;
    stillFor = moving ? 0 : stillFor + dt;
    if ((stillFor > 0.12 && now - tRoll > 500) || now - tRoll > 5200) {
      // square it up onto the face that's closest to up, so it reads crisply
      // and ease it into the "reading zone", so there's always room for the bubble above it
      const ax = upFace(), wv = quat.rotate(body.q, ax);
      const safeX = Math.max(0, wallX - 2.2);
      const p1 = [Math.max(-safeX, Math.min(safeX, body.p[0])), 1, Math.max(-0.3, Math.min(1.3, body.p[2]))];
      const far = v3.len(v3.sub(p1, body.p));
      settle = { t0: now, dur: 320 + Math.min(380, far * 160), q0: body.q, q1: quat.norm(quat.mul(quat.fromTo(wv, [0, 1, 0]), body.q)), p0: body.p, p1 };
    }
    raf = requestAnimationFrame(frame);
  }

  function throwDie(dir = Math.random() < 0.5 ? 1 : -1, power = 1, aim = null) {
    if (rolling) return;
    rolling = true;
    hint.classList.add("is-gone");
    thought.classList.remove("is-on");
    meta.textContent = "rolling…";
    if (reduced) {
      body.q = quat.norm(quat.mul(quat.axisAngle([0, 1, 0], Math.random() * 6), quat.axisAngle(v3.norm([Math.random() - 0.5, 0, Math.random() - 0.5]), Math.round(Math.random() * 4) * Math.PI / 2)));
      body.p = [0, 1, 0]; draw(); rolling = false;
      const f = upFace()[3], i = pickFact();
      meta.textContent = `rolled a ${f} · fact ${i + 1} of ${FACTS.length}`;
      showThought(i);
      return;
    }
    const sp = 9 + Math.random() * 4;
    body.p = [-dir * (wallX - 0.4), 2.6 + Math.random() * 1.2, (Math.random() - 0.5) * 2.4];
    body.v = aim ? [aim[0] * power, 3 + power * 2, aim[1] * power] : [dir * sp * power, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 3];
    const ax = v3.norm([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]);
    body.w = v3.add(v3.mul(ax, 10 + Math.random() * 10), [0, 0, -dir * 8]);
    body.q = quat.norm(quat.mul(quat.axisAngle(ax, Math.random() * 6.28), body.q));
    stillFor = 0; tRoll = performance.now(); frame.t = 0; settle = null;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  // tap to throw, or flick: drag across the table and let go
  let down = null;
  stage.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  stage.addEventListener("pointerup", (e) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y, dt = Math.max(16, performance.now() - down.t);
    const dist = Math.hypot(dx, dy);
    down = null;
    if (dist < 18) { throwDie(); return; }
    const speed = Math.min(1.6, Math.max(0.6, dist / dt / 1.2));
    const dir = dx >= 0 ? 1 : -1;
    const aim = [(dx / dist) * 12, (dy / dist) * 5];
    throwDie(dir, speed, aim);
  });
  root.querySelector("#rf-roll").addEventListener("click", () => throwDie());

  new ResizeObserver(() => { resize(); draw(); if (thought.classList.contains("is-on") && lastFact >= 0) showThought(lastFact); }).observe(stage);
  new MutationObserver(() => draw()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  resize(); draw();
}
