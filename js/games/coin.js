// Heads or Tails, with a little maths: flip 1–4 coins, pick the sequence you're after,
// and watch the odds (and your actual hit rate) update live.
import { store } from "./store.js";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
const fmtOdds = (x) => (x >= 10 || Number.isInteger(x) ? String(Math.round(x)) : x.toFixed(1));
const pct = (p) => (p * 100 >= 10 ? (p * 100).toFixed(0) : (p * 100).toFixed(1).replace(/\.0$/, "")) + "%";

export function mount(root) {
  let n = store.get("coin-n", 1);
  let seq = store.get("coin-seq", "HHHH").slice(0, 4);
  let order = store.get("coin-order", "exact"); // exact | any
  let tries = 0, hits = 0, streak = 0, busy = false;
  let best = store.get("coin-best", 0);
  const angles = [0, 0, 0, 0];

  root.innerHTML = `
    <div class="cn">
      <div class="cn-top">
        <div class="cn-seg" role="group" aria-label="Number of coins">
          ${[1, 2, 3, 4].map((i) => `<button data-n="${i}">${i} coin${i > 1 ? "s" : ""}</button>`).join("")}
        </div>
      </div>

      <div class="cn-coins" aria-hidden="true">
        ${[0, 1, 2, 3].map((i) => `
          <div class="cn-slot" data-i="${i}">
            <div class="cn-coin"><div class="cn-face h">H</div><div class="cn-face t">T</div></div>
            <div class="cn-shadow"></div>
          </div>`).join("")}
      </div>

      <div class="cn-pick">
        <span class="cn-lbl mono">your call</span>
        <div class="cn-seq" role="group" aria-label="Sequence to hit">
          ${[0, 1, 2, 3].map((i) => `<button class="cn-chip" data-i="${i}" aria-label="Coin ${i + 1}"></button>`).join("")}
        </div>
        <div class="cn-order mono" role="group" aria-label="Order">
          <button data-o="exact">in order</button><button data-o="any">any order</button>
        </div>
      </div>

      <button class="px-btn primary cn-flip" data-flip>Flip</button>
      <p class="g-msg cn-msg" aria-live="polite">Pick your call, then flip.</p>
      <p class="cn-odds mono" aria-live="polite">odds <b>1 in <span data-k="odds">2</span></b> · <span data-k="p">50%</span> per flip · <span data-k="p10">99.9%</span> within 10</p>
      <div class="cn-stats mono">
        <span>hits <b data-k="hits">0</b>/<b data-k="tries">0</b></span>
        <span>observed <b data-k="obs">–</b></span>
        <span>streak <b data-k="streak">0</b> · best <b data-k="best">${best}</b></span>
      </div>
    </div>`;

  const $ = (s) => root.querySelector(s);
  const k = (name) => root.querySelector(`[data-k="${name}"]`);
  const slots = [...root.querySelectorAll(".cn-slot")];
  const chips = [...root.querySelectorAll(".cn-chip")];
  const flipBtn = $("[data-flip]");
  const msg = $(".cn-msg");

  function odds() {
    const s = seq.slice(0, n);
    const heads = [...s].filter((c) => c === "H").length;
    const ways = order === "exact" ? 1 : choose(n, heads);
    return ways / 2 ** n;
  }

  function render() {
    root.querySelectorAll("[data-n]").forEach((b) => b.classList.toggle("is-on", +b.dataset.n === n));
    root.querySelectorAll("[data-o]").forEach((b) => b.classList.toggle("is-on", b.dataset.o === order));
    $(".cn-order").classList.toggle("is-off", n === 1);
    slots.forEach((s, i) => s.hidden = i >= n);
    chips.forEach((c, i) => {
      c.hidden = i >= n;
      c.textContent = seq[i];
      c.classList.toggle("is-t", seq[i] === "T");
    });
    $(".cn-coins").dataset.n = n;
    const p = odds();
    k("odds").textContent = fmtOdds(1 / p);
    k("p").textContent = pct(p);
    k("p10").textContent = pct(1 - (1 - p) ** 10);
    k("hits").textContent = hits; k("tries").textContent = tries;
    k("obs").textContent = tries ? pct(hits / tries) : "–";
    k("streak").textContent = streak; k("best").textContent = best;
  }
  function changed() {
    tries = hits = streak = 0; // new question, fresh tally
    store.set("coin-n", n); store.set("coin-seq", seq); store.set("coin-order", order);
    msg.textContent = n === 1 ? "Call it, then flip." : `Looking for ${seq.slice(0, n).split("").join(" ")}${order === "any" ? " in any order" : ""}.`;
    render();
  }

  root.querySelectorAll("[data-n]").forEach((b) => b.addEventListener("click", () => { if (busy) return; n = +b.dataset.n; changed(); }));
  root.querySelectorAll("[data-o]").forEach((b) => b.addEventListener("click", () => { if (busy || n === 1) return; order = b.dataset.o; changed(); }));
  chips.forEach((c, i) => c.addEventListener("click", () => {
    if (busy) return;
    seq = seq.slice(0, i) + (seq[i] === "H" ? "T" : "H") + seq.slice(i + 1);
    c.animate([{ transform: "rotateY(90deg)" }, { transform: "none" }], { duration: 180, easing: "ease-out" });
    changed();
  }));

  function flip() {
    if (busy) return;
    busy = true; flipBtn.disabled = true;
    slots.forEach((s) => s.classList.remove("is-hit", "is-miss"));
    msg.textContent = n === 1 ? "Up it goes…" : "Up they go…";
    const results = Array.from({ length: n }, () => (crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? "H" : "T"));
    const dur = reduced() ? 1 : 1700;
    const anims = results.map((r, i) => {
      const coin = slots[i].querySelector(".cn-coin");
      const spins = 7 + Math.floor(Math.random() * 3) + i;
      const cur = ((angles[i] % 360) + 360) % 360;
      angles[i] += spins * 360 + (((r === "H" ? 0 : 180) - cur + 360) % 360);
      const a = angles[i];
      return coin.animate([
        { transform: coin.style.transform || "rotateY(0deg)" },
        { transform: `translateY(-70px) rotateY(${a - spins * 180}deg) scale(1.06)`, offset: 0.45 },
        { transform: `translateY(-14px) rotateY(${a - 120}deg)`, offset: 0.85 },
        { transform: `translateY(0) rotateY(${a}deg)` },
      ], { duration: dur + i * 140, easing: "cubic-bezier(.25,.6,.35,1)" }).finished.then(() => { coin.style.transform = `rotateY(${a}deg)`; });
    });
    Promise.all(anims).then(() => {
      const want = seq.slice(0, n);
      const got = results.join("");
      const hit = order === "exact" ? got === want : [...got].filter((c) => c === "H").length === [...want].filter((c) => c === "H").length;
      tries++;
      if (hit) { hits++; streak++; if (streak > best) { best = streak; store.set("coin-best", best); } } else streak = 0;
      results.forEach((r, i) => slots[i].classList.add(order === "exact" ? (r === want[i] ? "is-hit" : "is-miss") : hit ? "is-hit" : "is-miss"));
      msg.textContent = `${got.split("").join(" ")}. ${hit ? (n > 2 ? "Against the odds." : "Called it.") : "Not this time."}`;
      render();
      busy = false; flipBtn.disabled = false;
    });
  }
  flipBtn.addEventListener("click", flip);
  const onKey = (e) => {
    if (e.key === " " || e.key === "Enter" || e.key === "f" || e.key === "F") { if (e.target.closest && e.target.closest("button") && e.key !== "f" && e.key !== "F") return; e.preventDefault(); flip(); }
    if (n === 1 && (e.key === "h" || e.key === "H" || e.key === "t" || e.key === "T")) { seq = e.key.toUpperCase() + seq.slice(1); changed(); flip(); }
  };
  addEventListener("keydown", onKey);
  changed();
  return () => removeEventListener("keydown", onKey);
}
