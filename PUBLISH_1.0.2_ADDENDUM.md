# 1.0.2 addendum, 2026-11-28

Read `PUBLISH_1.0.2.md` first. This adds one change made after it, what was re-checked, and the
commands in the order they run.

## What changed since the runbook

The README of `@gubernaut/core` said the controller "refuses everything else". In 1.0.1 it does
not: `tick()` reads some values that are not numbers as numbers, and `Governor.create()` does
not check its starting state. A published version's README cannot be edited, so 1.0.2 carries
the corrected sentence and a "Known faults in 1.0.x" entry, here and in `docs/LIMITS.md`.

Documentation only. No code changed, and the embedded controller is the same bytes. The fix is
planned for 1.0.3. The change is commit `d59e3b4`, on branch `docs/keel-known-faults-1.0.x`,
which starts at `origin/main` (`499fcac`, `ci` and `claims` green).

## Re-checked on a fresh clone of `d59e3b4`

One machine, 2026-11-28: Node 26.7.0, rustc 1.97.1 (the pinned compiler), Python 3.12.14.

| Check | Result |
| --- | --- |
| `tools/claims_check.py --self-test`, then `tools/claims_check.py` | self-test passed; clean on 89 files |
| `pytest packages/python/tests` | 40 passed |
| golden traces regenerated | unchanged |
| `cargo test`, `gubernaut-core` / `gcc-core` | 7 / 3 passed |
| `cargo clippy --all-targets -- -D warnings` | clean |
| wasm32 build, then `node tools/embed_wasm.mjs` | the embedded wasm matches; SHA-256 `834015d7…` |
| `npm test` + `typecheck`, `@gubernaut/core` / `@gubernaut/plugin-gcc` | 10 / 15 passed, both clean |
| built `dist`, ESM and CJS | both govern: `INHIBIT -> REGROUND -> REGROUND` |
| `uv build` + `twine check` | `gubernaut_sdk-1.0.2` wheel and sdist, both PASSED |
| `npm pack --dry-run` | `@gubernaut/core` 1.0.2, 7 files, 35.5 kB; `@gubernaut/plugin-gcc` 1.0.2, 7 files, 11.1 kB |
| `cargo package` | `gubernaut-core` 1.0.2, 9 files, packaged and verified |
| the `npm pack` tarball of `@gubernaut/core` | its README has the new section and not the old sentence; both faults reproduce on it |

Not run on that machine: Node 20 and 24 and Python 3.10, which CI runs after the push. `ruff`
reports 17 findings and `rustfmt` reports a difference, as before; CI does not block on either.

## The commands, in order

Every step below is public, and publishing is the maintainer's.

```bash
# 1. Push the corrected README to main. It must be a fast-forward.
git fetch origin
git switch docs/keel-known-faults-1.0.x
git log --oneline origin/main..HEAD        # two commits: the change, and this file
git merge-base --is-ancestor origin/main HEAD && echo "fast-forward"
git push origin docs/keel-known-faults-1.0.x:main

# 2. Wait until "ci" and "claims" are green on that commit (the Actions tab). Do not tag before.

# 3. Tag that commit, push the tag, cut the release.
git tag -a v1.0.2 -m "1.0.2: documentation and metadata. Known faults in 1.0.x are listed in the Keel README."
git push origin v1.0.2
gh release create v1.0.2 --verify-tag --title "1.0.2" \
  --notes "Documentation and metadata only; the controller is unchanged. The Keel README now lists two known faults in 1.0.x. See CHANGELOG.md."
# (If gh is not signed in, make the same release on the Releases page.)

# 4. Publish from a clean checkout of the tag, in this order.
#    Tokens are read in place from the master key home. Never paste one, never put one on a
#    command line, never write one to disk.
git switch --detach v1.0.2
git status --short                          # prints nothing
(cd packages/rust    && cargo publish)
(cd packages/core-js && npm ci && npm publish --access public)
(cd packages/node    && npm ci && npm publish --access public)
(cd packages/python  && rm -rf dist && python -m build && twine check dist/* && twine upload dist/*)

# 5. Wait a few minutes for the registry indexes, then check the published packages.
python tools/verify_published.py            # must print ALL PUBLISHED PACKAGES VERIFIED
```

Then, as in `PUBLISH_1.0.2.md`: do not yank 1.0.1, and move the site register to 1.0.2. The
`tiller` and `keel` mirror repositories hold copies of these files, so re-sync them from `main`
after step 1 so that their `packages/core-js/README.md` and `docs/LIMITS.md` carry the correction too.
