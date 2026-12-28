// Loads the built WebAssembly in Node and checks that it runs and is deterministic.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const bytes = readFileSync(new URL("../docs/angiogen.wasm", import.meta.url));
const mod = new WebAssembly.Module(bytes);
assert.equal(WebAssembly.Module.imports(mod).length, 0, "module should have no imports");
const e = new WebAssembly.Instance(mod, {}).exports;
e.__wasm_call_ctors?.();

const W = 320, H = 200, N = 10000;
const run = (seed, g) => {
  const h = e.angio_new(W, H, N, seed, 0);
  e.angio_step(h, g, 0, 40);
  const f = e.angio_fingerprint(h) >>> 0;
  e.angio_drop(h);
  return f;
};
assert.equal(run(42, 0), run(42, 0));
assert.notEqual(run(42, 0), run(42, 3));

const h = e.angio_new(640, 360, 39000, 1, 0);
const buf = e.blood_alloc(640 * 360 * 4, 16) >>> 0;
const t0 = performance.now();
e.angio_step(h, 0, 0, 60);
const ms = (performance.now() - t0) / 60;
e.angio_render(h, buf, 640 * 360);
const px = new Uint32Array(e.memory.buffer, buf, 640 * 360);
assert.ok(px.every((p) => p >>> 24 === 255));
assert.ok(e.angio_activity(h) > 0);
e.angio_drop(h);
console.log(`ok: ${(bytes.length / 1024).toFixed(1)} KB wasm, 0 imports, ${ms.toFixed(1)} ms per step at 640x360 with 39k agents`);
