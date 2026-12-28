[![Angiogen: a glowing slime-mold network growing, being fed, switching genomes and spelling BLOOD](media/demo.gif)](https://drunk-kraken.github.io/angiogen/)

# Angiogen

**A slime mold grown in [Blood](https://github.com/anomalyco/blood).**

### [▶ Play it](https://drunk-kraken.github.io/angiogen/)

Tens of thousands of tiny agents wander a petri dish, sniff the trail ahead of them and turn toward it. Out of that one rule comes a living network of veins. Feed it, cut it, make it spell your name, or swap its genome while it grows.

The simulation and every pixel on screen are computed in Blood and compiled to a single **~47 KB WebAssembly module with zero imports**. JavaScript only forwards your input and copies the pixels to a canvas.

*by The Drunk Kraken*

## Play

| Do this | What happens |
|---|---|
| Drag | Feed the mold. It reaches for the food. |
| Right-drag, Shift-drag or **Cut** | Cut through the network and repel it. |
| **Veins / Capillaries / Arteries / Storm** (1–4) | Swap the genome live. |
| **Fever** (F) | Wrap the current genome in `Genome.Fever`. |
| **Split** (S) | Grow the same seed under all four genomes side by side. |
| **Grow a word** | The colony gathers into whatever you type. Esc clears it. |
| Layout (L), palette (P), Reseed (R), Pause (Space) | Change the start, the colors, the seed, or freeze time. |

## The Blood part: genomes are services

The colony never knows which genome it has. Its step function just asks for one:

```blood
pub service Genome default Genome.Veins {
    fn traits() -> Traits
}

/// Advance the dish one step under whichever genome is provided.
pub fn Dish.step(mut d: Dish) needs { Genome } {
    let t = Genome.traits()
    d.advance(t)
}
```

Each genome is a `layer`, and `Fever` is a wrapping layer that modifies whichever genome sits below it:

```blood
pub layer Genome.Fever: Genome needs { Genome } {
    fn traits() -> Traits {
        let t = Genome.traits()
        Traits { speed: t.speed * 1.8, deposit: t.deposit * 1.5, keep: (t.keep + 0.03).min(0.97), ..t }
    }
}
```

The caller picks with `provide`, in the browser and in the tests alike:

```blood
test "swapping the provided genome changes the colony" {
    let a = small(5)
    let b = small(5)
    provide { Genome.Veins } { grow(mut a, 10) }
    provide { Genome.Storm } { grow(mut b, 10) }
    assert a.fingerprint() != b.fingerprint()
}
```

A test-only `Genome.Still` layer freezes the agents so diffusion and decay can be checked on their own. No mock framework, no interfaces to thread through constructors.

## How it works

Each agent follows the classic *Physarum* model (Jeff Jones, 2010):

1. Sense the trail at three points ahead: left, center and right.
2. Turn toward the strongest one.
3. Move forward and leave a little trail.
4. Blur and fade the whole trail map.

Food adds to what agents sense, repellent subtracts, and in the **Twins** layout two colonies push each other away. A small share of agents wanders off each step and crowded spots shed agents, so the network keeps rewiring instead of freezing. Everything is deterministic: the same seed grows the same colony, bit for bit.

| File | What it holds |
|---|---|
| [`core/genome.blood`](core/genome.blood) | The `Genome` service and its layers |
| [`core/dish.blood`](core/dish.blood) | Agents, trails, food and lures |
| [`core/render.blood`](core/render.blood) | Palettes and pixel output |
| [`core/abi.blood`](core/abi.blood) | The WebAssembly exports |
| [`core/dish_tests.blood`](core/dish_tests.blood) | Tests, including seeded ones |
| [`docs/`](docs/) | The page and the prebuilt `angiogen.wasm` |

## Run it locally

The compiled module is checked in, so any static server works:

```sh
python3 -m http.server -d docs 8000
```

Then open <http://localhost:8000>.

## Change it

You need [Blood 0.0.25](https://github.com/anomalyco/blood/releases/tag/v0.0.25), Clang and `wasm-ld`. Blood is pre-alpha, so other versions may not compile this.

```sh
(cd core && blood test)
tools/build.sh
node tools/smoke.mjs
```

## Learn Blood

New to the language? [Blood by Example](https://drunk-kraken.github.io/blood-by-example/) has tested examples and tutorials, and [Awesome Blood](https://github.com/drunk-kraken/awesome-blood) collects the best resources.

## License

[MIT](LICENSE), copyright The Drunk Kraken. The Outfit font is under the [SIL Open Font License](docs/OFL-Outfit.txt).

---

**Unofficial. Not affiliated with Anomaly or the Blood team.**
