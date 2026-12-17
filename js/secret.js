// ???? → secret.env: a statement, and a hint kept behind a (very silly) lock.
// The whole file is locked; prove you're human by setting a little clock to 10:10.
import { openMovement } from "./movement.js";

const KEY = "as:hintUnlocked";

export function initSecret() {
  const root = document.getElementById("secret");
  if (!root) return;
  let unlocked = false;
  try { unlocked = localStorage.getItem(KEY) === "1"; } catch (e) {}

  root.innerHTML = `
    <div class="sx-content" aria-hidden="true">
      <p class="sx-key mono"><span>SECRET</span>=<s>"&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"</s></p>
      <h2 class="sx-lead">There's no <em>secret.</em></h2>
      <p class="sx-sub">But the clock in the top right does more than tell the time.</p>
      <section class="sx-vault">
        <header class="sx-vhead">
          <span class="sx-lock is-open" aria-hidden="true"><i></i></span>
          <div><b class="pixel">HINT</b><span class="mono">decrypted · you're in</span></div>
        </header>
        <ol class="sx-steps">
          <li>
            <div class="sx-shot sx-shot1" aria-hidden="true">
              <span class="sx-pill"><i></i>19:00 local<b></b></span>
              <span class="sx-cur"></span>
            </div>
            <p><span class="mono">01</span> Open the clock</p>
          </li>
          <li>
            <div class="sx-shot sx-shot2" aria-hidden="true">
              <svg viewBox="0 0 80 80"><circle cx="42" cy="42" r="30" fill="#161614"/><circle cx="40" cy="40" r="30" fill="#fffdf7" stroke="#161614" stroke-width="3"/><rect x="38" y="22" width="4" height="19" fill="#161614"/><rect x="39" y="16" width="2.5" height="25" fill="#ea4a3b" transform="rotate(118 40 40)"/><circle cx="40" cy="40" r="4" fill="#161614"/><circle cx="40" cy="40" r="2" fill="#f3b52e"/></svg>
              <span class="sx-tap"></span>
            </div>
            <p><span class="mono">02</span> Press on its face</p>
          </li>
          <li>
            <div class="sx-shot sx-shot3" aria-hidden="true">
              <svg viewBox="0 0 80 80">
                <g class="sx-g1"><circle cx="30" cy="42" r="17" fill="#f3b52e" stroke="#161614" stroke-width="2.5" stroke-dasharray="4 2.2"/><circle cx="30" cy="42" r="5" fill="#161614"/></g>
                <g class="sx-g2"><circle cx="55" cy="30" r="11" fill="#3e7bf0" stroke="#161614" stroke-width="2.5" stroke-dasharray="3.5 2"/><circle cx="55" cy="30" r="3.5" fill="#161614"/></g>
                <g class="sx-g3"><circle cx="56" cy="57" r="9" fill="#ea4a3b" stroke="#161614" stroke-width="2.5" stroke-dasharray="3 2"/><circle cx="56" cy="57" r="3" fill="#161614"/></g>
              </svg>
            </div>
            <p><span class="mono">03</span> Look inside</p>
          </li>
        </ol>
        <p class="sx-line">It shows <em>more than just the time</em>: every gear that keeps it.</p>
        <div class="sx-actions">
          <button class="sx-go mono sx-try" type="button" tabindex="-1">take me there</button>
          <button class="sx-relock mono" type="button" tabindex="-1">lock it again</button>
        </div>
      </section>
    </div>

    <div class="sx-gate" aria-live="polite">
      <div class="sx-card">
        <span class="sx-biglock" aria-hidden="true"><i></i></span>
        <p class="sx-glabel mono">secret.env is locked</p>
        <button class="sx-verify" type="button"><span class="sx-box" aria-hidden="true"></span>Verify you're <em>human</em></button>
        <div class="sx-human" hidden>
          <p class="sx-hq">Set the clock to <em>10:10</em>, the way every watch ad does.</p>
          <div class="sx-dial-wrap">
            <svg class="sx-dial" viewBox="0 0 120 120" role="slider" aria-label="Minute hand" tabindex="0" aria-valuemin="0" aria-valuemax="59" aria-valuenow="40">
              <circle cx="62" cy="62" r="50" fill="#161614"/>
              <circle cx="60" cy="60" r="50" fill="#fffdf7" stroke="#161614" stroke-width="3.5"/>
              ${Array.from({ length: 12 }, (_, i) => `<rect x="${i % 3 ? 58.5 : 57.5}" y="15" width="${i % 3 ? 3 : 5}" height="${i % 3 ? 5 : 8}" fill="${i % 3 ? "#9a978f" : "#161614"}" transform="rotate(${i * 30} 60 60)"/>`).join("")}
              <g class="sx-h"><rect x="56.5" y="34" width="7" height="29" fill="#161614"/></g>
              <g class="sx-m"><rect x="57.5" y="20" width="5" height="43" fill="#2b2b27"/><rect x="50" y="10" width="20" height="20" fill="transparent"/></g>
              <circle cx="60" cy="60" r="6" fill="#161614"/><circle cx="60" cy="60" r="3" fill="#f3b52e"/>
            </svg>
            <span class="sx-read pixel">10:40</span>
          </div>
          <p class="sx-hnote mono">drag the long hand · or use the arrow keys</p>
        </div>
        <p class="sx-msg mono"></p>
      </div>
    </div>`;

  const content = root.querySelector(".sx-content"), gate = root.querySelector(".sx-gate");
  const verify = root.querySelector(".sx-verify");
  const msg = root.querySelector(".sx-msg");
  const human = root.querySelector(".sx-human");
  const say = (t, bad) => { msg.textContent = t; msg.classList.toggle("is-bad", !!bad); };
  const focusables = () => content.querySelectorAll("button");

  function show(isOpen, animate) {
    root.classList.toggle("is-locked", !isOpen);
    content.setAttribute("aria-hidden", String(!isOpen));
    focusables().forEach((b) => (b.tabIndex = isOpen ? 0 : -1));
    gate.hidden = isOpen;
    if (animate && isOpen) { root.classList.remove("is-reveal"); void root.offsetWidth; root.classList.add("is-reveal"); }
  }
  function unlock() {
    try { localStorage.setItem(KEY, "1"); } catch (e) {}
    gate.classList.add("is-leaving");
    setTimeout(() => { gate.classList.remove("is-leaving"); show(true, true); }, 700);
  }

  verify.addEventListener("click", () => {
    verify.classList.add("is-pressed");
    human.hidden = false;
    say("");
    setTimeout(() => root.querySelector(".sx-dial").focus({ preventScroll: true }), 50);
  });

  // human check: drag the minute hand to 10 past
  const dial = root.querySelector(".sx-dial"), mH = dial.querySelector(".sx-m"), hH = dial.querySelector(".sx-h"), read = root.querySelector(".sx-read");
  let minute = 40, done = false, dragging = false;
  function paint() {
    const m = Math.round(minute) % 60;
    mH.setAttribute("transform", `rotate(${minute * 6} 60 60)`);
    hH.setAttribute("transform", `rotate(${(10 + minute / 60) * 30 - (minute >= 30 ? 30 : 0) * 0} 60 60)`);
    read.textContent = `10:${String(m).padStart(2, "0")}`;
    dial.setAttribute("aria-valuenow", String(m));
    read.classList.toggle("is-good", m === 10);
  }
  function check() {
    if (done) return;
    if (Math.round(minute) % 60 === 10) {
      done = true;
      dial.classList.add("is-done");
      say("human detected. welcome in.");
      setTimeout(unlock, 500);
    }
  }
  const fromEvent = (e) => {
    const r = dial.getBoundingClientRect();
    const a = Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2)));
    minute = ((a / (Math.PI * 2)) * 60 + 60) % 60;
    paint();
  };
  dial.addEventListener("pointerdown", (e) => { dragging = true; try { dial.setPointerCapture(e.pointerId); } catch (err) {} fromEvent(e); });
  dial.addEventListener("pointermove", (e) => { if (dragging) fromEvent(e); });
  const end = () => { if (!dragging) return; dragging = false; minute = Math.round(minute) % 60; paint(); check(); };
  dial.addEventListener("pointerup", end); dial.addEventListener("pointercancel", end);
  dial.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") minute = (Math.round(minute) + 1) % 60;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") minute = (Math.round(minute) + 59) % 60;
    else return;
    e.preventDefault(); paint(); check();
  });
  paint();

  root.querySelector(".sx-try").addEventListener("click", () => {
    openMovement(document.getElementById("clock-btn"));
  });
  root.querySelector(".sx-relock").addEventListener("click", () => {
    try { localStorage.removeItem(KEY); } catch (e) {}
    say(""); done = false; minute = 40; paint(); dial.classList.remove("is-done"); human.hidden = true; verify.classList.remove("is-pressed");
    show(false);
  });

  show(unlocked, false);
}
