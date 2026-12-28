// Host side of core/abi.blood. JavaScript only forwards input and blits pixels;
// the simulation and every pixel are computed by the Blood module.

const GENOMES = ["Veins", "Capillaries", "Arteries", "Storm"];
const LAYOUTS = ["Scatter", "Twins", "Bands", "Core"];
const PALETTES = ["Arterial", "Abyss", "Amber", "Violet"];

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

const state = {
  genome: clampInt(params.get("genome"), 0, 3, 0),
  layout: clampInt(params.get("layout"), 0, 3, 0),
  palette: clampInt(params.get("palette"), 0, 3, 0),
  seed: clampInt(params.get("seed"), 0, 2 ** 32 - 1, (Math.random() * 2 ** 32) >>> 0),
  fever: false,
  split: params.has("split"),
  paused: false,
  tool: 1,
};

function clampInt(v, lo, hi, dflt) {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : dflt;
}

let e;
let dishes = [];
let size;

async function boot() {
  const res = await fetch("angiogen.wasm");
  if (!res.ok) throw new Error("Could not load angiogen.wasm (" + res.status + ")");
  const bytes = await res.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  e = instance.exports;
  e.__wasm_call_ctors?.();
  buildUi();
  reset();
  $("loading").classList.add("done");
  requestAnimationFrame(frame);
  window.angiogen = { state, ready: true, dishes: () => dishes, reset, grow };
}

function dims() {
  const aspect = Math.min(2.4, Math.max(0.45, innerWidth / innerHeight));
  const area = state.split ? 90000 : (innerWidth < 700 ? 150000 : 230000);
  const w = Math.round(Math.sqrt(area * aspect));
  const h = Math.round(area / w);
  return { w, h, n: Math.round(w * h * 0.17) };
}

function makeDish(genome, palette) {
  const { w, h, n } = size;
  const handle = e.angio_new(w, h, n, state.seed, state.layout);
  if (!handle) throw new Error("Could not create the dish");
  e.angio_palette(handle, palette);
  const buf = e.blood_alloc(w * h * 4, 16) >>> 0;
  const wrap = document.createElement("div");
  wrap.className = "dish";
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  wrap.append(canvas);
  if (state.split) {
    const label = document.createElement("span");
    label.className = "label";
    label.textContent = "Genome." + GENOMES[genome];
    wrap.append(label);
  }
  $("stage").append(wrap);
  const dish = { handle, buf, canvas, ctx: canvas.getContext("2d"), genome, palette, wrap };
  bindBrush(dish);
  return dish;
}

function reset() {
  for (const d of dishes) {
    e.angio_drop(d.handle);
    e.blood_free(d.buf, size.w * size.h * 4);
  }
  dishes = [];
  state.word = "";
  $("word").querySelector("button").textContent = "Grow";
  const stage = $("stage");
  stage.replaceChildren();
  stage.classList.toggle("split", state.split);
  size = dims();
  if (state.split) {
    for (let i = 0; i < 4; i++) dishes.push(makeDish(i, (state.palette + i) % 4));
  } else {
    dishes.push(makeDish(state.genome, state.palette));
  }
  sync();
}

function toDish(d, ev) {
  const r = d.canvas.getBoundingClientRect();
  const scale = Math.max(r.width / size.w, r.height / size.h);
  const ox = (r.width - size.w * scale) / 2;
  const oy = (r.height - size.h * scale) / 2;
  return [(ev.clientX - r.left - ox) / scale, (ev.clientY - r.top - oy) / scale];
}

function bindBrush(d) {
  let last = null;
  let sign = 1;
  const radius = () => Math.max(6, Math.min(size.w, size.h) * 0.035);
  const paint = (x, y) => e.angio_paint(d.handle, x, y, radius(), sign * 0.9);
  d.canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());
  d.canvas.addEventListener("pointerdown", (ev) => {
    d.canvas.setPointerCapture(ev.pointerId);
    sign = ev.button === 2 || ev.shiftKey ? -1 : state.tool;
    last = toDish(d, ev);
    paint(...last);
  });
  d.canvas.addEventListener("pointermove", (ev) => {
    if (!last) return;
    const p = toDish(d, ev);
    const dist = Math.hypot(p[0] - last[0], p[1] - last[1]);
    const steps = Math.max(1, Math.ceil(dist / (radius() * 0.4)));
    for (let i = 1; i <= steps; i++) {
      paint(last[0] + ((p[0] - last[0]) * i) / steps, last[1] + ((p[1] - last[1]) * i) / steps);
    }
    last = p;
  });
  const up = () => { last = null; };
  d.canvas.addEventListener("pointerup", up);
  d.canvas.addEventListener("pointercancel", up);
}

