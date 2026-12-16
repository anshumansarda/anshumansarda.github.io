// ???? → Agent.exe: deploy a (very small, very opinionated) agent.
// Pick a task or type one. It plans, "calls tools", and reports back. All canned, all local.

const TASKS = {
  meeting: {
    match: /meet|9 ?am|calendar|schedule|invite/i,
    label: "book a 9am meeting",
    plan: ["read calendar", "check sleep schedule", "evaluate request"],
    tools: [["calendar.lookup", "tomorrow 09:00 · free"], ["sleep.status", "asleep until 10:30"], ["policy.check", "9am meetings: not supported"]],
    out: "Declined politely. Proposed 2pm instead and attached a chai emoji. ☕",
  },
  standup: {
    match: /standup|stand-up|update|status/i,
    label: "write my standup",
    plan: ["scan yesterday's commits", "find blockers", "draft update"],
    tools: [["git.log", "14 commits · 3 say 'fix'"], ["slack.search", "1 blocker: 'waiting on review'"], ["llm.draft", "3 bullets, no fluff"]],
    out: "Yesterday: shipped the agent. Today: ship another agent. Blockers: someone please review my PR.",
  },
  chai: {
    match: /chai|tea|coffee|kolkata/i,
    label: "find the best chai in Kolkata",
    plan: ["search the city", "rank by vibes", "verify with a sip"],
    tools: [["maps.search", "1,204 chai stalls found"], ["vibes.rank", "top pick: the one outside college"], ["sip.verify", "✓ clay cup confirmed"]],
    out: "Best chai: the unnamed stall near the corner. ₹10. Bring change.",
  },
  prod: {
    match: /prod|fix|bug|broke|down|error/i,
    label: "fix prod",
    plan: ["read the logs", "find the culprit", "deploy the fix"],
    tools: [["logs.tail", "TypeError: cannot read 'vibes' of undefined"], ["git.blame", "culprit: me, 2am"], ["deploy.run", "rolled out to 100% · green"]],
    out: "Fixed. Root cause: a Friday deploy. Added a test so future me can't do it again.",
  },
  playlist: {
    match: /music|song|playlist|dj|techno|house/i,
    label: "make a playlist for focus",
    plan: ["check the mood", "pick a tempo", "queue the tracks"],
    tools: [["mood.read", "locked in"], ["tempo.pick", "124 bpm"], ["deck.queue", "2 hours of minimal techno"]],
    out: "Queued. It's also playing on the DJ deck in About, if you want to scratch it.",
  },
  hire: {
    match: /hire|job|recruit|work with|resume|cv/i,
    label: "convince me to hire you",
    plan: ["open Work folder", "summarise", "make the case"],
    tools: [["work.read", "9 roles · 2 countries"], ["agent.build", "forward deployed, ships fast"], ["contact.find", "linkedin.com/in/anshumansarda"]],
    out: "Verdict: strong hire. Next step: message him on LinkedIn. The link is in the profile sheet (top left).",
  },
};
const FALLBACK = {
  plan: ["understand the request", "consult the docs", "try my best"],
  tools: [["intent.parse", "ambitious"], ["docs.search", "0 results for that exact thing"], ["creativity.boost", "enabled"]],
  out: "I'm a very small agent. That one's above my pay grade, but the real Anshuman builds agents that can. Psst in this folder reaches him.",
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function initAgent() {
  const root = document.getElementById("agent");
  if (!root) return;
  root.innerHTML = `
    <div class="ag-win">
      <div class="ag-bar mono"><span class="ag-dots"><i></i><i></i><i></i></span>agent.exe — tiny-agent v0.1<span class="ag-state" id="ag-state">idle</span></div>
      <div class="ag-log mono" id="ag-log" aria-live="polite"><p class="ag-sys">Ready. Give me a task, or pick one below.</p></div>
      <form class="ag-in" id="ag-form" autocomplete="off">
        <span class="mono">&gt;</span>
        <input id="ag-q" class="mono" maxlength="80" placeholder="type a task…" aria-label="Task for the agent" />
        <button class="px-btn" type="submit">Deploy</button>
      </form>
    </div>
    <div class="ag-chips">${Object.entries(TASKS).map(([k, t]) => `<button class="ag-chip mono" data-k="${k}">${t.label}</button>`).join("")}</div>`;

  const log = root.querySelector("#ag-log");
  const state = root.querySelector("#ag-state");
  const form = root.querySelector("#ag-form");
  const input = root.querySelector("#ag-q");
  let busy = false;

  const line = (html, cls = "") => { const p = document.createElement("p"); p.className = cls; p.innerHTML = html; log.appendChild(p); log.scrollTop = log.scrollHeight; return p; };
  async function type(el, text) {
    for (let i = 1; i <= text.length; i++) { el.textContent = text.slice(0, i); log.scrollTop = log.scrollHeight; await wait(14); }
  }

  async function run(q) {
    if (busy || !q.trim()) return;
    busy = true; root.classList.add("is-busy");
    const t = Object.values(TASKS).find((x) => x.match.test(q)) || FALLBACK;
    line(`<span class="ag-you">you</span> ${esc(q)}`, "ag-q");
    state.textContent = "planning";
    await wait(350);
    const plan = line(`<span class="ag-k">plan</span> `, "ag-plan");
    t.plan.forEach((s, i) => { plan.innerHTML += `<span class="ag-step">${i + 1}. ${esc(s)}</span>`; });
    await wait(500);
    state.textContent = "working";
    for (const [tool, res] of t.tools) {
      const p = line(`<span class="ag-spin"></span><span class="ag-tool">${tool}()</span> <span class="ag-res"></span>`, "ag-call");
      await wait(550 + Math.random() * 400);
      p.querySelector(".ag-spin").className = "ag-ok";
      await type(p.querySelector(".ag-res"), "→ " + res);
    }
    state.textContent = "done";
    await wait(250);
    const out = line(`<span class="ag-k">result</span> <span class="ag-out"></span>`, "ag-result");
    await type(out.querySelector(".ag-out"), t.out);
    busy = false; root.classList.remove("is-busy");
    setTimeout(() => { if (!busy) state.textContent = "idle"; }, 1500);
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); const q = input.value; input.value = ""; run(q); });
  root.querySelectorAll(".ag-chip").forEach((b) => b.addEventListener("click", () => run(TASKS[b.dataset.k].label)));
}
