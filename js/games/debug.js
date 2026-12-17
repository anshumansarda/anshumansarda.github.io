// Debug: an original maze chase. You're a floppy disk collecting bits; bugs roam the maze.
// Grab a coffee and, for a few seconds, the bugs are squashable.
// Arrows / WASD, swipe or the d-pad on touch. Space pauses.
import { store } from "./store.js";

const MAZE = [
  "#################",
  "#o......#......o#",
  "#.##.##.#.##.##.#",
  "#...............#",
  "#.##.#.###.#.##.#",
  "#....#..#..#....#",
  "####.##.#.##.####",
  "    ...BBB...    ",
  "####.#.###.#.####",
  "#.......#.......#",
  "#.##.##.#.##.##.#",
  "#o......P......o#",
  "#.##.#.###.#.##.#",
  "#...............#",
  "#################",
];
const W = MAZE[0].length, H = MAZE.length;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const BUG_COL = ["#ea4a3b", "#8e6a9e", "#2f9e5b"];
const T = 16; // tile size in canvas pixels

// 12x12 pixel sprites
const FLOPPY = [
  "kkkkkkkkkkk.",
  "kbbsssssbbkk",
  "kbbsdddsbbbk",
  "kbbsdddsbbbk",
  "kbbsssssbbbk",
  "kbbbbbbbbbbk",
  "kbwwwwwwwwbk",
  "kbwllllllwbk",
  "kbwwwwwwwwbk",
  "kbwllllllwbk",
  "kbwwwwwwwwbk",
  "kkkkkkkkkkkk",
];
const BUG = [
  [
    "...k....k...",
    "....k..k....",
    "...kkkkkk...",
    "..kcccccck..",
    "k.kcwkcwkk.k",
    ".kkcccccckk.",
    "..kccmmcck..",
    "k.kcccccck.k",
    ".kkcccccckk.",
    "..kccccccck.",
    "...kkkkkk...",
    "..k......k..",
  ],
  [
    "....k..k....",
    "...k....k...",
    "...kkkkkk...",
    "..kcccccck..",
    ".kkcwkcwkkk.",
    "k.kcccccck.k",
    "..kccmmcck..",
    ".kkcccccckk.",
    "k.kcccccck.k",
    "..kccccccck.",
    "...kkkkkk...",
    "...k....k...",
  ],
];

