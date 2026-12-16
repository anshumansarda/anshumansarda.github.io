import { landmark } from "./landmarks.js";

// Work → Experience: one timeline, newest first, plus the threads between roles.
// The spine is chronological. The arcs on the right are "led to" links: what one
// job taught or opened up for the next. Hover or tap a role to follow its threads.

const ROLES = [
  { when: "2026 — now", year: "now", role: "Forward Deployed Engineer", org: "Databook", href: "https://databook.com/",
    note: "Building with customers so the product fits how they actually work." },
  { when: "2023 — 2025", year: "2023", role: "Senior Consultant", org: "Red Frame Lab", where: "Ohio",
    note: "Data and automation work for clients. Joined as a consultant, promoted to senior." },
  { when: "Spring 2024", year: "2024", role: "Private Equity Intern", org: "DeBere Partners", where: "London", href: "https://www.deberepartners.com/", site: "deberepartners.com",
    note: "Investor mapping for a Series B, DCF and LBO models, investment memos." },
  { when: "Summer 2023", year: "2023", role: "Research Analyst", org: "Aditya Birla Capital", where: "Kolkata", href: "https://wealth.adityabirlacapital.com/", site: "Aditya Birla Capital Wealth",
    note: "Equity research on pharma and tech, and dashboards to keep track of it." },
  { when: "2023", year: "2023", role: "CTO", org: "Denny Express",
    note: "A delivery app with live tracking and automated dispatch. Raised $$$ in seed money." },
  { when: "Earlier", year: "before", role: "Video Editor & Project Lead", org: "Singh in USA", href: "https://www.youtube.com/@SinghinUSA",
    note: "Edited for a 1M+ subscriber channel and ran the Team Study Abroad interviews." },
  { when: "Earlier", year: "before", role: "Technical Head", org: "Verity Today",
    note: "Built the site for a student newsletter read by 7,500+ people a month." },
  { when: "Earlier", year: "before", role: "Founder", org: "CodeYard",
    note: "A small crew of coders building things together." },
  { when: "The beginning", year: "before", role: "Web Development Intern", org: "32Bytes",
    note: "Where I first shipped code for someone other than me." },
];

// from (older) → to (newer), with why
const LINKS = [
  [8, 7, "first code, then a crew of my own"],
  [7, 6, "the crew built the site"],
  [6, 4, "from tech head to CTO"],
  [5, 2, "study-abroad stories, then a semester abroad"],
  [3, 2, "equity research into private equity"],
  [4, 1, "pitched at Red Frame Lab, then joined it"],
  [1, 0, "client data work, now at the customer's side"],
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const KIND = ["job", "job", "intern", "intern", "built", "job", "built", "built", "intern"];
const KIND_LABEL = { job: "Roles", intern: "Internships", built: "Built" };

export function initXP() {
  const host = document.getElementById("xp-graph");
  if (!host) return;
  host.className = "xl";
  const next = (i) => LINKS.filter(([a]) => a === i).map(([, b, why]) => ({ b, why }));
  const [now, ...past] = ROLES;
  const counts = KIND.reduce((c, k) => ((c[k] = (c[k] || 0) + 1), c), {});
  const orgHTML = (r) => (r.href ? `<a href="${r.href}" target="_blank" rel="noopener">${esc(r.org)}</a>` : esc(r.org));

  host.innerHTML = `
    <div class="xl-filters" role="toolbar" aria-label="Filter roles">
      <button class="xl-chip is-on" data-k="all">All <b>${ROLES.length}</b></button>
      ${Object.keys(KIND_LABEL).map((k) => `<button class="xl-chip" data-k="${k}"><i class="xl-dot k-${k}"></i>${KIND_LABEL[k]} <b>${counts[k]}</b></button>`).join("")}
    </div>
    <article class="xl-now" data-i="0" data-k="${KIND[0]}">
      <span class="xl-live mono"><i></i>now</span>
      <h5>${esc(now.role)}</h5>
      <p class="xl-org">${orgHTML(now)} <span class="mono">· ${esc(now.when)}</span></p>
      <p class="xl-note">${esc(now.note)}</p>
    </article>
    <ol class="xl-list">
      ${past.map((r, n) => {
        const i = n + 1, age = n / (past.length - 1);
        const led = next(i).map(({ b, why }) => `<button class="xl-led" data-go="${b}">next <b>${esc(ROLES[b].role)}</b> <span>· ${esc(why)}</span></button>`).join("");
        return `
      <li class="xl-row" data-i="${i}" data-k="${KIND[i]}" style="--age:${age.toFixed(2)}">
        <button class="xl-sum" aria-expanded="false">
          <i class="xl-dot k-${KIND[i]}"></i>
          <span class="xl-when mono" data-at=" · ${esc(r.org)}">${esc(r.when)}</span>
          <span class="xl-role">${esc(r.role)}</span>
          <span class="xl-at">${esc(r.org)}${r.where ? ` · ${esc(r.where)}` : ""}</span>
          <span class="xl-chev" aria-hidden="true"></span>
        </button>
        <div class="xl-more"><div>
          <p>${esc(r.note)}</p>
          ${r.href ? `<a class="xl-site" href="${r.href}" target="_blank" rel="noopener">${esc(r.site || r.org)} ↗</a>` : ""}
          ${led}
        </div></div>
      </li>`;
      }).join("")}
    </ol>`;

  const rows = [...host.querySelectorAll(".xl-row")];
  const toggle = (row, open = !row.classList.contains("is-open")) => {
    rows.forEach((r) => { if (r !== row) { r.classList.remove("is-open"); r.querySelector(".xl-sum").setAttribute("aria-expanded", "false"); } });
    row.classList.toggle("is-open", open);
    row.querySelector(".xl-sum").setAttribute("aria-expanded", String(open));
  };
  rows.forEach((row) => row.querySelector(".xl-sum").addEventListener("click", () => toggle(row)));
  host.addEventListener("click", (e) => {
    const go = e.target.closest(".xl-led");
    if (!go) return;
    const target = host.querySelector(`[data-i="${go.dataset.go}"]`);
    host.querySelectorAll(".is-flash").forEach((x) => x.classList.remove("is-flash"));
    if (target.classList.contains("xl-row")) toggle(target, true);
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    void target.offsetWidth; target.classList.add("is-flash");
  });
  host.querySelectorAll(".xl-chip").forEach((c) => c.addEventListener("click", () => {
    host.querySelectorAll(".xl-chip").forEach((x) => x.classList.toggle("is-on", x === c));
    const k = c.dataset.k;
    host.querySelectorAll("[data-k]").forEach((el) => { if (el.classList.contains("xl-chip")) return; el.classList.toggle("is-dim", k !== "all" && el.dataset.k !== k); });
  }));
  // reset when the doc closes
  const doc = host.closest("[data-doc]");
  if (doc) new MutationObserver(() => { if (doc.hidden) rows.forEach((r) => r.classList.remove("is-open")); })
    .observe(doc, { attributes: true, attributeFilter: ["hidden"] });
}

export function initEdu() {
  document.querySelectorAll(".edu-post[data-art]").forEach((el) => { el.innerHTML = landmark(el.dataset.art); });
}
