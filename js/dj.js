// Two-deck DJ in About → DJ Deck.
// Two synthesized loops (same tempo, so they always line up), real vinyl-style
// playback that can run backwards for scratching, per-deck volume, an
// equal-power crossfader and a filter sweep. While it plays, the whole site
// moves to the beat and the crossfader shifts its colour.

const BPM = 124;
const STEP = 60 / BPM / 4;          // one sixteenth
const STEPS = 64;                   // four bars
const LOOP = STEPS * STEP;          // seconds
const DEG_PER_SEC = 200;            // 33⅓ rpm
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const DECKS = [
  { id: "a", title: "Kolkata Kicks", sub: "drums + bass", color: "#3a86ff" },
  { id: "b", title: "Ohio Night Drive", sub: "chords + arp", color: "#ff006e" },
];

/* ---------------- the record player, as an AudioWorklet ---------------- */
const WORKLET = `
class Deck extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: "rate", defaultValue: 0, minValue: -12, maxValue: 12, automationRate: "k-rate" }]; }
  constructor() {
    super();
    this.L = null; this.R = null; this.len = 0; this.pos = 0; this.n = 0;
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.L) { this.L = d.L; this.R = d.R; this.len = d.L.length; }
      if (typeof d.seek === "number" && this.len) this.pos = d.seek * this.len;
    };
  }
  process(_, outputs, params) {
    const out = outputs[0], oL = out[0], oR = out[1] || out[0];
    if (!this.L) return true;
    const rate = params.rate[0], len = this.len;
    // a record barely moving makes barely any sound
    const amp = Math.min(1, Math.abs(rate) * 3);
    let p = this.pos;
    for (let i = 0; i < oL.length; i++) {
      const i0 = Math.floor(p), f = p - i0, i1 = i0 + 1 >= len ? 0 : i0 + 1;
      oL[i] = (this.L[i0] + (this.L[i1] - this.L[i0]) * f) * amp;
      oR[i] = (this.R[i0] + (this.R[i1] - this.R[i0]) * f) * amp;
      p += rate;
      if (p >= len) p -= len; else if (p < 0) p += len;
    }
    this.pos = p;
    if (++this.n % 6 === 0) this.port.postMessage(p / len);
    return true;
  }
}
registerProcessor("deck", Deck);`;

/* ---------------- the two loops, rendered once ---------------- */
function noise(ac, secs) {
  const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * secs), ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function kick(ac, out, t) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
  g.gain.setValueAtTime(1, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.36);
}
function hit(ac, out, nb, t, { type = "highpass", f = 7500, q = 0.7, len = 0.05, vol = 0.2, pan = 0 }) {
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
  s.buffer = nb; fl.type = type; fl.frequency.value = f; fl.Q.value = q; p.pan.value = pan;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(fl).connect(g).connect(p).connect(out); s.start(t); s.stop(t + len + 0.02);
}
function synth(ac, out, t, freq, { type = "sawtooth", len = 0.2, vol = 0.15, cut = 1800, cutEnd = 300, pan = 0, attack = 0.005 }) {
  const o = ac.createOscillator(), fl = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
  o.type = type; o.frequency.value = freq; p.pan.value = pan;
  fl.type = "lowpass"; fl.Q.value = 4;
  fl.frequency.setValueAtTime(cut, t); fl.frequency.exponentialRampToValueAtTime(cutEnd, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(fl).connect(g).connect(p).connect(out); o.start(t); o.stop(t + len + 0.05);
}
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

async function renderLoop(which, rate) {
  const ac = new OfflineAudioContext(2, Math.round(LOOP * rate), rate);
  const bus = ac.createGain(); bus.gain.value = 0.8; bus.connect(ac.destination);
  const nb = noise(ac, 1);
  if (which === 0) {
    const BASS = [33, 0, 33, 0, 0, 33, 0, 36, 33, 0, 31, 0, 0, 28, 0, 31];
    for (let s = 0; s < STEPS; s++) {
      const t = s * STEP, k = s % 16;
      if (k % 4 === 0) kick(ac, bus, t);
      if (k === 4 || k === 12) hit(ac, bus, nb, t, { type: "bandpass", f: 1500, q: 0.9, len: 0.16, vol: 0.5 });
      if (k % 4 === 2) hit(ac, bus, nb, t, { len: 0.14, vol: 0.2, pan: 0.2 });
      else if (k % 2 === 1) hit(ac, bus, nb, t, { len: 0.035, vol: 0.12, pan: -0.2 });
      if (BASS[k] && k % 4 !== 0) synth(ac, bus, t, hz(BASS[k]), { len: 0.22, vol: 0.32, cut: 1100, cutEnd: 160 });
    }
  } else {
    // Am7 – Fmaj7 – C – G, stabs on the off-beats, an arp running underneath
    const CH = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]];
    const verb = ac.createConvolver();
    const ir = ac.createBuffer(2, Math.round(rate * 1.6), rate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    verb.buffer = ir;
    const wet = ac.createGain(); wet.gain.value = 0.35;
    verb.connect(wet).connect(bus);
    const send = ac.createGain(); send.connect(bus); send.connect(verb);
    for (let s = 0; s < STEPS; s++) {
      const t = s * STEP, k = s % 16, chord = CH[Math.floor(s / 16)];
      if (k === 2 || k === 7 || k === 10 || k === 14) chord.forEach((n, i) => synth(ac, send, t, hz(n), { len: 0.32, vol: 0.07, cut: 2600, cutEnd: 500, pan: (i - 1.5) * 0.25 }));
      const arp = chord[(s * 3) % 4] + 12;
      synth(ac, send, t, hz(arp), { type: "triangle", len: 0.12, vol: 0.06, cut: 5000, cutEnd: 1500, pan: Math.sin(s / 3) * 0.5 });
      if (k % 2 === 0) hit(ac, bus, nb, t + STEP * 0.5, { type: "bandpass", f: 9000, q: 1.2, len: 0.05, vol: 0.09, pan: 0.35 });
      if (k === 0) synth(ac, send, t, hz(chord[0] - 24), { type: "sine", len: STEP * 15, vol: 0.18, cut: 400, cutEnd: 300, attack: 0.04 });
    }
  }
  return ac.startRendering();
}

