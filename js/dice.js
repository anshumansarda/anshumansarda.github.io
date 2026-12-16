// About → Roll a Fact.
// A real 3D die (six CSS faces) is thrown across a table seen from a low side
// angle. It bounces, tumbles, slides to a stop with a face up, and then "thinks"
// the fact in a bubble over its head.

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

// which pips are lit on a 3×3 grid, per face value
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// cube faces and the rotation that brings each one to the top
const FACES = [
  { n: 1, tf: "rotateX(90deg)", up: [0, 0] },
  { n: 2, tf: "", up: [90, 0] },
  { n: 3, tf: "rotateY(90deg)", up: [0, -90] },
  { n: 4, tf: "rotateY(-90deg)", up: [0, 90] },
  { n: 5, tf: "rotateY(180deg)", up: [-90, 0] },
  { n: 6, tf: "rotateX(-90deg)", up: [180, 0] },
];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

export function initDice() {
  const root = document.getElementById("dice");
  if (!root) return;
  root.innerHTML = `
    <div class="rf-stage" id="rf-stage">
      <div class="rf-world">
        <div class="rf-floor"></div>
        <div class="rf-shadow" id="rf-shadow"></div>
        <div class="rf-die" id="rf-die">
          <div class="rf-cube" id="rf-cube">
            <span class="rf-core rf-core-x"></span><span class="rf-core rf-core-y"></span><span class="rf-core rf-core-z"></span>
            ${FACES.map((f) => `<div class="rf-face" style="transform:${f.tf} translateZ(var(--h))">${
              Array.from({ length: 9 }, (_, i) => `<i${PIPS[f.n].includes(i) ? ' class="on"' : ""}></i>`).join("")}</div>`).join("")}
          </div>
        </div>
      </div>
      <div class="rf-thought" id="rf-thought" aria-hidden="true">
        <span class="rf-dot d1"></span><span class="rf-dot d2"></span><span class="rf-dot d3"></span>
        <div class="rf-bubble"><p id="rf-fact"></p></div>
      </div>
      <p class="rf-hint mono" id="rf-hint">tap anywhere to throw</p>
    </div>
    <div class="rf-bar">
      <button class="px-btn rf-roll" id="rf-roll"><span class="rf-roll-ico"></span>Roll</button>
      <span class="rf-meta mono" id="rf-meta" aria-live="polite">${FACTS.length} facts inside</span>
    </div>`;

  const stage = root.querySelector("#rf-stage");
  const die = root.querySelector("#rf-die");
  const cube = root.querySelector("#rf-cube");
  const shadow = root.querySelector("#rf-shadow");
  const thought = root.querySelector("#rf-thought");
  const factEl = root.querySelector("#rf-fact");
  const meta = root.querySelector("#rf-meta");
  const hint = root.querySelector("#rf-hint");
  const SIZE = () => die.offsetWidth;

  let last = -1, rolling = false, raf = 0, rest = { x: 0, yaw: 20, face: FACES[0] };
  function place(x, h, rx, rz, yaw) {
    const s = SIZE();
    die.style.transform = `translate3d(${x}px, ${-h}px, 0)`;
    cube.style.transform = `rotateY(${yaw}deg) rotateX(${rx}deg) rotateZ(${rz}deg)`;
    const k = Math.max(0, 1 - h / (s * 2.2));
    shadow.style.transform = `translateX(${x}px) rotateX(90deg) scale(${0.55 + 0.45 * k})`;
    shadow.style.opacity = (0.15 + 0.4 * k).toFixed(3);
  }
  place(0, 0, 0, 0, rest.yaw);

  // two soft bounces, then it rolls out and rocks to a stop
  const HOPS = [[0.30, 1.35], [0.17, 0.42], [0.09, 0.1]];
  const FLIGHT = HOPS.reduce((a, [d]) => a + d, 0);
  function heightAt(p) {
    let t = p;
    for (const [d, hgt] of HOPS) {
      if (t < d) { const u = t / d; return 4 * hgt * u * (1 - u); }
      t -= d;
    }
    return 0;
  }
  const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

  function showThought(i) {
    factEl.textContent = FACTS[i];
    const W = stage.clientWidth, bw = Math.min(300, W - 32);
    thought.style.setProperty("--bw", bw + "px");
    // centre the bubble over the die, but keep it inside the stage
    const cx = W / 2 + rest.x;
    const left = Math.max(16, Math.min(W - bw - 16, cx - bw / 2 + 24));
    thought.style.setProperty("--bl", left + "px");
    thought.style.setProperty("--dx", (cx - left) + "px");
    thought.classList.add("is-on");
  }

  function roll() {
    if (rolling) return;
    rolling = true;
    hint.classList.add("is-gone");
    thought.classList.remove("is-on");
    let i;
    do { i = Math.floor(Math.random() * FACTS.length); } while (i === last && FACTS.length > 1);
    last = i;
    const face = FACES[Math.floor(Math.random() * 6)];
    const W = stage.clientWidth, s = SIZE();
    const span = Math.max(40, W / 2 - s * 1.4);
    // throw from one side, land somewhere in the middle third
    const dir = Math.random() < 0.5 ? 1 : -1;
    const x0 = -dir * (W / 2 + s), x1 = dir * (Math.random() * 0.5) * span;
    const yaw0 = rest.yaw, yaw1 = Math.round((Math.random() * 50 - 25) / 1) + (Math.random() < 0.5 ? 0 : 90);
    const spinZ = dir * 360 * (2 + Math.floor(Math.random() * 2));
    const spinX = 360 * (Math.random() < 0.5 ? 1 : 0);
    const T = reduced ? 1 : 1900 + Math.random() * 200;
    const t0 = performance.now();
    meta.textContent = "rolling…";

    const tick = (now) => {
      const p = Math.min(1, (now - t0) / T);
      const travel = easeOutQuart(p);
      const x = x0 + (x1 - x0) * travel;
      const h = heightAt(Math.min(FLIGHT, p)) * s;
      const left = 1 - easeOutQuart(Math.min(1, p * 1.02)); // spin still to go
      // a damped rock as it settles, gone by the end
      const settle = p > 0.62 ? (p - 0.62) / 0.38 : 0;
      const rock = settle ? Math.sin(settle * Math.PI * 3) * (1 - settle) * (1 - settle) * 9 * dir : 0;
      const rx = face.up[0] - spinX * left;
      const rz = face.up[1] - spinZ * left + rock;
      const yaw = yaw1 + (yaw0 - yaw1) * left;
      place(x, h, rx, rz, yaw);
      const landed = h < 1.5 && p < FLIGHT + 0.02 && p > 0.05;
      die.style.setProperty("--sq", landed ? 0.95 : 1);
      if (p < 1 && !reduced) { raf = requestAnimationFrame(tick); return; }
      place(x1, 0, face.up[0], face.up[1], yaw1);
      die.style.setProperty("--sq", 1);
      rest = { x: x1, yaw: yaw1, face };
      rolling = false;
      meta.textContent = `rolled a ${face.n} · fact ${i + 1} of ${FACTS.length}`;
      showThought(i);
    };
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  root.querySelector("#rf-roll").addEventListener("click", roll);
  stage.addEventListener("click", roll);
  // a resize moves the bubble with the die
  new ResizeObserver(() => { if (thought.classList.contains("is-on") && last >= 0) showThought(last); }).observe(stage);
}
