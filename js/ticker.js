// ???? → Ticker: the Anshuman Stock Exchange. Six habits, priced live.
// Each one is a biased random walk; tap a row to chart it. Headlines move prices.

const STOCKS = [
  { sym: "CHAI", name: "Cups of chai", px: 4.2, drift: 0, vol: 0.02, lo: 3, hi: 5 },
  { sym: "SHIP", name: "Things shipped", px: 118.6, drift: 0.0009, vol: 0.008 },
  { sym: "SLEEP", name: "Hours of sleep", px: 6.4, drift: -0.0007, vol: 0.01 },
  { sym: "TABS", name: "Open browser tabs", px: 87.0, drift: 0.0012, vol: 0.015 },
  { sym: "BPM", name: "Tempo of the day", px: 124.0, drift: 0.0, vol: 0.006 },
  { sym: "MEET", name: "Meetings attended", px: 23.5, drift: -0.0002, vol: 0.02 },
];
// keep banded stocks (chai) inside a believable range, drifting back toward the middle
const band = (s, v) => {
  if (s.lo == null) return v;
  const mid = (s.lo + s.hi) / 2;
  v += (mid - v) * 0.04;
  return Math.min(s.hi, Math.max(s.lo, v));
};
const NEWS = [
  ["SLEEP", -0.08, "$SLEEP hits a new low after a late DJ set"],
  ["SHIP", 0.06, "$SHIP rallies as another agent goes to production"],
  ["CHAI", 0.05, "$CHAI up on a cold Kolkata morning"],
  ["TABS", 0.09, "$TABS surges: 'I'll read them later', says founder"],
  ["MEET", -0.07, "$MEET slides as a 9am invite is declined"],
  ["BPM", 0.04, "$BPM climbs into techno territory"],
  ["SHIP", -0.04, "$SHIP dips on a Friday deploy freeze"],
  ["CHAI", -0.03, "$CHAI cools after switching to coffee for one (1) day"],
];
const N = 90; // points kept per stock

