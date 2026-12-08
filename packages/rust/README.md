# Gubernaut Keel for Rust

**The decision that stops a looping agent, compiled.**

`gubernaut-core` is the Gubernaut controller as a Rust crate. Each turn you give it three numbers
about what the agent just did, and it returns a posture: carry on, calm it down, or break the
loop. It decides; your code does the stopping. No proxy, no network, no Python.

It is a bit-exact port of the Python reference controller: the same IEEE-754 operations in the
same order, checked step by step against a golden corpus. No runtime dependencies,
`#![deny(unsafe_code)]`, and it compiles to wasm. Apache-2.0.

```bash
cargo add gubernaut-core
```

```rust
use gubernaut_core::{BoundaryError, ControllerState, HomeostaticLoop, Posture, Telemetry};

fn govern(turns: &[(f64, f64, f64)]) -> Result<(), BoundaryError> {
    let governor = HomeostaticLoop::default();
    let mut state = ControllerState::default();

    for &(intensity, valence, repetition) in turns {
        // Refuses NaN, infinities and anything out of range, rather than clamping it.
        let telemetry = Telemetry::new(intensity, valence, repetition)?;
        let decision = governor.update(state, telemetry);
        state = decision.state;

        if decision.posture == Posture::Reground {
            break; // the loop is saturating: stop it
        }
    }
    Ok(())
}
```

Breaking on the first `Reground` is the simplest policy, and it stops one turn sooner than
Tiller. Tiller waits until `Reground` holds for two turns in a row with repetition at 0.80 or
above.

**Where the three numbers come from is up to you:** the crate ships no sensor. Tiller's is one
simple, working example. Repetition is the highest word-set overlap between this user message and
the previous eight, and 1.0 for an exact repeat; intensity and valence come from a short word list.
Its source is
[`gcc_proxy/telemetry.py`](https://github.com/thegubernaut/gubernaut/blob/main/packages/python/gcc_proxy/telemetry.py).

## What goes in, what comes out

| | |
| --- | --- |
| In | `Telemetry::new(intensity, valence, repetition)`: intensity in [0, 1], valence in [-1, 1], repetition in [0, 1] |
| Out | `Decision { posture, temperature_max, recovery_window, state }` |
| Postures | `Posture::Default`, `Posture::Inhibit`, `Posture::Reground` |
| State | `ControllerState { equilibrium, arousal, perseveration, recovery }`, which you carry between turns |

`HomeostaticLoop::update` is a pure function: no clock, no randomness, no I/O, no session. The
same history always gives the same posture, so any run can be replayed.

**The numeric boundary is the point.** `Telemetry::new` accepts finite numbers in range and
returns an error for everything else, so no token sequence can reach the part that decides. That
is a design property, not yet adversarially tested, and it covers only this crate: a sensor that
can be talked into reporting low intensity will be faithfully obeyed. A `ControllerState` you
build by hand is not checked, so start from `ControllerState::default()` or a state the
controller returned.

## Keel or Tiller

Use this crate when your runtime already owns its transport and you want only the decision: an
edge worker, a gateway, an agent runtime. If you want a separate process that stops the call
itself, before it is sent, that is **Tiller**,
[`gubernaut-sdk`](https://pypi.org/project/gubernaut-sdk/): a local proxy for the OpenAI chat
completions route that stops an agent repeating the same request word for word at its fourth try.

## Parity

`cargo test` replays a golden corpus generated from the live Python controller:

- 73 value-exact steps across 8 scenarios,
- 8 boundary rejections,
- and a guard that fails loudly if a default constant drifts.

The fixtures ship inside the crate, so `cargo test` passes from an extracted `.crate` with no
Python present. The corpus is regenerated from Python, never edited by hand.

## In wasm, at the edge

The crate is `["lib", "cdylib"]`. The wasm build exports `gcc_tick` and the `gcc_last_*` getters
through a scalar C ABI; [`@gubernaut/core`](https://www.npmjs.com/package/@gubernaut/core)
embeds exactly this binary, SHA-256 `834015d7…`, unchanged since 0.1.1.

```bash
rustup toolchain install 1.97.1 && rustup target add wasm32-unknown-unknown --toolchain 1.97.1
cargo +1.97.1 build --release --target wasm32-unknown-unknown
```

The published binary is built with rustc 1.97.1, and CI rebuilds it with that compiler and
compares the bytes; a newer compiler emits different bytes for the same source.
It ran 10,000 ticks bit-exact with flat memory in Cloudflare workerd, a Node worker and Node
main. About 125 ns a tick in workerd, and 200 ns at p99 in a Node worker; workerd's hardened
clock allows no per-tick distribution inside the worker, so that figure comes from external
throughput.

## Configuration

`Config::default()` matches the Python reference, and the engineering receipts were measured with
it. The paper's evaluated configuration is held out and is not these defaults. Change a default
and the receipts no longer describe your deployment.

## Formerly `gcc-core`

This crate was published as `gcc-core` until 1.0.0. "gcc" belongs to the GNU Compiler Collection,
so nobody could find it. crates.io cannot rename a crate, so `gcc-core` stays published, is not
yanked, and from 1.0.1 on is a shim that re-exports this crate. The shim cannot forward the wasm
exports: if you build the wasm, depend on `gubernaut-core`. The binary and its `gcc_*` symbol
names did not change.

## The rest of Gubernaut

| Package | What it is |
| --- | --- |
| [`gubernaut-sdk`](https://pypi.org/project/gubernaut-sdk/) | **Tiller**. A local proxy that stops the call itself |
| [`@gubernaut/core`](https://www.npmjs.com/package/@gubernaut/core) | **Keel** for JavaScript and TypeScript, built from this crate's wasm |
| [`gubernaut-core`](https://crates.io/crates/gubernaut-core) | **Keel** for Rust, this crate |
| [`@gubernaut/plugin-gcc`](https://www.npmjs.com/package/@gubernaut/plugin-gcc) | An ElizaOS plugin that sends an agent's model calls through Tiller |

## License and citation

Apache-2.0. The paper is [arXiv:2607.24339](https://arxiv.org/abs/2607.24339), a preprint, not
peer reviewed. Cite the concept DOI
[10.5281/zenodo.21303518](https://doi.org/10.5281/zenodo.21303518).

[gubernaut.com/keel](https://gubernaut.com/keel) ·
[Repository](https://github.com/thegubernaut/gubernaut) ·
[Changelog](https://github.com/thegubernaut/gubernaut/blob/main/CHANGELOG.md) ·
[Issues](https://github.com/thegubernaut/gubernaut/issues)
