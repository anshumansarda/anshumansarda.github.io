import { paintGlyphs } from "./pixel.js";
import { initLiquid } from "./liquid.js";
import { initClock } from "./clock.js";
import { initZodiac } from "./zodiac.js";
import { initDJ } from "./dj.js";
import { initXP, initEdu } from "./xp.js";
import { initDice } from "./dice.js";
import { initCodeYard } from "./codeyard.js";
import { initTicker } from "./ticker.js";
import { initAgent } from "./agent.js";
import { initPsst } from "./psst.js";
import { initSecret } from "./secret.js";
import { initSettings, onSettings, speed } from "./settings.js";
import { initAbout } from "./about.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

initSettings();
paintGlyphs();
initLiquid();
initClock();
initZodiac();
initDJ();
initXP();
initEdu();
initDice();
initCodeYard();
initTicker();
initAgent();
initPsst();
initSecret();
initAbout();

/* ---------------- clock + year ---------------- */
const clock = $("#clock");
function tick() {
  const t = new Date();
  clock.textContent = `${t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })} local`;
}
tick();
setInterval(tick, 15000);
$("#year").textContent = new Date().getFullYear();

/* ---------------- loader ---------------- */
const loader = $("#loader");
const pctEl = $("#pct");
const fill = $(".ld-fill");
const bar = $(".ld-bar");
const ldWalker = $(".ld-walker");
let loaded = false;
let finished = false;

const ready = Promise.all([
  document.fonts ? document.fonts.ready : Promise.resolve(),
  new Promise((res) => {
    const img = $(".ld-walker .sprite");
    if (img.complete) res();
    else { img.onload = res; img.onerror = res; }
  }),
]).then(() => { loaded = true; });

const stepEl = $("#ld-step");
const STEPS = [[0, "unpacking folders"], [34, "waking up the walker"], [68, "polishing pixels"], [100, "ready"]];
let stepNow = STEPS[0][1];
function setStep(text) {
  if (text === stepNow) return;
  stepNow = text;
  if (reduced) { stepEl.textContent = text; return; }
  stepEl.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-4px)" }], { duration: 160, easing: "ease-in" }).onfinish = () => {
    stepEl.textContent = text;
    stepEl.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" });
  };
}
function setPct(p) {
  const v = Math.round(p);
  pctEl.textContent = v;
  fill.style.width = p.toFixed(2) + "%";
  bar.setAttribute("aria-valuenow", v);
  setStep(STEPS.filter((x) => v >= x[0]).pop()[1]);
}

