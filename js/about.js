// Little toys in the About folder: a flippable polaroid, stat bars that fill
// when they scroll into view, and a die that rolls a random fact.


// pip layouts on a 3x3 grid for faces 1-6
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function initAbout() {
  // polaroid: tap to flip to the pixel version
  const pol = document.getElementById("polaroid");
  if (pol) pol.addEventListener("click", () => {
    const on = pol.getAttribute("aria-pressed") !== "true";
    pol.setAttribute("aria-pressed", String(on));
  });

  // stat bars fill each time the card scrolls into view
  const player = document.getElementById("player");
  if (player) {
    new IntersectionObserver((es) => es.forEach((e) => player.classList.toggle("is-in", e.isIntersecting)), { threshold: 0.5 })
      .observe(player.querySelector(".stats") || player);
  }

  // work timeline: entries slide in as they scroll into view
  const xps = document.querySelectorAll(".xp");
  if (xps.length) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }), { threshold: 0.2 });
    xps.forEach((x) => io.observe(x));
  }
}
