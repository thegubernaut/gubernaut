# Before a release is published: do all five packages say the same version?
#
#   python tools/release_check.py 1.0.4                 # check this checkout
#   python tools/release_check.py 1.0.4 --root DIR      # check another checkout, e.g. a tag
#   python tools/release_check.py --self-test           # show the check failing on a planted fault
#
# Exits 0 only when every place a version is written agrees with the one given. The publish
# workflow runs it before anything is uploaded, so a tag whose packages disagree never reaches
# a registry. Standard library only.
import argparse
import json
import re
import shutil
import sys
import tempfile
from pathlib import Path


def toml_version(text, section="package"):
    """The `version = "..."` line inside one [section] of a TOML file."""
    m = re.search(r"^\[" + re.escape(section) + r"\]\s*$(.*?)(?=^\[|\Z)", text, re.M | re.S)
    if not m:
        return None
    v = re.search(r'^version\s*=\s*"([^"]+)"', m.group(1), re.M)
    return v.group(1) if v else None


def found_versions(root: Path):
    """Every (place, version found) pair. A place that cannot be read yields None, which fails."""
    out = []

    def read(rel):
        p = root / rel
        return p.read_text(encoding="utf-8") if p.is_file() else None

    t = read("packages/python/pyproject.toml")
    out.append(("packages/python/pyproject.toml [project]", t and toml_version(t, "project")))
    t = read("packages/python/gcc_proxy/__init__.py")
    m = t and re.search(r'^__version__\s*=\s*"([^"]+)"', t, re.M)
    out.append(("packages/python/gcc_proxy/__init__.py __version__", m and m.group(1)))

    for pkg in ("core-js", "node"):
        t = read(f"packages/{pkg}/package.json")
        out.append((f"packages/{pkg}/package.json", t and json.loads(t).get("version")))
        t = read(f"packages/{pkg}/package-lock.json")
        lock = t and json.loads(t)
        out.append((f"packages/{pkg}/package-lock.json", lock and lock.get("version")))
        out.append((f"packages/{pkg}/package-lock.json packages['']",
                    lock and lock.get("packages", {}).get("", {}).get("version")))

    t = read("packages/rust/Cargo.toml")
    out.append(("packages/rust/Cargo.toml [package]", t and toml_version(t)))
    t = read("packages/rust-shim/Cargo.toml")
    out.append(("packages/rust-shim/Cargo.toml [package]", t and toml_version(t)))
    dep = t and re.search(r'^gubernaut-core\s*=\s*\{[^}]*version\s*=\s*"([^"]+)"', t, re.M)
    out.append(("packages/rust-shim/Cargo.toml gubernaut-core dependency", dep and dep.group(1)))

    for lock in ("packages/rust/Cargo.lock", "packages/rust-shim/Cargo.lock"):
        t = read(lock)
        m = t and re.search(r'name = "gubernaut-core"\nversion = "([^"]+)"', t)
        out.append((f"{lock} gubernaut-core", m and m.group(1)))

    t = read("tools/verify_published.py")
    for const in ("PY_VER", "CRATE_VER", "SHIM_VER", "CORE_JS_VER", "PLUGIN_VER"):
        # written as:  PY_PKG, PY_VER = "gubernaut-sdk", "1.0.4"
        m = t and re.search(rf'^\w+,\s*{const}\s*=\s*"[^"]*",\s*"([^"]+)"', t, re.M)
        out.append((f"tools/verify_published.py {const}", m and m.group(1)))
    return out


def check(root: Path, version: str) -> list[str]:
    problems = [f"{place}: found {got!r}, expected {version!r}"
                for place, got in found_versions(root) if got != version]
    changelog = (root / "CHANGELOG.md")
    text = changelog.read_text(encoding="utf-8") if changelog.is_file() else ""
    if not re.search(rf"^## \[{re.escape(version)}\]", text, re.M):
        problems.append(f"CHANGELOG.md: no '## [{version}]' heading")
    return problems


def self_test(root: Path) -> int:
    """The check must fail on a planted fault, or it is not checking anything."""
    places = found_versions(root)
    version = places[0][1]
    if not version or check(root, version):
        print("self-test: this checkout does not pass cleanly; fix that first")
        return 1
    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / "repo"
        shutil.copytree(root, copy, ignore=shutil.ignore_patterns(
            ".git", "node_modules", "target", "dist", ".venv", "__pycache__"))
        cargo = copy / "packages/rust-shim/Cargo.toml"
        cargo.write_text(cargo.read_text(encoding="utf-8").replace(
            f'version = "{version}"', 'version = "0.0.0-planted"', 1), encoding="utf-8")
        planted = check(copy, version)
    if not planted:
        print("self-test FAILED: a planted version mismatch passed the check")
        return 1
    print(f"self-test ok: clean checkout passes at {version}; the planted fault is caught:")
    for p in planted:
        print(f"  {p}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("version", nargs="?")
    ap.add_argument("--root", default=Path(__file__).resolve().parent.parent, type=Path)
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test(a.root)
    if not a.version or not re.fullmatch(r"\d+\.\d+\.\d+", a.version):
        print("give a version like 1.0.4")
        return 2
    problems = check(a.root, a.version)
    for p in problems:
        print(f"MISMATCH  {p}")
    if problems:
        print(f"release_check: {len(problems)} place(s) disagree with {a.version}")
        return 1
    print(f"release_check: all five packages, both locks, the verifier and CHANGELOG say {a.version}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
