// Puzzle — the classic sliding tiles. Put 1–15 back in order.
import { store } from "./store.js";

const N = 4;

export function mount(root) {
  root.innerHTML = `
    <div class="g-hud">
      <div class="g-stat"><b data-k="moves">0</b><span>moves</span></div>
      <div class="g-stat"><b data-k="best">–</b><span>best</span></div>
    </div>
    <div class="pz-board" aria-label="Sliding puzzle"></div>
    <p class="g-msg" aria-live="polite">Slide the tiles back into order.</p>
    <div class="g-row"><button class="px-btn" data-new>Shuffle</button></div>`;

  const board = root.querySelector(".pz-board");
  const msg = root.querySelector(".g-msg");
  const k = (n) => root.querySelector(`[data-k="${n}"]`);
  let best = store.get("puzzle-best", null);
  let tiles = [], moves = 0, solved = false;

  const solvedState = () => tiles.every((v, i) => v === (i + 1) % (N * N));

  function neighbours(i) {
    const r = Math.floor(i / N), c = i % N, out = [];
    if (r > 0) out.push(i - N);
    if (r < N - 1) out.push(i + N);
    if (c > 0) out.push(i - 1);
    if (c < N - 1) out.push(i + 1);
    return out;
  }

  function shuffle() {
    tiles = [...Array(N * N - 1)].map((_, i) => i + 1).concat(0);
    // random walk of legal moves, so it is always solvable
    let blank = N * N - 1, prev = -1;
    for (let s = 0; s < 160; s++) {
      const opts = neighbours(blank).filter((x) => x !== prev);
      const pick = opts[Math.floor(Math.random() * opts.length)];
      [tiles[blank], tiles[pick]] = [tiles[pick], tiles[blank]];
      prev = blank; blank = pick;
    }
    if (solvedState()) return shuffle();
    moves = 0; solved = false;
    k("moves").textContent = 0;
    k("best").textContent = best ?? "–";
    msg.textContent = "Slide the tiles back into order.";
    draw();
  }

  function draw() {
    board.innerHTML = tiles.map((v, i) =>
      v ? `<button class="pz-tile${v === i + 1 ? " is-home" : ""}" data-i="${i}">${v}</button>` : `<span class="pz-hole"></span>`
    ).join("");
  }

  board.addEventListener("click", (e) => {
    const t = e.target.closest(".pz-tile");
    if (!t || solved) return;
    const i = +t.dataset.i;
    const blank = tiles.indexOf(0);
    if (!neighbours(i).includes(blank)) return;
    [tiles[blank], tiles[i]] = [tiles[i], tiles[blank]];
    moves++;
    k("moves").textContent = moves;
    draw();
    if (solvedState()) {
      solved = true;
      if (best === null || moves < best) {
        best = moves; store.set("puzzle-best", best);
        k("best").textContent = best;
        msg.textContent = `Solved in ${moves}. New best.`;
      } else msg.textContent = `Solved in ${moves}.`;
    }
  });
  root.querySelector("[data-new]").addEventListener("click", shuffle);
  shuffle();
  return () => {};
}
