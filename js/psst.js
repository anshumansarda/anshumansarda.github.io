// ???? → Psst: leave Anshuman an anonymous note.
// Visitors pick any name (or roll one) and write a message. Where it goes is set in
// INBOX below. Until one is wired up, notes play the full send animation but stay in the
// browser (nothing is stored anywhere).

export const INBOX = {
  // "google": a Google Form; responses land in its Google Sheet.
  //   url:    https://docs.google.com/forms/d/e/<FORM_ID>/formResponse
  //   fields: the entry.<number> ids of the "name" and "message" questions
  // "formspree": url = https://formspree.io/f/<id>, fields stay { name: "name", message: "message" }
  type: "none",
  url: "",
  fields: { name: "", message: "" },
};

const ADJ = ["a quiet", "a curious", "an honest", "a sleepy", "a sneaky", "a friendly", "a mysterious", "a caffeinated", "a lost", "a polite"];
const NOUN = ["pineapple", "penguin", "recruiter", "raccoon", "stranger", "DJ", "intern", "ghost", "pigeon", "fan"];
const MAX = 500;
const COOLDOWN = 6_000;   // just enough to stop accidental double-sends
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const alias = () => `${pick(ADJ)} ${pick(NOUN)}`;

async function deliver(name, message) {
  if (INBOX.type === "google") {
    const body = new FormData();
    body.append(INBOX.fields.name, name);
    body.append(INBOX.fields.message, message);
    // Google Forms doesn't send CORS headers; the post still lands, we just can't read the reply
    await fetch(INBOX.url, { method: "POST", mode: "no-cors", body });
    return;
  }
  if (INBOX.type === "formspree") {
    const r = await fetch(INBOX.url, {
      method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ [INBOX.fields.name || "name"]: name, [INBOX.fields.message || "message"]: message }),
    });
    if (!r.ok) throw new Error("send failed");
    return;
  }
  // no inbox wired up yet: nothing leaves the browser
}