function grow(word) {
  const { w, h } = size;
  if (!word) {
    for (const d of dishes) e.angio_lure(d.handle, 0, 0);
    return;
  }
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#000";
  x.fillRect(0, 0, w, h);
  let px = h * 0.42;
  x.font = `800 ${px}px Outfit, system-ui, sans-serif`;
  const tw = x.measureText(word).width;
  if (tw > w * 0.86) {
    px *= (w * 0.86) / tw;
    x.font = `800 ${px}px Outfit, system-ui, sans-serif`;
  }
  x.fillStyle = "#fff";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(word, w / 2, h * 0.46);
  const data = x.getImageData(0, 0, w, h).data;
  const m = e.blood_alloc(w * h, 16) >>> 0;
  const view = new Uint8Array(e.memory.buffer, m, w * h);
  for (let i = 0; i < w * h; i++) view[i] = data[i * 4];
  for (const d of dishes) e.angio_lure(d.handle, m, w * h);
  e.blood_free(m, w * h);
}

let frames = 0, acc = 0, simMs = 0, prev = performance.now();
function frame(now) {
  const dt = now - prev;
  prev = now;
  const t0 = performance.now();
  const cells = size.w * size.h;
  for (const d of dishes) {
    if (!state.paused) e.angio_step(d.handle, d.genome, state.fever ? 1 : 0, 1);
    e.angio_render(d.handle, d.buf, cells);
    const img = new ImageData(new Uint8ClampedArray(e.memory.buffer, d.buf, cells * 4), size.w, size.h);
    d.ctx.putImageData(img, 0, 0);
  }
  simMs += performance.now() - t0;
  frames++;
  acc += dt;
  if (acc > 500) {
    const agents = size.n * dishes.length;
    $("stats").textContent = `${agents.toLocaleString("en-US")} agents · ${(simMs / frames).toFixed(1)} ms in Blood · ${Math.round((frames * 1000) / acc)} fps`;
    frames = 0; acc = 0; simMs = 0;
  }
  requestAnimationFrame(frame);
}

function button(parent, text, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.addEventListener("click", onClick);
  parent.append(b);
  return b;
}

let genomeButtons = [], toolButtons = [];
function buildUi() {
  genomeButtons = GENOMES.map((g, i) => button($("genomes"), g, () => setGenome(i)));
  toolButtons = [["Feed", 1], ["Cut", -1]].map(([t, v]) => {
    const b = button($("tools"), t, () => { state.tool = v; sync(); });
    b.dataset.v = v;
    return b;
  });
  $("fever").onclick = () => { state.fever = !state.fever; sync(); };
  $("split").onclick = () => { state.split = !state.split; reset(); };
  $("layout").onclick = () => { state.layout = (state.layout + 1) % LAYOUTS.length; reset(); };
  $("palette").onclick = () => {
    state.palette = (state.palette + 1) % PALETTES.length;
    dishes.forEach((d, i) => e.angio_palette(d.handle, (state.palette + i) % 4));
    sync();
  };
  $("reset").onclick = () => { state.seed = (Math.random() * 2 ** 32) >>> 0; reset(); };
  $("pause").onclick = () => { state.paused = !state.paused; sync(); };
  $("word").onsubmit = (ev) => {
    ev.preventDefault();
    const input = $("wordInput");
    if (state.word && input.value.trim() === state.word) {
      input.value = "";
    }
    state.word = input.value.trim();
    grow(state.word);
    $("word").querySelector("button").textContent = state.word ? "Clear" : "Grow";
    input.blur();
  };
  $("wordInput").oninput = () => {
    $("word").querySelector("button").textContent = state.word && $("wordInput").value.trim() === state.word ? "Clear" : "Grow";
  };
  addEventListener("keydown", (ev) => {
    if (ev.target instanceof HTMLInputElement || ev.metaKey || ev.ctrlKey) return;
    const k = ev.key.toLowerCase();
    if (k >= "1" && k <= "4") setGenome(+k - 1);
    else if (k === " ") { ev.preventDefault(); $("pause").click(); }
    else if (k === "f") $("fever").click();
    else if (k === "s") $("split").click();
    else if (k === "p") $("palette").click();
    else if (k === "r") $("reset").click();
    else if (k === "l") $("layout").click();
    else if (k === "escape") { state.word = ""; grow(""); $("word").querySelector("button").textContent = "Grow"; }
  });
}

function setGenome(i) {
  state.genome = i;
  if (state.split) { state.split = false; reset(); return; }
  dishes[0].genome = i;
  sync();
}

function sync() {
  genomeButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(!state.split && i === state.genome)));
  toolButtons.forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.v === state.tool)));
  $("fever").setAttribute("aria-pressed", String(state.fever));
  $("split").setAttribute("aria-pressed", String(state.split));
  $("pause").setAttribute("aria-pressed", String(state.paused));
  $("pause").textContent = state.paused ? "Play" : "Pause";
  $("layout").textContent = "Layout: " + LAYOUTS[state.layout];
  $("palette").textContent = PALETTES[state.palette];
  const g = state.split ? "Genome.*" : "Genome." + GENOMES[state.genome];
  $("provide").textContent = `provide { ${g}${state.fever ? ", Genome.Fever" : ""} } { dish.step() }`;
}

boot().catch((err) => {
  $("loading").textContent = "Angiogen could not start: " + err.message;
  console.error(err);
});