export function initTicker() {
  const root = document.getElementById("ticker");
  if (!root) return;
  // seed each chart with a believable random walk that ends at today's price
  STOCKS.forEach((s) => {
    const h = [s.px];
    for (let i = 1; i < N; i++) h.unshift(band(s, h[0] / (1 + s.drift + (Math.random() - 0.5) * 2 * s.vol)));
    s.hist = h; s.open = h[0];
  });
  let sel = 0, timer = 0, newsI = 0;

  root.innerHTML = `
    <div class="tk-top">
      <div class="tk-main">
        <div class="tk-hd"><b class="tk-sym mono"></b><span class="tk-name"></span><span class="tk-live mono"><i></i>live</span></div>
        <div class="tk-px"><b></b><span class="tk-chg mono"></span></div>
        <canvas class="tk-chart" width="640" height="220"></canvas>
      </div>
      <ol class="tk-list">${STOCKS.map((s, i) => `
        <li><button class="tk-row" data-i="${i}">
          <b class="mono">$${s.sym}</b><canvas width="90" height="28"></canvas><span class="tk-rp mono"></span><span class="tk-rc mono"></span>
        </button></li>`).join("")}</ol>
    </div>
    <div class="tk-news" aria-live="polite"><span class="tk-flag mono">breaking</span><span class="tk-head"></span></div>
    <p class="tk-foot mono">not financial advice · prices are made up · the trend in $SLEEP is not</p>`;

  const chart = root.querySelector(".tk-chart"), cx = chart.getContext("2d");
  const rows = [...root.querySelectorAll(".tk-row")];
  const headEl = root.querySelector(".tk-head");
  const css = (v) => getComputedStyle(root).getPropertyValue(v).trim();

  function spark(c, h, up) {
    const g = c.getContext("2d"), w = c.width, ht = c.height;
    g.clearRect(0, 0, w, ht);
    const mn = Math.min(...h), mx = Math.max(...h), k = (ht - 4) / (mx - mn || 1);
    g.beginPath();
    h.forEach((v, i) => { const x = (i / (h.length - 1)) * w, y = ht - 2 - (v - mn) * k; i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.strokeStyle = up ? css("--up") : css("--down"); g.lineWidth = 1.5; g.stroke();
  }
  function big() {
    const s = STOCKS[sel], h = s.hist, w = chart.width, ht = chart.height;
    const up = h[h.length - 1] >= s.open;
    cx.clearRect(0, 0, w, ht);
    const mn = Math.min(...h) * 0.995, mx = Math.max(...h) * 1.005, k = (ht - 16) / (mx - mn);
    // grid
    cx.strokeStyle = css("--grid"); cx.lineWidth = 1;
    for (let i = 1; i < 4; i++) { const y = Math.round((ht / 4) * i) + 0.5; cx.beginPath(); cx.moveTo(0, y); cx.lineTo(w, y); cx.stroke(); }
    // open line
    const oy = ht - 8 - (s.open - mn) * k;
    cx.setLineDash([4, 4]); cx.strokeStyle = css("--muted-c"); cx.beginPath(); cx.moveTo(0, oy); cx.lineTo(w, oy); cx.stroke(); cx.setLineDash([]);
    // area + line
    const col = up ? css("--up") : css("--down");
    cx.beginPath();
    h.forEach((v, i) => { const x = (i / (N - 1)) * w, y = ht - 8 - (v - mn) * k; i ? cx.lineTo(x, y) : cx.moveTo(x, y); });
    cx.lineWidth = 2.2; cx.strokeStyle = col; cx.stroke();
    cx.lineTo(w, ht); cx.lineTo(0, ht); cx.closePath();
    const grad = cx.createLinearGradient(0, 0, 0, ht); grad.addColorStop(0, col + "55"); grad.addColorStop(1, col + "00");
    cx.fillStyle = grad; cx.fill();
    // last point
    const lx = w - 2, ly = ht - 8 - (h[N - 1] - mn) * k;
    cx.beginPath(); cx.arc(lx, ly, 4, 0, 7); cx.fillStyle = col; cx.fill();
    root.querySelector(".tk-sym").textContent = "$" + s.sym;
    root.querySelector(".tk-name").textContent = s.name;
    const last = h[N - 1], chg = (last / s.open - 1) * 100;
    root.querySelector(".tk-px b").textContent = last.toFixed(2);
    const ce = root.querySelector(".tk-chg");
    ce.textContent = `${chg >= 0 ? "▲" : "▼"} ${Math.abs(chg).toFixed(2)}% today`;
    ce.classList.toggle("is-down", chg < 0);
  }
  function paintRows() {
    STOCKS.forEach((s, i) => {
      const r = rows[i], last = s.hist[N - 1], chg = (last / s.open - 1) * 100, up = chg >= 0;
      spark(r.querySelector("canvas"), s.hist, up);
      const prev = parseFloat(r.querySelector(".tk-rp").textContent) || last;
      r.querySelector(".tk-rp").textContent = last.toFixed(2);
      const rc = r.querySelector(".tk-rc");
      rc.textContent = (up ? "+" : "") + chg.toFixed(2) + "%";
      rc.classList.toggle("is-down", !up);
      if (Math.abs(prev - last) > 1e-6) { r.classList.remove("flash-up", "flash-down"); void r.offsetWidth; r.classList.add(last > prev ? "flash-up" : "flash-down"); }
      r.classList.toggle("is-sel", i === sel);
    });
  }
  function step() {
    STOCKS.forEach((s) => {
      const last = s.hist[N - 1];
      const shock = (Math.random() - 0.5) * 2 * s.vol;
      s.hist.push(band(s, Math.max(0.5, last * (1 + s.drift + shock))));
      s.hist.shift();
    });
    paintRows(); big();
  }
  function headline() {
    const [sym, move, text] = NEWS[newsI++ % NEWS.length];
    const s = STOCKS.find((x) => x.sym === sym);
    s.hist[N - 1] = band(s, s.hist[N - 1] * (1 + move));
    headEl.classList.remove("is-in"); void headEl.offsetWidth;
    headEl.textContent = text; headEl.classList.add("is-in");
  }
  rows.forEach((r) => r.addEventListener("click", () => { sel = +r.dataset.i; paintRows(); big(); }));

  function start() { if (timer) return; step(); headline(); timer = setInterval(() => { step(); if (Math.random() < 0.12) headline(); }, 900); }
  function stop() { clearInterval(timer); timer = 0; }
  const doc = root.closest("[data-doc]");
  if (doc) new MutationObserver(() => (doc.hidden ? stop() : start())).observe(doc, { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else if (doc && !doc.hidden) start(); });
  paintRows(); big();
}
