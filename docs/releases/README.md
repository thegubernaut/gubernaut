# How a release is made

All five packages share one version and are released together, from one tag, by one workflow:
[`.github/workflows/publish.yml`](../../.github/workflows/publish.yml). No registry token is
stored anywhere. Each registry trusts that file, in this repository, through OpenID Connect
("trusted publishing") and hands the job an upload token that lives for minutes.

| Package | Registry | Product |
| --- | --- | --- |
| `gubernaut-core` | crates.io | Keel for Rust |
| `gcc-core` | crates.io | the old name of `gubernaut-core`, a re-export shim |
| `gubernaut-sdk` | PyPI | Tiller |
| `@gubernaut/core` | npm | Keel for JavaScript and TypeScript |
| `@gubernaut/plugin-gcc` | npm | the ElizaOS plugin, a Tiller client |

## The steps

1. **Prepare on a branch.** Move every version, then run
   `python tools/release_check.py X.Y.Z`: it lists every place a version is written that
   disagrees, including both lockfiles of each JavaScript package, both `Cargo.lock` files and
   `tools/verify_published.py`. Add a `## [X.Y.Z]` section to `CHANGELOG.md`. Run the commands
   in [`AGENTS.md`](../../AGENTS.md) and `python tools/claims_check.py`.
2. **Merge to `main`, tag `vX.Y.Z`, push the tag.**
3. **Run the workflow from the tag:** Actions, then publish, then Run workflow, with "Use workflow
   from" set to the tag and the same tag typed in. Running it from the tag makes npm's
   provenance name the exact tagged commit.
4. **The check job** runs `release_check.py --self-test`, which must catch a planted version
   mismatch, and then checks the tag. If any of the five disagree, nothing is uploaded.
5. **The upload job waits for the maintainer.** It runs in the `release` environment, which needs
   the maintainer's approval (Review deployments). Then it publishes in this order: crates.io
   (`gubernaut-core`, then `gcc-core`, because a crate can never be deleted), PyPI, npm. The first
   failure stops the rest.
6. **Verify what the registries serve:** `python tools/verify_published.py` installs each package
   from its registry into a throwaway environment and runs it. It must print
   `ALL PUBLISHED PACKAGES VERIFIED`.
7. **Publish the GitHub release** for the tag, with the notes from `CHANGELOG.md`.

A version a registry already holds is skipped, so a run that failed halfway is finished by
running it again. Nothing in the workflow yanks, unpublishes or overwrites.

## Records

The runbooks below were written for releases made by hand, before the workflow existed. They are
kept as the record of what was checked and why.

- [`PUBLISH_1.0.1.md`](PUBLISH_1.0.1.md)
- [`PUBLISH_1.0.2.md`](PUBLISH_1.0.2.md) and its [addendum](PUBLISH_1.0.2_ADDENDUM.md):
  prepared, never published; its changes ship in 1.0.4
- [`PUBLISH_1.0.3.md`](PUBLISH_1.0.3.md): written before the workflow. 1.0.3 was tagged and
  never published; 1.0.4 carries its changes and was the workflow's first release
