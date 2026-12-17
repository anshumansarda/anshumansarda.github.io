// The Settings folder: pointless, site-wide, and saved in localStorage.
import { store } from "./games/store.js";
import { AVATARS, pixelArt, paintGlyphs, tailArt } from "./pixel.js";

const DEFAULTS = { theme: "day", avatar: "me", speed: "normal", gravity: true, cursor: true, sound: false, productivity: 50 };
const SPEEDS = { chill: 0.5, normal: 1, fast: 2, chaos: 4 };
const root = document.documentElement;
const listeners = new Set();
let prefs = { ...DEFAULTS, ...store.get("settings", {}) };
if (prefs.avatar !== "me" && !AVATARS[prefs.avatar]) prefs.avatar = "me"; // retired avatars fall back to me

export const speed = () => SPEEDS[prefs.speed] || 1;
export const getPrefs = () => prefs;
export const onSettings = (fn) => listeners.add(fn);

const isNightNow = () => { const h = new Date().getHours(); return h >= 22 || h < 6; };

/* ---------- cursors, drawn the same way as every other icon ---------- */
const ARROW = [
  "k...........", "kk..........", "kwk.........", "kwwk........", "kwwwk.......", "kwwwwk......",
  "kwwwwwk.....", "kwwwwwwk....", "kwwwwwwwk...", "kwwwwwwwwk..", "kwwwwwkkkkk.", "kwwkwwk.....",
  "kwk.kwwk....", "kk..kwwk....", "k....kwwk...", ".....kwwk...", "......kk....",
];
const HAND = [
  ".....kk.........", "....kwwk........", "....kwwk........", "....kwwk........", "....kwwkkk......",
  "....kwwkwwkkk...", "..kkkwwkwwkwwkk.", ".kwwkwwwwwwwwwwk", ".kwwkwwwwwwwwwwk", "..kwwwwwwwwwwwwk",
  "..kwwwwwwwwwwwwk", "...kwwwwwwwwwwk.", "...kwwwwwwwwwwk.", "....kwwwwwwwwk..", "....kwwwwwwwwk..", "....kkkkkkkkkk..",
];
function cursorURL(rows, scale) {
  const w = Math.max(...rows.map((r) => r.length)) * scale, h = rows.length * scale;
  const svg = pixelArt(rows, { k: "#161614", w: "#fffdf7" }).replace("<svg ", `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `);
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
root.style.setProperty("--cur-arrow", cursorURL(ARROW, 2));
root.style.setProperty("--cur-hand", cursorURL(HAND, 2));

/* ---------- apply ---------- */
function apply() {
  const night = prefs.theme === "night" || (prefs.theme === "auto" && isNightNow());
  root.dataset.theme = night ? "night" : "day";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = night ? "#12141c" : "#f2f1ec";
  root.dataset.avatar = prefs.avatar;
  root.dataset.speed = prefs.speed;
  root.style.setProperty("--spd", speed());
  root.dataset.gravity = prefs.gravity ? "on" : "off";
  root.dataset.cursor = prefs.cursor ? "pixel" : "system";
  const alt = document.getElementById("avatar-alt");
  if (alt) {
    const a = AVATARS[prefs.avatar];
    alt.innerHTML = a ? (a.img ? `<img src="${a.img}" alt="" class="sprite" />` : a.tail ? tailArt(a) : pixelArt(a.rows, a.pal)) : "";
    alt.dataset.kind = prefs.avatar;
  }
  listeners.forEach((fn) => fn(prefs));
}

function set(key, val) {
  prefs = { ...prefs, [key]: val };
  store.set("settings", prefs);
  root.classList.add("theme-anim");
  clearTimeout(set.t);
  set.t = setTimeout(() => root.classList.remove("theme-anim"), 700);
  apply();
  render();
}

/* ---------- click sounds ---------- */
let actx = null;
function blip(freq = 660) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = "square";
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 1.5, t + 0.05);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(actx.destination);
    o.start(t); o.stop(t + 0.1);
  } catch { /* no audio */ }
}
document.addEventListener("click", (e) => {
  if (!prefs.sound) return;
  const el = e.target.closest("button, a, [role=button]");
  if (el) blip(el.classList.contains("folder") ? 520 : 700 + Math.random() * 120);
}, true);