export function initPsst() {
  const root = document.getElementById("psst");
  if (!root) return;
  let serial = String((+localStorage.getItem("psst-no") || 127) + 1).padStart(6, "0");
  const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
  root.innerHTML = `
    <form class="ps-card ps-cheque" id="ps-form" novalidate>
      <div class="ps-head">
        <span class="ps-logo" aria-hidden="true"><b>P</b></span>
        <div class="ps-brand"><b class="ps-title">Psst.</b><span class="ps-tag">Say anything. I won't know it's you.</span></div>
      </div>
      <label class="ps-msg">
        <span class="ps-k">Dear Anshuman,</span>
        <textarea id="ps-text" maxlength="${MAX}" rows="4" placeholder="a question, a hello, a song rec, a hot take…" aria-label="Your message"></textarea>
        <span class="ps-count mono" id="ps-count">0 / ${MAX}</span>
      </label>
      <div class="ps-row ps-sign">
        <span class="ps-k">Yours,</span>
        <input id="ps-name" maxlength="40" autocomplete="off" aria-label="Your name, or any name" />
        <button type="button" class="ps-roll mono" id="ps-roll" title="Sign as someone else" aria-label="Roll a random name">↻</button>
      </div>
      <input class="ps-hp" id="ps-hp" name="ps_website_url" type="text" tabindex="-1" autocomplete="new-password" data-lpignore="true" data-1p-ignore aria-hidden="true" />
      <div class="ps-foot">
        <span class="ps-note mono" id="ps-note">no names · no emails · no tracking</span>
        <button class="ps-send" id="ps-send" type="submit">Send</button>
      </div>
      <div class="ps-ship" aria-hidden="true">
        <div class="ps-mail">
          <span class="ps-env-back"></span>
          <div class="ps-letter"><b class="ps-l-to">Dear Anshuman,</b><p class="ps-l-body"></p><em class="ps-l-from"></em></div>
          <span class="ps-env-front"><i class="ps-env-addr mono">A. Sarda<br/>the ???? folder</i></span>
          <span class="ps-env-flap"></span>
          <span class="ps-seal"><b>P</b></span>
          <span class="ps-postmark mono">PSST &amp; CO.<br/>${today}</span>
        </div>
        <span class="ps-trail"><i></i><i></i><i></i><i></i><i></i></span>
        <p class="ps-status mono"></p>
      </div>
      <div class="ps-done" aria-live="polite">
        <span class="ps-k">Receipt</span>
        <b>Dispatched.</b>
        <span class="ps-receipt mono">No. <em id="ps-rno">${serial}</em> · <em id="ps-time"></em></span>
        <span>Thank you, <em id="ps-who"></em>. It's on its way to me.</span>
        <button type="button" class="ps-again mono" id="ps-again">write another</button>
      </div>
    </form>`;

  const form = root.querySelector("#ps-form");
  const name = root.querySelector("#ps-name");
  const text = root.querySelector("#ps-text");
  const count = root.querySelector("#ps-count");
  const note = root.querySelector("#ps-note");
  const send = root.querySelector("#ps-send");
  name.value = alias();
  root.querySelector("#ps-roll").addEventListener("click", () => { name.value = alias(); name.focus(); });
  text.addEventListener("input", () => {
    count.textContent = `${text.value.length} / ${MAX}`;
    count.classList.toggle("is-near", text.value.length > MAX * 0.9);
  });
  root.querySelector("#ps-again").addEventListener("click", () => {
    serial = String(+serial + 1).padStart(6, "0");
    root.querySelector("#ps-rno").textContent = serial;
    form.classList.remove("is-sent"); text.value = ""; count.textContent = `0 / ${MAX}`; text.focus(); });

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
  const status = root.querySelector(".ps-status");
  async function ship(who, msg) {
    root.querySelector(".ps-l-body").textContent = msg.length > 140 ? msg.slice(0, 140) + "…" : msg;
    root.querySelector(".ps-l-from").textContent = "Yours, " + who;
    const steps = [
      ["is-s1", "folding in thirds", 800],
      ["is-s2", "into the envelope", 700],
      ["is-s3", "sealed", 700],
      ["is-s4", "franked", 650],
      ["is-s5", "dispatched", 1100],
    ];
    form.classList.add("is-shipping");
    for (const [cls, txt, ms] of steps) { form.classList.add(cls); status.textContent = txt + "…"; await wait(ms); }
  }
  function resetShip() { form.classList.remove("is-shipping", "is-s1", "is-s2", "is-s3", "is-s4", "is-s5"); }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    const msg = text.value.trim(), who = name.value.trim() || alias();
    // a bot filled the hidden field: play along, but don't deliver anything
    const isBot = root.querySelector("#ps-hp").value.length > 0;
    if (msg.length < 2) { nudge("write a little something first"); text.focus(); return; }
    const left = COOLDOWN - (Date.now() - (+localStorage.getItem("psst-last") || 0));
    if (left > 0) { countdown(left); return; }
    busy = true;
    send.disabled = true;
    try {
      await Promise.all([isBot ? null : deliver(who, msg), ship(who, msg)]);
      localStorage.setItem("psst-last", String(Date.now()));
      localStorage.setItem("psst-no", String(+serial));
      root.querySelector("#ps-time").textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      root.querySelector("#ps-who").textContent = who;
      form.classList.add("is-sent");
      note.textContent = "no names, no emails, no tracking";
    } catch {
      note.textContent = "couldn't send that. try again in a bit?";
    } finally {
      busy = false;
      send.disabled = false;
      setTimeout(resetShip, 400);
    }
  });

  // feedback that can't be missed: the card shakes and the message shows in red
  let busy = false, tick = 0;
  form.addEventListener("animationend", (e) => { if (e.animationName === "ps-shake") form.classList.remove("is-shake"); });
  function nudge(msg) {
    note.textContent = msg;
    note.classList.add("is-warn");
    form.classList.remove("is-shake"); void form.offsetWidth; form.classList.add("is-shake");
    clearTimeout(nudge.s); nudge.s = setTimeout(() => form.classList.remove("is-shake"), 450);
    clearTimeout(nudge.t);
    nudge.t = setTimeout(() => { note.classList.remove("is-warn"); note.textContent = "no names · no emails · no tracking"; }, 2600);
  }
  // too soon after the last note: the button counts down, then sends itself
  function countdown(ms) {
    clearInterval(tick);
    send.disabled = true;
    const label = send.textContent;
    const step = () => {
      const s = Math.ceil((COOLDOWN - (Date.now() - (+localStorage.getItem("psst-last") || 0))) / 1000);
      if (s <= 0) { clearInterval(tick); send.textContent = label; send.disabled = false; form.requestSubmit(); return; }
      send.textContent = `Sending in ${s}…`;
    };
    step(); tick = setInterval(step, 250);
  }
}
