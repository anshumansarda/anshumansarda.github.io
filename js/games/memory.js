// Memory — flip two, find the pairs. Fewest moves wins.
import { store } from "./store.js";
import { paintGlyphs } from "../pixel.js";

const ICONS = ["vinyl", "globe", "music", "moon", "bolt", "drop"];
const COLORS = { vinyl: "#2a2926", globe: "#5c80bd", music: "#c25e50", moon: "#963d97", bolt: "#d5a64a", drop: "#009ddc" };

export function mount(root) {
  root.innerHTML = `
    <div class="g-hud">
      <div class="g-stat"><b data-k="moves">0</b><span>moves</span></div>
      <div class="g-stat"><b data-k="pairs">0/6</b><span>pairs</span></div>
      <div class="g-stat"><b data-k="best">–</b><span>best</span></div>
    </div>
    <div class="mem-grid" role="grid" aria-label="Memory cards"></div>
    <p class="g-msg" aria-live="polite">Flip two. Find the pairs.</p>
    <div class="g-row"><button class="px-btn" data-new>Shuffle</button></div>`;

  const grid = root.querySelector(".mem-grid");
  const msg = root.querySelector(".g-msg");
  const k = (n) => root.querySelector(`[data-k="${n}"]`);
  let best = store.get("memory-best", null);
  let open = [], moves = 0, pairs = 0, lock = false;
  const timers = [];

  function deal() {
    timers.forEach(clearTimeout);
    open = []; moves = 0; pairs = 0; lock = false;
    k("moves").textContent = 0;
    k("pairs").textContent = "0/6";
    k("best").textContent = best ?? "–";
    msg.textContent = "Flip two. Find the pairs.";
    const deck = [...ICONS, ...ICONS]
      .map((v) => [crypto.getRandomValues(new Uint32Array(1))[0], v])
      .sort((a, b) => a[0] - b[0])
      .map((x) => x[1]);
    grid.innerHTML = deck.map((g, i) => `
      <button class="mem-card" data-i="${i}" data-g="${g}" aria-label="Hidden card">
        <span class="mem-in">
          <span class="mem-back"></span>
          <span class="mem-face" style="color:${COLORS[g]}"><span data-glyph="${g}"></span></span>
        </span>
      </button>`).join("");
    paintGlyphs(grid);
  }

  grid.addEventListener("click", (e) => {
    const card = e.target.closest(".mem-card");
    if (!card || lock || card.classList.contains("is-up")) return;
    card.classList.add("is-up");
    card.setAttribute("aria-label", card.dataset.g);
    open.push(card);
    if (open.length < 2) return;
    moves++;
    k("moves").textContent = moves;
    const [a, b] = open;
    open = [];
    if (a.dataset.g === b.dataset.g) {
      a.classList.add("is-done"); b.classList.add("is-done");
      pairs++;
      k("pairs").textContent = `${pairs}/6`;
      msg.textContent = pairs === 6 ? "All found." : "Pair.";
      if (pairs === 6) {
        if (best === null || moves < best) {
          best = moves; store.set("memory-best", best);
          k("best").textContent = best;
          msg.textContent = `All found in ${moves}. New best.`;
        } else msg.textContent = `All found in ${moves}.`;
      }
    } else {
      lock = true;
      msg.textContent = "Nope.";
      timers.push(setTimeout(() => {
        [a, b].forEach((c) => { c.classList.remove("is-up"); c.setAttribute("aria-label", "Hidden card"); });
        lock = false;
      }, 750));
    }
  });
  root.querySelector("[data-new]").addEventListener("click", deal);
  deal();
  return () => timers.forEach(clearTimeout);
}