/* ---------- the settings window ---------- */
const ROWS = [
  { key: "theme", icon: "moon", ic: "#3e7bf0", title: "Appearance", type: "seg",
    opts: [["day", "Day"], ["night", "Night"], ["auto", "Auto"]],
    desc: { day: "Bright and tidy.", night: "Lights off. Everyone else is asleep.", auto: "Day, until 10pm your time." } },
  { key: "avatar", icon: "person", ic: "#2f9e5b", title: "Avatar", type: "avatar",
    opts: [["me", "Me"], ["cat", "Cat"], ["mario", "Mario"], ["ghost", "Ghost"]],
    desc: { me: "The original.", cat: "Walks around like it owns the place.", mario: "Let's-a go.", ghost: "Spooky, but friendly." } },
  { key: "speed", icon: "bolt", ic: "#f3b52e", title: "Animation speed", type: "seg",
    opts: [["chill", "Chill"], ["normal", "Normal"], ["fast", "Fast"], ["chaos", "Chaos"]],
    desc: { chill: "Everything takes its time.", normal: "As designed.", fast: "Slightly over-caffeinated.", chaos: "You asked for this." } },
  { key: "gravity", icon: "cloud", ic: "#8d8a82", title: "Gravity", type: "toggle",
    desc: { true: "", false: "" } },
  { key: "cursor", icon: "cursor", ic: "#161614", title: "Pixel cursor", type: "toggle", fine: true,
    desc: { true: "", false: "" } },
  { key: "sound", icon: "speaker", ic: "#ea4a3b", title: "Click sounds", type: "toggle",
    desc: { true: "", false: "" } },
  { key: "productivity", icon: "sliders", ic: "#f07a2e", title: "Productivity", type: "range" },
];

function productivityText(v) {
  if (v <= 0) return "Vacation mode. This does nothing.";
  if (v < 35) return "Barely trying. This does nothing.";
  if (v < 70) return "Looking busy. This does nothing.";
  if (v < 100) return "Very busy. Still does nothing.";
  return "Maximum output. It does nothing.";
}

let group = null, appear = null;
function renderAppear() {
  if (!appear) return;
  const r = ROWS[0], v = prefs.theme;
  const ICON = { day: "☀", night: "☾", auto: "◐" };
  const i = Math.max(0, r.opts.findIndex(([k]) => k === v));
  appear.style.setProperty("--i", i);
  if (appear.querySelector(".ap-thumb")) {
    // already built: move the thumb so it slides
    appear.querySelectorAll(".ap-seg").forEach((el) => {
      const on = el.dataset.v === v;
      el.classList.toggle("is-on", on);
      el.setAttribute("aria-checked", String(on));
    });
    return;
  }
  appear.innerHTML = `<span class="ap-thumb" aria-hidden="true"></span>` + r.opts.map(([k, l]) =>
    `<button role="radio" aria-checked="${k === v}" class="ap-seg${k === v ? " is-on" : ""}" data-k="theme" data-v="${k}"><span class="ap-ico" aria-hidden="true">${ICON[k] || ""}</span>${l}</button>`).join("");
}
function render() {
  if (!group) return;
  renderAppear();
  const fineOnly = !matchMedia("(hover: hover) and (pointer: fine)").matches;
  group.innerHTML = ROWS.filter((r) => !(r.fine && fineOnly) && !(appear && r.key === "theme")).map((r) => {
    const v = prefs[r.key];
    let ctrl = "", desc = "";
    if (r.type === "seg") {
      desc = r.desc[v];
      ctrl = `<div class="seg" role="radiogroup" aria-label="${r.title}">${r.opts.map(([k, l]) =>
        `<button role="radio" aria-checked="${k === v}" class="seg-btn${k === v ? " is-on" : ""}" data-k="${r.key}" data-v="${k}">${l}</button>`).join("")}</div>`;
    } else if (r.type === "avatar") {
      desc = r.desc[v];
      ctrl = `<div class="ava-pick" role="radiogroup" aria-label="Avatar">${r.opts.map(([k, l]) => {
        const art = k === "me" ? `<img src="assets/head.png" alt="" class="sprite" />` : AVATARS[k].img ? `<img src="${AVATARS[k].img}" alt="" class="sprite" />` : pixelArt(crop(withTail(AVATARS[k])), AVATARS[k].pal);
        return `<button role="radio" aria-checked="${k === v}" aria-label="${l}" class="ava${k === v ? " is-on" : ""}" data-k="avatar" data-v="${k}">${art}</button>`;
      }).join("")}</div>`;
    } else if (r.type === "toggle") {
      desc = r.desc[String(!!v)];
      ctrl = `<button class="px-toggle${v ? " is-on" : ""}" role="switch" aria-checked="${!!v}" aria-label="${r.title}" data-k="${r.key}" data-toggle><span></span></button>`;
    } else if (r.type === "range") {
      desc = productivityText(v);
      ctrl = `<input class="px-range" type="range" min="0" max="100" step="1" value="${v}" aria-label="Productivity" data-k="${r.key}" style="--p:${v}%" />`;
    }
    return `<div class="set-row${r.type === "avatar" ? " set-row-wide" : ""}">
      <span class="set-ico" style="--ic:${r.ic}" data-glyph="${r.icon}"></span>
      <div class="set-text"><b>${r.title}</b><span data-desc="${r.key}">${desc}</span></div>
      ${ctrl}
    </div>`;
  }).join("");
  paintGlyphs(group);
}

