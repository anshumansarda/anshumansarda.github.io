// ???? → Psst: leave Anshuman an anonymous note.
// Visitors pick any name (or roll one) and write a message. Where it goes is set in
// INBOX below; until that's filled in, the form says it isn't connected yet instead of
// pretending to send.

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
const COOLDOWN = 30_000;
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
  throw new Error("not connected");
}

export function initPsst() {
  const root = document.getElementById("psst");
  if (!root) return;
  const live = INBOX.type !== "none" && INBOX.url;
  root.innerHTML = `
    <form class="ps-card" id="ps-form" novalidate>
      <div class="ps-head">
        <span class="ps-logo" aria-hidden="true"><i></i><i></i><i></i></span>
        <div><b class="ps-title">Psst.</b><span class="ps-tag">Say anything. I won't know it's you.</span></div>
      </div>
      <label class="ps-row"><span class="mono">to</span><span class="ps-to">Anshuman</span></label>
      <label class="ps-row"><span class="mono">from</span>
        <input id="ps-name" maxlength="40" autocomplete="off" aria-label="Your name, or any name" />
        <button type="button" class="ps-roll mono" id="ps-roll" title="Roll a new name" aria-label="Roll a random name">⚄</button>
      </label>
      <label class="ps-msg">
        <textarea id="ps-text" maxlength="${MAX}" rows="5" placeholder="A question, a hello, a song rec, a hot take…" aria-label="Your message"></textarea>
        <span class="ps-count mono" id="ps-count">0 / ${MAX}</span>
      </label>
      <input class="ps-hp" id="ps-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
      <div class="ps-foot">
        <span class="ps-note mono" id="ps-note">${live ? "no names, no emails, no tracking" : "inbox not connected yet"}</span>
        <button class="px-btn ps-send" id="ps-send" type="submit" ${live ? "" : "disabled"}><span class="ps-plane">➤</span>Send</button>
      </div>
      <div class="ps-done" aria-live="polite">
        <span class="ps-env" aria-hidden="true"><i></i></span>
        <b>Delivered.</b>
        <span>Thanks, <em id="ps-who"></em>. It's in my inbox.</span>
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
  root.querySelector("#ps-again").addEventListener("click", () => { form.classList.remove("is-sent"); text.value = ""; count.textContent = `0 / ${MAX}`; text.focus(); });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!live) return;
    const msg = text.value.trim(), who = name.value.trim() || alias();
    if (root.querySelector("#ps-hp").value) return;           // bots fill hidden fields
    if (msg.length < 2) { note.textContent = "write a little something first"; text.focus(); return; }
    const lastAt = +localStorage.getItem("psst-last") || 0;
    if (Date.now() - lastAt < COOLDOWN) { note.textContent = "one sec, give it a moment between notes"; return; }
    send.disabled = true; form.classList.add("is-sending"); note.textContent = "sending…";
    try {
      await deliver(who, msg);
      localStorage.setItem("psst-last", String(Date.now()));
      root.querySelector("#ps-who").textContent = who;
      form.classList.add("is-sent");
      note.textContent = "no names, no emails, no tracking";
    } catch {
      note.textContent = "couldn't send that. try again in a bit?";
    } finally {
      send.disabled = false; form.classList.remove("is-sending");
    }
  });
}
