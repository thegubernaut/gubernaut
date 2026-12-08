# 1.0.3 · tagged, never published

**Superseded, 2026-12-08:** `v1.0.3` was tagged and its publish run was cancelled before any
upload. No registry holds 1.0.3. 1.0.4 carries everything below, with rewritten package pages,
and was published by `.github/workflows/publish.yml`. This file stays as the record of what was
checked.

**Status, 2026-12-08:** on `main`, tagged `v1.0.3`, every check green on the machine that
prepared it. Every registry still serves 1.0.1. The registry uploads need the maintainer's own
logins; nothing in this repository holds a registry credential, by design.

| Package | Registry | Version | Product |
| --- | --- | --- | --- |
| `gubernaut-sdk` | PyPI | 1.0.1 → **1.0.3** | Tiller |
| `@gubernaut/core` | npm | 1.0.1 → **1.0.3** | Keel, JavaScript |
| `@gubernaut/plugin-gcc` | npm | 1.0.1 → **1.0.3** | Tiller client for ElizaOS |
| `gubernaut-core` | crates.io | 1.0.1 → **1.0.3** | Keel, Rust |
| `gcc-core` | crates.io | 1.0.1 → **1.0.3** | deprecation shim, forwards to `gubernaut-core` |

1.0.2 was prepared and never published. 1.0.3 carries its changes; see `CHANGELOG.md`.

## Checked before the tag

| Check | Result |
| --- | --- |
| `tools/claims_check.py`, and `--self-test` | clean on 101 files; the self-test fires |
| `pytest packages/python/tests` | 43 passed |
| `cargo test`, `clippy -D warnings` on rustc 1.97.1 | `gubernaut-core` passes; `gcc-core` forwards |
| `npm test` + `typecheck` | `@gubernaut/core` 13 of 13, `@gubernaut/plugin-gcc` 15 of 15 |
| wasm rebuilt on rustc 1.97.1 | byte-identical to the embedded blob, sha256 `834015d7…` |
| golden traces regenerated | unchanged |
| `examples/hard_stop_demo.py` | stops at try 4 |

The built files (wheel, sdist, two npm tarballs, the `gubernaut-core` crate) are attached to the
GitHub release `v1.0.3`. The `gcc-core` crate can only be packaged once `gubernaut-core` 1.0.3 is
on crates.io, because it names that version.

## Publishing, in this order

From a clean checkout of the tag: `git checkout v1.0.3`.

1. **crates.io.** `cd packages/rust && cargo publish`. Then, once crates.io lists 1.0.3,
   `cd ../rust-shim && cargo publish`. Crates cannot be unpublished, so this goes first while
   attention is fresh.
2. **npm.** `cd packages/core-js && npm ci && npm run build && npm publish --access public`, then
   the same in `packages/node`.
3. **PyPI.** `cd packages/python && rm -rf dist && uv build && uvx twine check dist/* && uv publish`.
4. Log in however you normally do. Never paste a token into a file in this repository, a command
   line, or a message.
5. **Wait for the indexes**, then `python tools/verify_published.py`. It installs each package
   from its registry into a throwaway environment and runs it. It must print
   `ALL PUBLISHED PACKAGES VERIFIED`.
6. Do not yank 1.0.1. Published versions are immutable by policy.

## Then

- Publish the GitHub release `v1.0.3` (it waits as a draft, so the repository never shows a
  version the registries do not serve).
- The site's register moves `packages.*` to 1.0.3 through its register stage.