/* ---------------- UI ---------------- */
function deckHTML(d) {
  return `
  <div class="dj-deck2" data-deck="${d.id}" style="--dc:${d.color}">
    <div class="dj-plat" data-plat aria-label="${d.title}: drag to scratch" role="slider" tabindex="0">
      <div class="dj-rec"><span class="dj-lbl"><i></i></span></div>
      <span class="dj-mark"></span>
    </div>
    <div class="dj-meta"><b>${d.title}</b><span class="mono">${d.sub}</span></div>
    <button class="px-btn dj-go" data-go aria-pressed="false"><span class="dj-go-ico"></span><span class="dj-go-t">Play</span></button>
  </div>`;
}

export function initDJ() {
  const root = document.getElementById("dj2");
  if (!root) return;
  root.innerHTML = `
    <p class="dj-help">Two loops at ${BPM} bpm, always in time. Hit play on both, ride the crossfader, and drag a record to scratch.</p>
    <div class="dj-rig">
      ${deckHTML(DECKS[0])}
      <div class="dj-mixer">
        <div class="dj-vus"><span class="dj-vu" data-vu="a"><i></i></span><span class="dj-vu" data-vu="b"><i></i></span></div>
        <div class="dj-vols">
          <label><input type="range" min="0" max="100" value="85" data-vol="a" aria-label="Deck A volume" /><span class="mono">A</span></label>
          <label><input type="range" min="0" max="100" value="85" data-vol="b" aria-label="Deck B volume" /><span class="mono">B</span></label>
        </div>
        <label class="dj-knob"><span class="mono">filter</span><input type="range" min="-100" max="100" value="0" data-filter aria-label="Filter: left is low-pass, right is high-pass" /></label>
      </div>
      ${deckHTML(DECKS[1])}
    </div>
    <label class="dj-xf"><span class="mono">A</span><input type="range" min="0" max="100" value="50" data-xf aria-label="Crossfader" /><span class="mono">B</span></label>
    <p class="dj-status mono" aria-live="polite">Loading records…</p>`;

  const status = root.querySelector(".dj-status");
  const decks = DECKS.map((d) => ({
    ...d,
    el: root.querySelector(`[data-deck="${d.id}"]`),
    playing: false, scratching: false, pos: 0, node: null, vol: null, xf: null, an: null,
    lastAng: 0, lastT: 0, lastMove: 0, angle: 0,
  }));

  let ac = null, ready = null, master = null, lp = null, hpf = null, mAn = null, raf = 0;
  let xf = 0.5, peak = 0.2;

  function buildAudio() {
    if (ready) return ready;
    ready = (async () => {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
      await ac.audioWorklet.addModule(url);
      master = ac.createGain(); master.gain.value = 0.7;
      lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 20000; lp.Q.value = 6;
      hpf = ac.createBiquadFilter(); hpf.type = "highpass"; hpf.frequency.value = 10; hpf.Q.value = 6;
      mAn = ac.createAnalyser(); mAn.fftSize = 512; mAn.smoothingTimeConstant = 0.6;
      lp.connect(hpf).connect(master).connect(mAn).connect(ac.destination);
      const bufs = await Promise.all([renderLoop(0, ac.sampleRate), renderLoop(1, ac.sampleRate)]);
      decks.forEach((d, i) => {
        d.node = new AudioWorkletNode(ac, "deck", { numberOfInputs: 0, outputChannelCount: [2] });
        d.node.port.postMessage({ L: bufs[i].getChannelData(0), R: bufs[i].getChannelData(1) });
        d.node.port.onmessage = (e) => { d.pos = e.data; };
        d.vol = ac.createGain(); d.vol.gain.value = 0.85;
        d.xf = ac.createGain();
        d.an = ac.createAnalyser(); d.an.fftSize = 256;
        d.node.connect(d.vol).connect(d.xf).connect(lp);
        d.xf.connect(d.an);
      });
      setXF(xf);
      status.textContent = "Ready. Press play.";
    })().catch(() => {
      status.textContent = "This browser can't run the decks. Try Chrome, Safari or Firefox.";
      ready = null;
      throw new Error("no audio");
    });
    return ready;
  }

  const rateParam = (d) => d.node.parameters.get("rate");
  function motor(d, on) {
    if (!ac || !d.node) return;
    // spin up fast, brake slowly, like a real turntable
    rateParam(d).setTargetAtTime(on ? 1 : 0, ac.currentTime, on ? 0.05 : 0.22);
  }

  function setXF(x) {
    xf = x;
    if (!ac) return;
    decks[0].xf.gain.setTargetAtTime(Math.cos(x * Math.PI / 2), ac.currentTime, 0.01);
    decks[1].xf.gain.setTargetAtTime(Math.sin(x * Math.PI / 2), ac.currentTime, 0.01);
    document.documentElement.style.setProperty("--xf", x.toFixed(3));
  }

  async function toggle(d) {
    try { await buildAudio(); } catch { return; }
    await ac.resume();
    const other = decks.find((o) => o !== d);
    if (!d.playing) {
      // drop it in time with the other record
      if (other.playing) d.node.port.postMessage({ seek: other.pos });
      d.playing = true;
      motor(d, true);
    } else {
      d.playing = false;
      motor(d, false);
    }
    const b = d.el.querySelector("[data-go]");
    b.setAttribute("aria-pressed", String(d.playing));
    b.querySelector(".dj-go-t").textContent = d.playing ? "Stop" : "Play";
    d.el.classList.toggle("is-on", d.playing);
    const on = decks.filter((x) => x.playing).length;
    status.textContent = on === 2 ? "Both decks live. Ride the crossfader." : on === 1 ? "One deck live. Drop the other one in, it'll land on the beat." : "Stopped. Press play.";
    syncLive();
  }

  /* --- scratching --- */
  decks.forEach((d) => {
    const plat = d.el.querySelector("[data-plat]");
    const angleAt = (e) => {
      const r = plat.getBoundingClientRect();
      return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
    };
    plat.addEventListener("pointerdown", async (e) => {
      e.preventDefault();
      try { await buildAudio(); } catch { return; }
      await ac.resume();
      d.scratching = true;
      d.lastAng = angleAt(e); d.lastT = performance.now(); d.lastMove = d.lastT;
      try { plat.setPointerCapture(e.pointerId); } catch {}
      // hand on the record: it stops
      rateParam(d).setTargetAtTime(0, ac.currentTime, 0.015);
      d.el.classList.add("is-scratch");
      syncLive();
    });
    plat.addEventListener("pointermove", (e) => {
      if (!d.scratching || !ac) return;
      const a = angleAt(e), now = performance.now();
      let da = a - d.lastAng;
      if (da > 180) da -= 360; else if (da < -180) da += 360;
      const dt = Math.max(1, now - d.lastT) / 1000;
      const rate = Math.max(-10, Math.min(10, da / dt / DEG_PER_SEC));
      rateParam(d).setTargetAtTime(rate, ac.currentTime, 0.012);
      d.lastAng = a; d.lastT = now; d.lastMove = now;
      document.documentElement.style.setProperty("--scr", Math.max(-1, Math.min(1, rate / 4)).toFixed(3));
    });
    const release = () => {
      if (!d.scratching) return;
      d.scratching = false;
      d.el.classList.remove("is-scratch");
      document.documentElement.style.setProperty("--scr", "0");
      motor(d, d.playing);
      syncLive();
    };
    plat.addEventListener("pointerup", release);
    plat.addEventListener("pointercancel", release);
    // keyboard: arrows nudge the record back and forth
    plat.addEventListener("keydown", async (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      try { await buildAudio(); } catch { return; }
      await ac.resume();
      const p = rateParam(d), t = ac.currentTime;
      p.setTargetAtTime(e.key === "ArrowLeft" ? -2.5 : 3, t, 0.01);
      p.setTargetAtTime(d.playing ? 1 : 0, t + 0.12, 0.04);
    });
    d.el.querySelector("[data-go]").addEventListener("click", () => toggle(d));
  });

  root.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.xf !== undefined) setXF(t.value / 100);
    if (t.dataset.vol && ac) decks.find((d) => d.id === t.dataset.vol).vol.gain.setTargetAtTime(t.value / 100, ac.currentTime, 0.02);
    if (t.dataset.filter !== undefined && ac) {
      const v = t.value / 100, now = ac.currentTime;
      lp.frequency.setTargetAtTime(v < 0 ? 20000 * Math.pow(0.012, -v) : 20000, now, 0.03);
      hpf.frequency.setTargetAtTime(v > 0 ? 10 * Math.pow(300, v) : 10, now, 0.03);
    }
  });
  root.querySelector("[data-xf]").addEventListener("dblclick", (e) => { e.target.value = 50; setXF(0.5); });

  /* --- the site moves with it --- */
  const html = document.documentElement;
  const pill = document.createElement("button");
  pill.className = "dj-pill mono";
  pill.hidden = true;
  pill.innerHTML = `<span class="dj-pill-dot"></span><span class="dj-pill-t">2 decks live</span><span class="dj-pill-x">stop</span>`;
  document.body.appendChild(pill);
  pill.addEventListener("click", () => decks.forEach((d) => { if (d.playing) toggle(d); }));

  const freq = new Uint8Array(256), wave = new Uint8Array(256);
  function loop() {
    raf = requestAnimationFrame(loop);
    // records turn with the audio, scratches included
    decks.forEach((d) => {
      const ang = d.pos * LOOP * DEG_PER_SEC;
      d.el.querySelector(".dj-rec").style.transform = `rotate(${ang % 360}deg)`;
      if (d.scratching && performance.now() - d.lastMove > 40) rateParam(d).setTargetAtTime(0, ac.currentTime, 0.02);
      d.an.getByteTimeDomainData(wave);
      let sum = 0;
      for (let i = 0; i < wave.length; i++) { const v = (wave[i] - 128) / 128; sum += v * v; }
      const lvl = Math.min(1, Math.sqrt(sum / wave.length) * 4);
      root.querySelector(`[data-vu="${d.id}"]`).style.setProperty("--lvl", lvl.toFixed(3));
    });
    // low end drives the pulse
    mAn.getByteFrequencyData(freq);
    let low = 0;
    for (let i = 1; i < 6; i++) low += freq[i];
    low /= 5 * 255;
    peak = Math.max(peak * 0.995, low, 0.15);
    const beat = Math.max(0, (low / peak - 0.55) / 0.45);
    html.style.setProperty("--beat", reduced ? "0" : beat.toFixed(3));
    pill.querySelector(".dj-pill-t").textContent = decks.filter((d) => d.playing).map((d) => d.title).join(" × ") || "scratching";
  }

  function syncLive() {
    const live = decks.some((d) => d.playing || d.scratching);
    html.classList.toggle("dj-live", live);
    pill.hidden = !decks.some((d) => d.playing);
    if (live && !raf && ac) loop();
    if (!live && raf) {
      // let the meters and records settle before stopping the loop
      setTimeout(() => {
        if (decks.some((d) => d.playing || d.scratching)) return;
        cancelAnimationFrame(raf); raf = 0;
        html.style.setProperty("--beat", "0");
        root.querySelectorAll(".dj-vu").forEach((v) => v.style.setProperty("--lvl", 0));
      }, 900);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (!ac) return;
    if (document.hidden) ac.suspend(); else if (decks.some((d) => d.playing)) ac.resume();
  });
  html.style.setProperty("--xf", "0.5");
}