function runLoader() {
  const DUR = reduced ? 300 : 2100;
  const start = performance.now();
  loader.classList.add("is-on");
  if (!reduced) {
    ldWalker.classList.add("walking");
    // stroll in and ease to a stop, rather than walking at full speed into a wall
    ldWalker.animate(
      [{ transform: "translateX(-38vw)", opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: "translateX(0)", opacity: 1 }],
      { duration: DUR * 0.9, easing: "cubic-bezier(.25,.6,.35,1)", fill: "both" }
    ).onfinish = () => ldWalker.classList.remove("walking");
  }
  function frame(now) {
    if (finished) return;
    const t = Math.min(1, (now - start) / DUR);
    // hold at 92% until assets are ready
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // ease in-out
    const p = loaded ? eased * 100 : Math.min(eased * 100, 92);
    setPct(p);
    if (t >= 1 && loaded) finishLoader();
    else requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function finishLoader() {
  if (finished) return;
  finished = true;
  setPct(100);
  loader.classList.add("is-ready");
  // a short beat on "ready" before everything moves
  setTimeout(leaveLoader, reduced ? 0 : 380);
}

function leaveLoader() {
  const target = $("#walker .sprite");
  const from = $(".ld-walker .sprite");
  $("#walker").style.opacity = 0;
  document.body.classList.remove("is-loading");

  // let the desk lay out, then fly the loader sprite into the stage
  requestAnimationFrame(() => {
    const a = from.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.bottom - a.bottom;
    const s = b.height / a.height;
    loader.classList.add("is-leaving");
    ldWalker.getAnimations().forEach((an) => an.cancel());
    ldWalker.classList.add("walking");
    const anim = ldWalker.animate(
      [
        { transform: "translate(0,0) scale(1)", transformOrigin: "50% 100%" },
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, transformOrigin: "50% 100%" },
      ],
      { duration: reduced ? 1 : 950, easing: "cubic-bezier(.65,0,.35,1)", fill: "forwards" }
    );
    anim.onfinish = () => {
      $("#walker").style.opacity = 1;
      loader.classList.add("done");
      setTimeout(() => loader.remove(), 600);
      route();
    };
  });
}

ready.then(runLoader);
addEventListener("keydown", skip);
loader.addEventListener("pointerdown", skip);
function skip() {
  if (finished) return removeEventListener("keydown", skip);
  if (loaded) finishLoader();
}

/* ---------------- walker follows your cursor between folders ---------------- */
const walker = $("#walker");
let walkerX = 0;
let walkTimer;
function walkTo(x) {
  if (reduced) return;
  const dist = Math.abs(x - walkerX);
  if (dist < 2) return;
  walker.classList.toggle("left", x < walkerX);
  const dur = Math.min(1.1, 0.25 + dist / 520) / speed();
  walker.style.setProperty("--wdur", `${dur}s`);
  walker.style.setProperty("--wx", `${x}px`);
  walker.classList.add("walking");
  walkerX = x;
  clearTimeout(walkTimer);
  walkTimer = setTimeout(() => walker.classList.remove("walking"), dur * 1000);
}

// Chaos mode (Settings): the walker wanders around on its own
let wander = 0;
function setWander(on) {
  clearInterval(wander);
  if (!on || reduced) return;
  wander = setInterval(() => {
    if (openWin || document.hidden) return;
    const half = $(".stage").offsetWidth / 2 - 60;
    walkTo((Math.random() * 2 - 1) * Math.max(40, half));
  }, 900);
}
onSettings((p) => setWander(p.speed === "chaos"));
setWander(document.documentElement.dataset.speed === "chaos");
function folderOffset(folder) {
  const stage = $(".stage").getBoundingClientRect();
  const r = folder.getBoundingClientRect();
  return r.left + r.width / 2 - (stage.left + stage.width / 2);
}

/* ---------------- folders ---------------- */
const folders = $$(".folder");
let lastOrigin = null;
let leaveTimer;

folders.forEach((f) => {
  const body = $(".f-body", f);
  const front = $(".f-front", f);

  if (finePointer) {
    f.addEventListener("pointermove", (e) => {
      const r = body.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      f.style.setProperty("--ty", `${x * 18}deg`);
      f.style.setProperty("--tx", `${-y * 14}deg`);
      const fr = front.getBoundingClientRect();
      f.style.setProperty("--mx", `${e.clientX - fr.left}px`);
      f.style.setProperty("--my", `${e.clientY - fr.top}px`);
    });
    f.addEventListener("pointerleave", () => {
      f.style.setProperty("--tx", "0deg");
      f.style.setProperty("--ty", "0deg");
      f.style.setProperty("--mx", "50%");
      f.style.setProperty("--my", "30%");
    });
  }

  const near = () => { clearTimeout(leaveTimer); walkTo(folderOffset(f)); };
  f.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") near(); });
  f.addEventListener("focus", near);
  f.addEventListener("click", () => {
    lastOrigin = f;
    walkTo(folderOffset(f));
    if (!reduced) {
      walker.classList.remove("hop");
      void walker.offsetWidth;
      walker.classList.add("hop");
    }
    setTimeout(() => { location.hash = f.dataset.open; }, reduced ? 0 : 160);
  });
});
$(".folders").addEventListener("pointerleave", () => {
  leaveTimer = setTimeout(() => walkTo(0), 900);
});
addEventListener("resize", () => { walkerX = 0; walker.style.setProperty("--wdur", "0s"); walker.style.setProperty("--wx", "0px"); });

/* ---------------- windows + routing ---------------- */
const scrim = $("#scrim");
const desk = $("#desk");
let openWin = null;
let activeGame = null; // { name, cleanup }

const games = {
  coin: () => import("./games/coin.js"),
  memory: () => import("./games/memory.js"),
  puzzle: () => import("./games/puzzle.js"),
  paint: () => import("./games/paint.js"),
  blackjack: () => import("./games/blackjack.js"),
  snake: () => import("./games/snake.js"),
  roulette: () => import("./games/roulette.js"),
  slots: () => import("./games/slots.js"),
  tictactoe: () => import("./games/tictactoe.js"),
};

function parseHash() {
  const [win, sub] = location.hash.replace(/^#\/?/, "").split("/");
  return { win, sub };
}

function route() {
  if (!finished) return;
  const { win, sub } = parseHash();
  if (win === "contact" || win === "settings") {
    if (openWin) closeWindow(false);
    openMe(win === "settings");
    return;
  }
  const el = win && $(`#win-${win}`);
  if (!el) { if (openWin) closeWindow(false); return; }
  closeMe(false);
  if (openWin !== el) {
    const sibling = !!openWin;
    if (openWin) {
      if (openWin.id === "win-games") showGame(null);
      hideWin(openWin, true);
    }
    showWin(el, sibling);
  }
  if (win === "games") showGame(sub);
  if (el.querySelector(".doc")) showDoc(el, sub);
  if (win === "map" && !globeLoaded) {
    globeLoaded = true;
    import("./globe.js").then((m) => m.initGlobe());
  }
}
let globeLoaded = false;
addEventListener("hashchange", route);

const originFor = (el) => folders.find((f) => f.dataset.open === (el.dataset.parent || el.id.replace("win-", "")));

function showWin(el, sibling = false) {
  if (lastOrigin && `win-${lastOrigin.dataset.open}` !== el.id) lastOrigin = null;
  openWin = el;
  el.hidden = false;
  scrim.hidden = false;
  desk.inert = true;
  requestAnimationFrame(() => scrim.classList.add("show"));
  const origin = lastOrigin || originFor(el);
  if (sibling && !reduced) {
    // moving between a folder and something inside it: a quiet slide, no zoom
    el.animate([{ opacity: 0, transform: "translateY(10px) scale(.985)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
  } else if (!reduced && origin) {
    const o = $(".f-body", origin).getBoundingClientRect();
    const w = el.getBoundingClientRect();
    const dx = o.left + o.width / 2 - (w.left + w.width / 2);
    const dy = o.top + o.height / 2 - (w.top + w.height / 2);
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(0.16)`, opacity: 0, borderRadius: "60px" },
        { transform: "none", opacity: 1, borderRadius: getComputedStyle(el).borderRadius },
      ],
      { duration: 520, easing: "cubic-bezier(.2,.9,.25,1.04)" }
    );
  }
  $("[data-close]", el).focus({ preventScroll: true });
}

function hideWin(el, instant) {
  const origin = originFor(el);
  const done = () => { el.hidden = true; };
  if (instant || reduced || !origin) { done(); return; }
  const o = $(".f-body", origin).getBoundingClientRect();
  const w = el.getBoundingClientRect();
  const dx = o.left + o.width / 2 - (w.left + w.width / 2);
  const dy = o.top + o.height / 2 - (w.top + w.height / 2);
  el.animate(
    [{ transform: "none", opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(0.16)`, opacity: 0 }],
    { duration: 320, easing: "cubic-bezier(.5,0,.75,0)" }
  ).onfinish = done;
}

function closeWindow(updateHash = true) {
  if (!openWin) return;
  const el = openWin;
  const origin = originFor(el);
  if (el.id === "win-games") showGame(null);
  if (el.querySelector(".doc")) setTimeout(() => showDoc(el, null), 340);
  hideWin(el);
  openWin = null;
  scrim.classList.remove("show");
  setTimeout(() => { if (!openWin) scrim.hidden = true; }, 350);
  desk.inert = false;
  if (updateHash && location.hash) history.pushState(null, "", location.pathname + location.search);
  if (origin) origin.focus({ preventScroll: true });
  lastOrigin = null;
}

$$("[data-close]").forEach((b) => b.addEventListener("click", () => closeWindow()));
scrim.addEventListener("click", () => closeWindow());

/* ---------------- folders of files (about, work) ---------------- */
const winTitles = new Map();
function showDoc(el, name) {
  if (!el || !$(".folder-home", el)) return; // windows without files (map, games) have nothing to show
  const title = $(".win-bar h2", el);
  if (!winTitles.has(el)) winTitles.set(el, title.textContent);
  const home = $(".folder-home", el);
  const back = $("[data-doc-back]", el);
  const doc = name && $(`.doc[data-doc="${name}"]`, el);
  $$(".doc", el).forEach((d) => { d.hidden = d !== doc; });
  home.hidden = !!doc;
  back.hidden = !doc;
  title.textContent = doc ? doc.dataset.title : winTitles.get(el);
  $(".win-body", el).scrollTop = 0;
  if (doc && !reduced) doc.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
  if (doc) back.focus({ preventScroll: true });
}
$$("[data-doc-open]").forEach((f) => f.addEventListener("click", () => {
  const win = f.closest(".win").id.replace("win-", "");
  location.hash = `${win}/${f.dataset.docOpen}`;
}));
$$("[data-doc-back]").forEach((b) => b.addEventListener("click", () => {
  location.hash = b.closest(".win").id.replace("win-", "");
}));

$$("[data-goto]").forEach((b) => b.addEventListener("click", () => { location.hash = b.dataset.goto; }));
$$("[data-parent-back]").forEach((b) => b.addEventListener("click", () => {
  location.hash = b.closest(".win").dataset.parent;
}));

/* ---------------- profile sheet: contact + settings ---------------- */
const meBtn = $("#me-btn");
const mePop = $("#mepop");
function openMe(toSettings = false) {
  if (!mePop.hidden) {
    if (toSettings) $("#me-settings").scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
    return;
  }
  mePop.hidden = false;
  meBtn.setAttribute("aria-expanded", "true");
  $(".me-scroll", mePop).scrollTop = 0;
  if (!reduced) {
    mePop.animate(
      [{ opacity: 0, transform: "translateY(-8px) scale(.96)", filter: "blur(4px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }],
      { duration: 320, easing: "cubic-bezier(.2,.9,.25,1)" }
    );
  }
  if (toSettings) requestAnimationFrame(() => $("#me-settings").scrollIntoView({ block: "start" }));
  $("#me-x").focus({ preventScroll: true });
}
function closeMe(updateHash = true) {
  if (mePop.hidden) return;
  meBtn.setAttribute("aria-expanded", "false");
  const done = () => { mePop.hidden = true; };
  if (reduced) done();
  else mePop.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px) scale(.97)" }], { duration: 180, easing: "ease-in" }).onfinish = done;
  const { win } = parseHash();
  if (updateHash && (win === "contact" || win === "settings")) history.pushState(null, "", location.pathname + location.search);
}
meBtn.addEventListener("click", (e) => { e.stopPropagation(); if (mePop.hidden) openMe(); else closeMe(); });
$("#me-x").addEventListener("click", () => { closeMe(); meBtn.focus({ preventScroll: true }); });
addEventListener("pointerdown", (e) => {
  if (!mePop.hidden && !e.target.closest("#me-wrap")) closeMe();
});

/* ---------------- games ---------------- */
const menu = $("#game-menu");
const stage = $("#game-stage");
const backBtn = $("[data-game-back]");
const gamesTitle = $("#t-games");
const titles = { coin: "Heads or Tails", blackjack: "Blackjack", snake: "Snake", roulette: "Roulette", slots: "Slots", tictactoe: "Tic Tac Toe+", memory: "Memory", puzzle: "Puzzle", paint: "Pixel Paint" };

$$(".game-card").forEach((c) => c.addEventListener("click", () => { location.hash = `games/${c.dataset.game}`; }));
backBtn.addEventListener("click", () => { location.hash = parseHash().sub ? "games" : "extras"; });

async function showGame(name) {
  if (activeGame && activeGame.name === name) return;
  if (activeGame) { activeGame.cleanup && activeGame.cleanup(); activeGame = null; }
  stage.innerHTML = "";
  if (!name || !games[name]) {
    stage.hidden = true;
    menu.hidden = false;
    backBtn.hidden = false;
    gamesTitle.textContent = "Games";
    return;
  }
  menu.hidden = true;
  stage.hidden = false;
  backBtn.hidden = false;
  gamesTitle.textContent = titles[name];
  activeGame = { name, cleanup: null };
  const mod = await games[name]();
  if (!activeGame || activeGame.name !== name) return;
  activeGame.cleanup = mod.mount(stage);
  backBtn.focus({ preventScroll: true });
}

/* ---------------- keyboard ---------------- */
addEventListener("keydown", (e) => {
  if (!finished) return;
  if (e.key === "Escape" && !mePop.hidden) {
    e.preventDefault();
    closeMe();
    meBtn.focus({ preventScroll: true });
    return;
  }
  if (e.key === "Escape" && openWin) {
    e.preventDefault();
    const { win, sub } = parseHash();
    if (sub) location.hash = win;
    else if (openWin.dataset.parent) location.hash = openWin.dataset.parent;
    else closeWindow();
    return;
  }
  if (!openWin && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const map = { 1: "about", 2: "work", 3: "extras" };
    if (map[e.key]) {
      const f = folders.find((x) => x.dataset.open === map[e.key]);
      f.click();
    }
  }
  // simple focus trap inside the open window
  if (e.key === "Tab" && openWin) {
    const items = $$('button:not([hidden]):not([disabled]), a[href], [tabindex="0"]', openWin).filter((n) => n.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

/* "soon" socials do nothing */
$$(".soc.is-soon").forEach((a) => a.addEventListener("click", (e) => e.preventDefault()));