export function mount(root) {
  root.innerHTML = `
    <div class="g-hud">
      <div class="g-stat"><b data-k="score">0</b><span>score</span></div>
      <div class="g-stat"><b data-k="lives">3</b><span>lives</span></div>
      <div class="g-stat"><b data-k="best">0</b><span>best</span></div>
    </div>
    <div class="snake-box dbg-box">
      <canvas class="snake-canvas dbg-canvas" aria-label="Debug game board"></canvas>
      <div class="snake-overlay">
        <p data-k="title">Debug</p>
        <small data-k="hint">collect every bit · dodge the bugs · coffee lets you squash them</small>
        <button class="px-btn primary" data-act="start">Play</button>
      </div>
    </div>
    <div class="dpad" aria-label="Direction pad">
      <button class="up" data-dir="up" aria-label="Up">▲</button>
      <button class="left" data-dir="left" aria-label="Left">◀</button>
      <button class="down" data-dir="down" aria-label="Down">▼</button>
      <button class="right" data-dir="right" aria-label="Right">▶</button>
    </div>`;

  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const overlay = root.querySelector(".snake-overlay");
  const k = (n) => root.querySelector(`[data-k="${n}"]`);
  canvas.width = W * T; canvas.height = H * T;
  ctx.imageSmoothingEnabled = false;

  let best = store.get("debug-best", 0);
  k("best").textContent = best;

  let grid, bitsLeft, player, bugs, score, lives, level, fright, running = false, paused = false, raf = 0, last = 0, t = 0, deathT = 0, readyT = 0;
  const isWall = (x, y) => { if (y < 0 || y >= H) return true; return grid[y][((x % W) + W) % W] === "#"; };

  function reset(full) {
    if (full) {
      grid = MAZE.map((r) => r.split(""));
      bitsLeft = grid.flat().filter((c) => c === "." || c === "o").length;
    }
    let bi = 0;
    bugs = [];
    MAZE.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === "P") player = { x, y, fx: x, fy: y, dir: "left", want: "left", mouth: 0 };
      if (c === "B") bugs.push({ x, y, fx: x, fy: y, dir: bi % 2 ? "left" : "right", col: BUG_COL[bi], i: bi++, home: [x, y], out: 0, eaten: false, wait: bi * 1.2 });
    }));
    fright = 0;
    readyT = 1.1;
  }

  function newGame() {
    score = 0; lives = 3; level = 1;
    reset(true);
    k("score").textContent = 0; k("lives").textContent = lives;
    running = true; paused = false; deathT = 0;
    overlay.hidden = true;
    last = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }

  const canGo = (e, d) => { const [dx, dy] = DIRS[d]; return !isWall(e.x + dx, e.y + dy); };
  const opposite = { up: "down", down: "up", left: "right", right: "left" };

  // move an entity along the grid at `speed` tiles/s; decide turns at tile centres
  function step(e, speed, dt, chooser) {
    let move = speed * dt;
    while (move > 0) {
      const [dx, dy] = DIRS[e.dir];
      const tx = e.x + dx, ty = e.y + dy;
      const distX = Math.abs(e.fx - e.x), distY = Math.abs(e.fy - e.y);
      const progressed = Math.max(distX, distY);
      if (progressed === 0) {
        // at a tile centre: pick a direction
        chooser(e);
        if (!canGo(e, e.dir)) return;
      }
      const [ddx, ddy] = DIRS[e.dir];
      const remaining = 1 - Math.max(Math.abs(e.fx - e.x), Math.abs(e.fy - e.y));
      const d = Math.min(move, remaining);
      e.fx += ddx * d; e.fy += ddy * d; move -= d;
      if (d >= remaining - 1e-6) {
        e.x += ddx; e.y += ddy;
        // tunnel wrap
        if (e.x < 0) e.x += W; if (e.x >= W) e.x -= W;
        e.fx = e.x; e.fy = e.y;
        if (e === player) eat();
      }
      void tx; void ty;
    }
  }

  function playerChoose(e) {
    if (canGo(e, e.want)) e.dir = e.want;
  }

  function bugChoose(b) {
    const opts = Object.keys(DIRS).filter((d) => d !== opposite[b.dir] && canGo(b, d));
    const choices = opts.length ? opts : Object.keys(DIRS).filter((d) => canGo(b, d));
    if (!choices.length) return;
    if (b.eaten) { // head home
      b.dir = choices.sort((a, c) => dist(b, a, b.home) - dist(b, c, b.home))[0];
      return;
    }
    if (fright > 0 || Math.random() < 0.18 + b.i * 0.08) { b.dir = choices[Math.floor(Math.random() * choices.length)]; return; }
    // each bug aims a little differently: at you, ahead of you, or near you
    const [pdx, pdy] = DIRS[player.dir];
    const target = b.i === 0 ? [player.x, player.y] : b.i === 1 ? [player.x + pdx * 3, player.y + pdy * 3] : [player.x + (b.x > player.x ? 4 : -4), player.y];
    b.dir = choices.sort((a, c) => dist(b, a, target) - dist(b, c, target))[0];
  }
  function dist(e, d, [tx, ty]) { const [dx, dy] = DIRS[d]; return (e.x + dx - tx) ** 2 + (e.y + dy - ty) ** 2; }

  function eat() {
    const c = grid[player.y][player.x];
    if (c === "." || c === "o") {
      grid[player.y][player.x] = " ";
      bitsLeft--;
      score += c === "o" ? 50 : 10;
      if (c === "o") { fright = Math.max(5.5 - level * 0.4, 3); bugs.forEach((b) => { if (!b.eaten) b.dir = opposite[b.dir]; b.combo = 0; }); combo = 0; }
      k("score").textContent = score;
      if (bitsLeft === 0) { level++; reset(true); flash("Level " + level); }
    }
  }
  let combo = 0;
  let banner = null;
  function flash(text) { banner = { text, t: 1.2 }; }

  function hit() {
    lives--; k("lives").textContent = lives;
    if (lives <= 0) return gameOver();
    deathT = 1.0;
  }
  function gameOver() {
    running = false;
    if (score > best) { best = score; store.set("debug-best", best); k("best").textContent = best; }
    k("title").textContent = score >= best && score > 0 ? "New best" : "Crashed";
    k("hint").textContent = `score ${score} · press play to reboot`;
    overlay.querySelector("[data-act=start]").textContent = "Play again";
    overlay.hidden = false;
    draw();
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!running || paused) { draw(); return; }
    t += dt;
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    if (deathT > 0) { deathT -= dt; if (deathT <= 0) reset(false); draw(); return; }
    if (readyT > 0) { readyT -= dt; draw(); return; }
    if (fright > 0) fright = Math.max(0, fright - dt);

    const speed = 5.2 + level * 0.25;
    // reversing mid-corridor is allowed instantly
    if (player.want === opposite[player.dir] && (player.fx !== player.x || player.fy !== player.y)) {
      const [dx, dy] = DIRS[player.dir];
      player.x = (player.x + dx + W) % W; player.y += dy; player.dir = player.want;
    }
    step(player, speed, dt, playerChoose);
    player.mouth += dt * 10;
    bugs.forEach((b) => {
      if (b.wait > 0) { b.wait -= dt; return; }
      const sp = b.eaten ? 9 : fright > 0 ? 2.8 : 3.9 + level * 0.3;
      step(b, sp, dt, bugChoose);
      if (b.eaten && b.x === b.home[0] && b.y === b.home[1]) { b.eaten = false; b.wait = 0.6; }
      // collisions
      if (Math.hypot(b.fx - player.fx, b.fy - player.fy) < 0.62) {
        if (b.eaten) return;
        if (fright > 0) { b.eaten = true; combo++; const pts = 100 * 2 ** (combo - 1); score += pts; k("score").textContent = score; flash(`+${pts} squashed`); }
        else hit();
      }
    });
    draw();
  }

  function sprite(rows, x, y, pal) {
    for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
      const c = rows[j][i]; if (c === "." || !pal[c]) continue;
      ctx.fillStyle = pal[c]; ctx.fillRect(x + i, y + j, 1, 1);
    }
  }

  function draw() {
    const night = document.documentElement.dataset.theme === "night";
    ctx.fillStyle = night ? "#14161f" : "#f4f1e8";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!grid) { grid = MAZE.map((r) => r.split("")); }
    // walls: chunky blue blocks with a light top edge, like the folders
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = grid[y][x];
      const px = x * T, py = y * T;
      if (c === "#") {
        ctx.fillStyle = night ? "#2b4f8a" : "#5c8fe0"; ctx.fillRect(px, py, T, T);
        if (!isWall(x, y - 1)) { ctx.fillStyle = night ? "#4a76bd" : "#9cc0f5"; ctx.fillRect(px, py, T, 2); }
        if (!isWall(x, y + 1)) { ctx.fillStyle = night ? "#1b3157" : "#3f6fc0"; ctx.fillRect(px, py + T - 2, T, 2); }
      } else if (c === ".") {
        ctx.fillStyle = night ? "#e8e2d3" : "#2a2926"; ctx.fillRect(px + 7, py + 7, 2, 2);
      } else if (c === "o") {
        // a tiny coffee cup with blinking steam
        ctx.fillStyle = "#fffdf7"; ctx.fillRect(px + 4, py + 7, 7, 6);
        ctx.fillStyle = "#6b3f1d"; ctx.fillRect(px + 5, py + 8, 5, 2);
        ctx.fillStyle = "#161614"; ctx.fillRect(px + 4, py + 13, 7, 1); ctx.fillRect(px + 11, py + 8, 2, 1); ctx.fillRect(px + 12, py + 8, 1, 3); ctx.fillRect(px + 11, py + 10, 2, 1);
        if (Math.floor(t * 3) % 2 === 0) { ctx.fillStyle = night ? "#cfcabe" : "#9a978f"; ctx.fillRect(px + 6, py + 4, 1, 2); ctx.fillRect(px + 8, py + 3, 1, 2); }
      }
    }
    if (!player) return;
    // player: the floppy; its shutter slides as it munches
    const ppx = Math.round(player.fx * T) + 2, ppy = Math.round(player.fy * T) + 2;
    const shut = running && deathT <= 0 ? Math.floor(player.mouth) % 2 : 0;
    const blink = deathT > 0 && Math.floor(deathT * 10) % 2 === 0;
    if (!blink) {
      sprite(FLOPPY, ppx, ppy, { k: "#161614", b: "#2a3f7a", s: "#c9ccd2", d: shut ? "#2a3f7a" : "#8b8f97", w: "#fffdf7", l: "#9a978f" });
    }
    // bugs
    bugs.forEach((b) => {
      const bx = Math.round(b.fx * T) + 2, by = Math.round(b.fy * T) + 2;
      const frame = BUG[Math.floor(t * 8 + b.i) % 2];
      if (b.eaten) { // just the eyes scurrying home
        ctx.fillStyle = "#fffdf7"; ctx.fillRect(bx + 3, by + 4, 2, 2); ctx.fillRect(bx + 7, by + 4, 2, 2);
        ctx.fillStyle = "#161614"; ctx.fillRect(bx + 4, by + 5, 1, 1); ctx.fillRect(bx + 8, by + 5, 1, 1);
        return;
      }
      const scared = fright > 0;
      const ending = scared && fright < 1.5 && Math.floor(t * 8) % 2 === 0;
      const c = scared ? (ending ? "#fffdf7" : "#7fb2ff") : b.col;
      sprite(frame, bx, by, { k: "#161614", c, w: "#fffdf7", m: scared ? "#fffdf7" : "#161614" });
    });
    if (readyT > 0 && running) text("ready?", canvas.width / 2, canvas.height / 2 + 4);
    if (banner) text(banner.text, canvas.width / 2, 28);
    if (paused && running) text("paused", canvas.width / 2, canvas.height / 2 + 4);
  }
  function text(s, x, y) {
    ctx.font = "8px 'Press Start 2P', monospace"; ctx.textAlign = "center";
    const w = ctx.measureText(s).width + 10;
    ctx.fillStyle = "rgba(22,22,20,.85)"; ctx.fillRect(Math.round(x - w / 2), y - 9, Math.round(w), 13);
    ctx.fillStyle = "#fffdf7"; ctx.fillText(s, x, y);
  }

  // input
  const setDir = (d) => { if (player) player.want = d; };
  const onKey = (e) => {
    const m = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right", W: "up", S: "down", A: "left", D: "right" }[e.key];
    if (m) { e.preventDefault(); if (!running && overlay.hidden === false) return; setDir(m); }
    if (e.key === " " && running) { e.preventDefault(); paused = !paused; }
  };
  addEventListener("keydown", onKey);
  root.querySelectorAll("[data-dir]").forEach((b) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); setDir(b.dataset.dir); }));
  let sw = null;
  canvas.addEventListener("pointerdown", (e) => { sw = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!sw) return;
    const dx = e.clientX - sw[0], dy = e.clientY - sw[1]; sw = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
    setDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  });
  overlay.querySelector("[data-act=start]").addEventListener("click", newGame);

  reset(true); draw();
  return () => { cancelAnimationFrame(raf); removeEventListener("keydown", onKey); };
}
