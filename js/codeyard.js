// Work → CodeYard: a download that never finishes.
// It crawls like a real .dmg, slows down near the end, and parks at 99% forever.
// Press it to pause, press again to resume.

const TOTAL = 48.2;           // MB
const STUCK = 0.99;

export function initCodeYard() {
  const btn = document.getElementById("cy");
  const fill = document.getElementById("cy-fill");
  const meta = document.getElementById("cy-meta");
  if (!btn) return;
  let p = 0, paused = false, last = performance.now(), stall = 0;

  const fmt = (mb) => (mb < 1 ? `${Math.round(mb * 1024)} KB` : `${mb.toFixed(1)} MB`);
  function paint() {
    fill.style.width = (p * 100).toFixed(2) + "%";
    if (paused) meta.textContent = `paused · ${Math.floor(p * 100)}%`;
    else if (p >= STUCK) meta.textContent = "99% · almost there…";
    else meta.textContent = `${fmt(p * TOTAL)} of ${TOTAL} MB`;
  }

  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused && p < STUCK) {
      // the classic download: fast start, random hiccups, a crawl at the end
      if (stall > 0) stall -= dt;
      else {
        const speed = 0.011 * Math.pow(1 - p, 1.2) + 0.0009;
        p = Math.min(STUCK, p + speed * dt * (0.6 + Math.random() * 0.8));
        if (Math.random() < dt * 0.25) stall = 0.6 + Math.random() * 1.6;
      }
      btn.classList.toggle("is-stuck", p >= STUCK);
    }
    paint();
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  btn.addEventListener("click", () => {
    paused = !paused;
    btn.classList.toggle("is-paused", paused);
    btn.setAttribute("aria-pressed", String(paused));
    btn.setAttribute("aria-label", paused ? "CodeYard download paused. Press to resume." : "CodeYard is downloading. Press to pause.");
    paint();
  });
}
