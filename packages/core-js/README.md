# Gubernaut Keel for JavaScript

**The decision that stops a looping agent, inside your own program.**

`@gubernaut/core` runs the Gubernaut controller in-process: no proxy, no network hop. Each turn
you give it three numbers about what the agent just did, and it tells you whether the agent is
fine, escalating, or stuck in a loop your code should stop. It decides; your code does the
stopping.

The controller reads three numbers and never the text. The same history always gives the same
decision. No dependencies. Tested in Node and Cloudflare workerd; the wasm is inlined and nothing
Node-only is used, so it is built to load in Deno, Bun and the browser as well. Apache-2.0.

```bash
npm install @gubernaut/core
```

```js
import { Governor } from "@gubernaut/core";

const gov = await Governor.create();   // one per conversation or agent

for (const turn of conversation) {
  const { posture, temperatureMax } = gov.tick({
    intensity: turn.intensity,     // [0, 1]
    valence: turn.valence,         // [-1, 1]; negative is hostile or distressed
    repetition: turn.repetition,   // [0, 1]; how much this turn repeats earlier ones
  });

  if (posture === "REGROUND") break;   // the loop is saturating: stop it
}
```

Breaking on the first `REGROUND` is the simplest policy, and it stops one turn sooner than Tiller.
Tiller waits until `REGROUND` holds for two turns in a row with repetition at 0.80 or above.

`Governor.create()` is async only because `WebAssembly.instantiate` is. Every `tick()` after it is
synchronous.

## Keel or Tiller

| | Keel (`@gubernaut/core`, this package) | Tiller (`gubernaut-sdk`, Python) |
| --- | --- | --- |
| Runs | inside your program | as its own process, a local proxy |
| Telemetry | you supply the three numbers | derived from each request for you |
| Stopping | your code acts on the posture | the proxy stops the call itself, before it is sent |
| Fits | an edge worker, a gateway, middleware, an agent loop you wrote | any client of the OpenAI chat completions route, with one changed `base_url` |

