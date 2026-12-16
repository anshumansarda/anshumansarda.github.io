// Pixel Paint — a 16×16 canvas and the six old rainbow colours. Saves itself.
import { store } from "./store.js";

const SIZE = 16;
const COLORS = ["#2a2926", "#61bb46", "#fdb827", "#f5821f", "#e03a3e", "#963d97", "#009ddc", "#fffefa"];

export function mount(root) {
  root.innerHTML = `
    <div class="pt-wrap">
      <div class="pt-tools" role="radiogroup" aria-label="Colours">
        ${COLORS.map((c, i) => `<button class="pt-swatch${i === 0 ? " is-on" : ""}" style="--sw:${c}" data-c="${c}" role="radio" aria-checked="${i === 0}" aria-label="${i === COLORS.length - 1 ? "Eraser" : "Colour " + (i + 1)}"></button>`).join("")}
      </div>
      <div class="pt-canvas" aria-label="Drawing canvas"></div>
    </div>
    <p class="g-msg" aria-live="polite">Draw something. It saves itself.</p>
    <div class="g-row">
      <button class="px-btn" data-clear>Clear</button>
      <button class="px-btn" data-save>Save PNG</button>
    </div>`;

  const canvas = root.querySelector(".pt-canvas");
  const msg = root.querySelector(".g-msg");
  let pixels = store.get("paint-pixels", null);
  if (!Array.isArray(pixels) || pixels.length !== SIZE * SIZE) pixels = Array(SIZE * SIZE).fill(null);
  let color = COLORS[0];
  let down = false;

  canvas.innerHTML = pixels.map((c, i) => `<span data-i="${i}" style="${c ? `background:${c}` : ""}"></span>`).join("");
  const cells = [...canvas.children];

  function paint(el) {
    if (!el || el.dataset.i === undefined) return;
    const i = +el.dataset.i;
    const v = color === COLORS[COLORS.length - 1] ? null : color;
    if (pixels[i] === v) return;
    pixels[i] = v;
    el.style.background = v || "";
  }
  const at = (e) => document.elementFromPoint(e.clientX, e.clientY);
  const save = () => store.set("paint-pixels", pixels);

  canvas.addEventListener("pointerdown", (e) => { down = true; canvas.setPointerCapture(e.pointerId); paint(at(e)); e.preventDefault(); });
  canvas.addEventListener("pointermove", (e) => { if (down) paint(at(e)); });
  const up = () => { if (down) { down = false; save(); } };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  root.querySelector(".pt-tools").addEventListener("click", (e) => {
    const b = e.target.closest(".pt-swatch");
    if (!b) return;
    color = b.dataset.c;
    root.querySelectorAll(".pt-swatch").forEach((s) => { s.classList.toggle("is-on", s === b); s.setAttribute("aria-checked", s === b); });
  });
  root.querySelector("[data-clear]").addEventListener("click", () => {
    pixels.fill(null);
    cells.forEach((c) => (c.style.background = ""));
    save();
    msg.textContent = "Blank canvas.";
  });
  root.querySelector("[data-save]").addEventListener("click", () => {
    const c = document.createElement("canvas");
    const S = 32;
    c.width = c.height = SIZE * S;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fffefa";
    ctx.fillRect(0, 0, c.width, c.height);
    pixels.forEach((p, i) => { if (p) { ctx.fillStyle = p; ctx.fillRect((i % SIZE) * S, Math.floor(i / SIZE) * S, S, S); } });
    const a = document.createElement("a");
    a.download = "pixel-paint.png";
    a.href = c.toDataURL("image/png");
    a.click();
    msg.textContent = "Saved.";
  });
  return () => save();
}
