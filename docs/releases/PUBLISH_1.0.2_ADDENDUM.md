# 1.0.2 addendum, 2026-11-28

Read `PUBLISH_1.0.2.md` first. This adds one change made after it, what was re-checked, and the
commands in the order they run.

## What changed since the runbook

The README of `@gubernaut/core` said the controller "refuses everything else". In 1.0.1 it does
not: `tick()` reads some values that are not numbers as numbers, and `Governor.create()` does
not check its starting state. A published version's README cannot be edited, so 1.0.2 carries
the corrected sentence and a "Known faults in 1.0.x" entry, here and in `docs/LIMITS.md`.

Documentation and code comments only. No code changed, and the embedded controller is the same
bytes. The fix is planned for 1.0.3. The change is five commits on branch
`docs/keel-known-faults-1.0.x`, which starts at `origin/main` (`499fcac`, `ci` and `claims`
green):

- `d59e3b4` and `90b72f9`: the README, `docs/LIMITS.md` and `CHANGELOG.md`. The second corrects
  wording the first left too absolute: an independent check found inputs the first list did not
  cover, and a README on npm cannot be edited afterwards.
- `1bfc13e` and `e259255`: this file, then the tag step made safe.
- the head of the branch, the last commit: comments in `src/index.ts` and `src/errors.ts`, and
  nothing else of the source. The same false claim sat in the doc comments of `tick()`, which
  ship in the package and show as hover text in an editor, and those cannot be edited after
  publishing either.

## Choose what to publish

The comments are the only difference, so the choice is yours. Both are checked.

| Choice | Commit to publish | What 1.0.2 then says |
| --- | --- | --- |
| **With the comment fix** | the head: `docs/keel-known-faults-1.0.x` | README, `LIMITS.md` and the hover text all tell the truth. Recommended: nothing else differs. |
| **Without it** | the commit before the head: `docs/keel-known-faults-1.0.x~1`, which is `e259255` | README and `LIMITS.md` do, and the hover text keeps the 1.0.1 sentence that the telemetry must be "three finite numbers in range". |

Check which commit `~1` names before you use it: `git rev-parse --short docs/keel-known-faults-1.0.x~1`
prints `e259255`. In the commands below, step 1 sets `PUB` to the one you chose.

With comments removed, the built `dist/index.js` and `dist/index.cjs` of the head are identical
to the published 1.0.1's, and the wasm digest is the same (`834015d7…`); they differ from 1.0.1
in comment lines only. The commit before the head builds `dist/index.js` and `dist/index.cjs`
byte-identical to 1.0.1.

## Re-checked on a fresh clone of `90b72f9`

This table is for the commit that holds the README and `LIMITS.md` text. The head was re-checked the
same way on its own clone (see the end of this section).

One machine, 2026-11-28: Node 26.7.0, rustc 1.97.1 (the pinned compiler), Python 3.12.14.

| Check | Result |
| --- | --- |
| `tools/claims_check.py --self-test`, then `tools/claims_check.py` | self-test passed; clean on 90 files |
| `pytest packages/python/tests` | 40 passed |
| golden traces regenerated | unchanged |
| `cargo test`, `gubernaut-core` / `gcc-core` | 7 / 3 passed |
| `cargo clippy --all-targets -- -D warnings` | clean |
| wasm32 build, then `node tools/embed_wasm.mjs` | the embedded wasm matches; SHA-256 `834015d7…` |
| `npm test` + `typecheck`, `@gubernaut/core` / `@gubernaut/plugin-gcc` | 10 / 15 passed, both clean |
| built `dist`, ESM and CJS | both govern: `INHIBIT -> REGROUND -> REGROUND` |
| `uv build` + `twine check` | `gubernaut_sdk-1.0.2` wheel and sdist, both PASSED |
| `npm pack --dry-run` | `@gubernaut/core` 1.0.2, 7 files, 35.7 kB; `@gubernaut/plugin-gcc` 1.0.2, 7 files, 11.1 kB |
| `cargo package` | `gubernaut-core` 1.0.2, 9 files, packaged and verified |
| the `npm pack` tarball of `@gubernaut/core` | its README has the new section and not the old sentence; both faults reproduce on it |
| every testable sentence in the new README and `LIMITS.md` text, as 51 runnable claims | all hold on the published 1.0.1 (ESM and CJS) and on the built 1.0.2 (ESM, CJS and the tarball) |

Not run on that machine: Node 20 and 24 and Python 3.10, which CI runs after the push. `ruff`
reports 17 findings and `rustfmt` reports a difference, as before; CI does not block on either.

The head was checked the same way on its own fresh clone: every check above passes with the same
counts, except that `npm pack --dry-run` for `@gubernaut/core` is 7 files, 36.1 kB (the comments are
in the package), and these three as well.

| Check | Result |
| --- | --- |
| built `dist/index.js` and `dist/index.cjs` against the published 1.0.1, comments removed by a parser (esbuild) | identical; the raw files differ in comment lines only |
| `src/index.ts` and `src/errors.ts` against `origin/main` (`499fcac`), comments removed (TypeScript printer) | identical |
| the wasm digest | `834015d7…`, unchanged |

## The commands, in order

Every step below is public, and publishing is the maintainer's. Use one terminal for steps 1
to 3: `PUB` is set in step 1 and read in step 3.

```bash
# 1. Push the corrected README to main. It must be a fast-forward.
git fetch origin
git switch docs/keel-known-faults-1.0.x
PUB=docs/keel-known-faults-1.0.x           # the commit you publish: the head, with the comment fix
# PUB=docs/keel-known-faults-1.0.x~1       # ...or the commit before the head, without it. Use one of the two.
git log --oneline origin/main.."${PUB:?set PUB first}"   # what will land on main
git merge-base --is-ancestor origin/main "$PUB" && echo "fast-forward"
git push origin "${PUB:?set PUB first}":main

# 2. Wait until "ci" and "claims" are green on that commit (the Actions tab). Do not tag before.

# 3. Tag that commit, push the tag, cut the release. The tag is made only if main is still the
#    commit you pushed in step 1; otherwise nothing is tagged and nothing is pushed.
git fetch origin
if [ -n "${PUB:-}" ] && [ "$(git rev-parse "$PUB")" = "$(git rev-parse origin/main)" ]; then
  git tag -a v1.0.2 -m "1.0.2: no change to the controller. Known faults in 1.0.x are listed in the Keel README." "$PUB" \
    && git push origin v1.0.2 \
    && gh release create v1.0.2 --verify-tag --title "1.0.2" \
         --notes "No change to the controller. The Keel README now lists two known faults in 1.0.x. See CHANGELOG.md."
else
  echo "Nothing tagged: PUB is not set, or main is no longer the commit you pushed in step 1."
fi
# (If gh is not signed in, make the same release on the Releases page.)

# 4. Publish from a clean checkout of the tag, in this order.
#    Tokens are read in place from the master key home. Never paste one, never put one on a
#    command line, never write one to disk.
git switch --detach v1.0.2
git status --short                          # prints nothing
git merge-base --is-ancestor HEAD origin/main && echo "this commit is on main, where CI ran"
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