Use Keel when your runtime already owns its transport and you want only the decision. Use
[Tiller](https://pypi.org/project/gubernaut-sdk/) when you want a stopped call to cost nothing
without writing the stop yourself.

## Where the three numbers come from

Keel ships no sensor: you decide how to measure each turn. Tiller's sensor is one simple, working
example. Repetition is the highest word-set overlap between this user message and the previous
eight, and 1.0 for an exact repeat. Intensity and valence come from a short word list. The source
is [`gcc_proxy/telemetry.py`](https://github.com/thegubernaut/gubernaut/blob/main/packages/python/gcc_proxy/telemetry.py).

## Postures

| Posture | Meaning | What your code does |
| --- | --- | --- |
| `DEFAULT` | ordinary traffic | nothing |
| `INHIBIT` | an escalating spiral | lower sampling temperature to `temperatureMax`; add a calming instruction if your host supports one |
| `REGROUND` | a saturating loop | break the loop. Tiller adds an instruction on the first `REGROUND` and stops the call when it holds for a second turn |

## The numeric boundary

`tick()` takes three finite numbers in range and refuses everything else rather than coercing
it, because quietly converting whatever arrives is how text reaches a layer that should only see
numbers. It throws `GubernautBoundaryError` when a field is not a number (`null`, `true`,
`"0.5"`, `[0.5]`), is `NaN` or infinite, or is out of range. Each field is read once, and the
value checked is the value ticked. A refused tick does not advance state.

```js
import { Governor, GubernautBoundaryError } from "@gubernaut/core";

try {
  gov.tick({ intensity: NaN, valence: 0, repetition: 0 });
} catch (e) {
  if (e instanceof GubernautBoundaryError) { /* your sensor is wrong */ }
}

Governor.accepts({ intensity: 0.2, valence: 0, repetition: 0.1 });   // true; checks without ticking
```

**What this does and does not claim.** No token sequence can reach the part that decides,
because that part takes numbers. That is a design property of this package, not yet
adversarially tested. It says nothing about whatever produces your telemetry: a sensor that can
be talked into reporting low intensity will be faithfully obeyed. Gubernaut is not
injection-proof, and no jailbreak success rate exists, because none was measured.

## API

| | |
| --- | --- |
| `Governor.create(initial?)` | A new governor, from the default state or a saved one |
| `gov.tick(telemetry)` | One turn. Returns `{ posture, temperatureMax, equilibrium, arousal, perseveration, recovery }` |
| `gov.state` | The four state numbers, as a copy |
| `gov.reset()` | Back to `INITIAL_STATE` |
| `Governor.accepts(t)` | Would this telemetry be accepted? Does not tick |
| `wasmDigest` | SHA-256 of the embedded controller, recorded when it was embedded |

The wasm module is instantiated once per process and shared; each `Governor` holds only its own
four numbers, so instances are cheap.

## Determinism and parity

The controller is a pure function of state and telemetry: no clock, no randomness, no I/O, no
session.

This package runs the same golden corpus as the Rust crate, generated from the Python reference
controller: 73 value-exact steps across 8 scenarios, plus 8 boundary rejections, compared as exact
doubles rather than within a tolerance. One corpus, three languages.

The embedded wasm is the binary the [`gubernaut-core`](https://crates.io/crates/gubernaut-core)
crate builds, SHA-256 `834015d7…`, unchanged since 0.1.1. The embed script refuses to inline
any other bytes. On load, the package checks the module's length, its exports and its ABI
version. The same binary ran 10,000 ticks bit-exact with flat memory on Cloudflare workerd, a
Node worker and Node main. The Node main-thread run is a test in this package; the workerd and
Node worker runs are in
[receipts/engineering/latency/](https://github.com/thegubernaut/gubernaut/tree/main/receipts/engineering/latency).

## Performance

Each figure has its own scope; they are not interchangeable.

| Measurement | Figure |
| --- | --- |
| One tick, wasm on Cloudflare workerd | about 125 ns |
| One tick, the same wasm in a Node worker | 200 ns at p99 |

workerd's hardened clock allows no per-tick distribution inside the worker, so the workerd figure
comes from external throughput, and the distribution from the Node worker.

## Check it yourself

```bash
git clone https://github.com/thegubernaut/gubernaut
cd gubernaut/packages/core-js && npm ci && npm test
```

The tests need Node 22.6 or newer; the package itself supports Node 18 and up.

The measured record is in [receipts/](https://github.com/thegubernaut/gubernaut/tree/main/receipts).

**On 1.0.1 or 1.0.2?** Upgrade. Those versions read `null`, `true` and numeric strings as numbers
in `tick()`, and did not check the state passed to `create()`; both are fixed since 1.0.3. The
details, and a workaround if you cannot upgrade:
[docs/LIMITS.md](https://github.com/thegubernaut/gubernaut/blob/main/docs/LIMITS.md#known-faults-in-10x).
A result that disagrees is the most useful kind:
[open a reproduction report](https://github.com/thegubernaut/gubernaut/issues/new?template=reproduction.yml).

## The rest of Gubernaut

| Package | What it is |
| --- | --- |
| [`gubernaut-sdk`](https://pypi.org/project/gubernaut-sdk/) | **Tiller**. A local proxy for the OpenAI chat completions route that stops an agent repeating the same request word for word at its fourth try |
| [`@gubernaut/core`](https://www.npmjs.com/package/@gubernaut/core) | **Keel** for JavaScript and TypeScript, this package |
| [`gubernaut-core`](https://crates.io/crates/gubernaut-core) | **Keel** for Rust. The source of this package's wasm |
| [`@gubernaut/plugin-gcc`](https://www.npmjs.com/package/@gubernaut/plugin-gcc) | An ElizaOS plugin that sends an agent's text model calls to Tiller's chat completions route |

## License and citation

Apache-2.0. The paper is [arXiv:2607.24339](https://arxiv.org/abs/2607.24339), a preprint, not
peer reviewed. Cite the concept DOI
[10.5281/zenodo.21303518](https://doi.org/10.5281/zenodo.21303518).

[gubernaut.com/keel](https://gubernaut.com/keel) ·
[Docs](https://github.com/thegubernaut/gubernaut/tree/main/docs) ·
[Changelog](https://github.com/thegubernaut/gubernaut/blob/main/CHANGELOG.md) ·
[Issues](https://github.com/thegubernaut/gubernaut/issues)