// trim empty rows/columns so every avatar fills its tile the same way
function crop(rows) {
  const filled = (c) => c && c !== "." && c !== " ";
  const ys = rows.map((r, y) => ([...r].some(filled) ? y : -1)).filter((y) => y >= 0);
  let x0 = Infinity, x1 = -1;
  rows.forEach((r) => [...r].forEach((c, x) => { if (filled(c)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }));
  if (!ys.length) return rows;
  return rows.slice(ys[0], ys[ys.length - 1] + 1).map((r) => r.padEnd(x1 + 1, ".").slice(x0, x1 + 1));
}

// tile preview: body + first tail frame merged
const withTail = (a) => (a.tail ? a.rows.map((r, y) => [...r].map((c, x) => (c !== "." ? c : a.tail[0][y][x])).join("")) : a.rows);

export function initSettings() {
  apply();
  setInterval(() => { if (prefs.theme === "auto") apply(); }, 60000);
  group = document.getElementById("set-group");
  appear = document.getElementById("set-appear");
  if (!group) return;
  render();
  paintGlyphs(document.getElementById("settings"));

  const onPick = (e) => {
    const box = e.currentTarget;
    const b = e.target.closest("[data-k]");
    if (!b || b.tagName === "INPUT") return;
    const k = b.dataset.k;
    if (b.hasAttribute("data-toggle")) set(k, !prefs[k]);
    else if (b.dataset.v !== prefs[k]) set(k, b.dataset.v);
    const again = box.querySelector(`[data-k="${k}"]${b.dataset.v ? `[data-v="${b.dataset.v}"]` : ""}`);
    if (again) again.focus({ preventScroll: true });
  };
  group.addEventListener("click", onPick);
  if (appear) appear.addEventListener("click", onPick);
  group.addEventListener("input", (e) => {
    const r = e.target.closest(".px-range");
    if (!r) return;
    const v = +r.value;
    r.style.setProperty("--p", v + "%");
    group.querySelector('[data-desc="productivity"]').textContent = productivityText(v);
    prefs = { ...prefs, productivity: v };
    store.set("settings", prefs);
  });

  // software update: there is only ever one version
  const upd = document.getElementById("upd-btn"), updMsg = document.getElementById("upd-msg");
  upd.addEventListener("click", () => {
    upd.disabled = true;
    updMsg.textContent = "Checking…";
    setTimeout(() => {
      updMsg.textContent = "You're on the latest version. It's also the only version.";
      upd.disabled = false;
    }, 1400);
  });

  // factory reset with a progress bar that takes itself very seriously
  const rb = document.getElementById("reset-btn"), rmsg = document.getElementById("reset-msg");
  const bar = document.getElementById("reset-bar"), fill = bar.querySelector("span");
  rb.addEventListener("click", () => {
    rb.disabled = true;
    bar.hidden = false;
    const steps = ["Reticulating pixels…", "Refolding folders…", "Asking the cat to leave…", "Done. Good as new."];
    let i = 0;
    fill.style.width = "0%";
    const go = () => {
      rmsg.textContent = steps[i];
      fill.style.width = ((i + 1) / steps.length) * 100 + "%";
      i++;
      if (i < steps.length) setTimeout(go, 650);
      else setTimeout(() => {
        prefs = { ...DEFAULTS };
        store.set("settings", prefs);
        apply();
        render();
        rb.disabled = false;
        setTimeout(() => { bar.hidden = true; rmsg.textContent = "Back to how it was."; }, 1600);
      }, 500);
    };
    go();
  });
}
