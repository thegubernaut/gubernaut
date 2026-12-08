# gcc-core is now `gubernaut-core`

**Use [`gubernaut-core`](https://crates.io/crates/gubernaut-core) instead.** Same controller, same
API, new name.

```toml
[dependencies]
gubernaut-core = "1"
```

```rust
use gubernaut_core::{Config, ControllerState, HomeostaticLoop, Telemetry};
```

From 1.0.1 on, this crate is a re-export shim with no logic of its own, kept so the old name
still leads somewhere. `gcc-core` 1.0.0 stays published and is not yanked, so anything that
depends on it keeps building. Bumping to this version needs no code change, unless you build the
wasm (below).

## Why the rename

"gcc" belongs to the GNU Compiler Collection, so a search for it never found this crate.

## What this shim cannot forward

`gubernaut-core` also builds to wasm and exports `gcc_tick` and the `gcc_last_*` getters through
`#[no_mangle]`. Those are linker symbols compiled into that crate's own binary; `pub use` forwards
Rust paths, not symbols. A wasm build of this shim would export nothing, so it is `lib` only, on
purpose.

**If you build the wasm, depend on `gubernaut-core` directly.** The symbol names did not change,
so your embedding code does not move. For JavaScript and TypeScript, the same wasm ships as
[`@gubernaut/core`](https://www.npmjs.com/package/@gubernaut/core).

## What Gubernaut is

A governor for AI agents. The controller reads three numbers about each turn (intensity, valence,
repetition), never the text, a design property not yet adversarially tested. It holds one of
three postures: `DEFAULT`, `INHIBIT` or `REGROUND`. It decides; the proxy, Tiller, or your own
code does the stopping.

[github.com/thegubernaut/gubernaut](https://github.com/thegubernaut/gubernaut) ·
[gubernaut.com](https://gubernaut.com) · Apache-2.0 · concept DOI
[10.5281/zenodo.21303518](https://doi.org/10.5281/zenodo.21303518)
