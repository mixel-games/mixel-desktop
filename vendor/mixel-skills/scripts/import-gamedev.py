"""Refresh the offline game-development library from a reviewed local Git object."""

import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import tarfile

PACKAGE = Path(__file__).resolve().parents[1]
LIBRARY = PACKAGE / "skills/mixel-router/library"
REPOSITORY = "https://github.com/gamedev-skills/awesome-gamedev-agent-skills"
REVISION = "93d39af1870675611f2542b4aa417cd42b2314a0"
SOURCES = ("skills", "router", "LICENSE", "NOTICE", "docs/VERSION-SUPPORT.md")


def parse_entry(path, content):
    text = content.decode("utf-8")
    header = re.match(r"^---\nname: ([a-z0-9-]+)\ndescription: >\n((?:  [^\n]*\n)+)---\n", text)
    if not header or header[1] != path.split("/")[2]:
        raise ValueError(f"Review changed skill frontmatter: {path}")
    title = re.search(r"^# (.+)$", text[header.end():], re.MULTILINE)
    if not title:
        raise ValueError(f"Missing title: {path}")
    return {
        "id": header[1],
        "group": path.split("/")[1],
        "title": title[1],
        "description": " ".join(line.strip() for line in header[2].splitlines()),
        "path": f"skills/mixel-router/library/{path}",
    }


def read_library(repo):
    # Read Git blobs rather than the working tree (including on autocrlf checkouts).
    archive = subprocess.check_output(
        ["git", "-c", "core.autocrlf=false", "-c", "core.eol=lf",
         "-c", f"safe.directory={repo.as_posix()}", "-C", str(repo),
         "archive", "--format=tar", REVISION, *SOURCES]
    )
    files = {}
    with tarfile.open(fileobj=io.BytesIO(archive)) as source:
        for item in source:
            if item.isdir():
                continue
            if (not item.isfile() or not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*(/[A-Za-z0-9_][A-Za-z0-9_.-]*)*", item.name)):
                raise ValueError(f"Review unusual archive member: {item.name}")
            # Upstream's repository navigation is replaced by the installed Mixel index.
            if re.fullmatch(r"skills/(?:[^/]+/)?README\.md", item.name):
                continue
            files[item.name] = source.extractfile(item).read()
    return files


def sync(repo, check):
    files = read_library(repo)
    entries = [parse_entry(path, files[path]) for path in sorted(files)
               if re.fullmatch(r"skills/[^/]+/[^/]+/SKILL\.md", path)]
    if len(entries) != 79 or len({entry["id"] for entry in entries}) != len(entries):
        raise ValueError("Review the catalog count or duplicate IDs before changing the pin")
    digest = hashlib.sha256()
    for path, content in sorted(files.items()):
        digest.update((path + "\0" + hashlib.sha256(content).hexdigest() + "\n").encode())
    catalog = {
        "source": {"repository": REPOSITORY, "revision": REVISION, "license": "Apache-2.0",
                   "fileCount": len(files), "sha256": digest.hexdigest()},
        "entries": entries,
    }
    index = [
        "# Game development library / 游戏开发专项", "",
        "Choose the group and open the specialty for your current task. All example programs,",
        "templates and reference pages for that specialty are beside its instructions.",
        "Resolve paths starting with `skills/` in the upstream dispatcher from the installed",
        "`mixel-router/library/` folder. Follow your game's locked engine version and Mixel's",
        "export, sandbox and authorization rules when applying an example.", "",
        "[Engine and task dispatcher](../library/router/SKILL.md) · [Version support](../library/docs/VERSION-SUPPORT.md) · "
        "[Apache license](../library/LICENSE) · [Copyright notice](../library/NOTICE)", "",
    ]
    group = ""
    for entry in entries:
        if group != entry["group"]:
            group = entry["group"]
            index.extend([f"## {group}", ""])
        path = entry["path"].removeprefix("skills/mixel-router/")
        index.append(f"- [{entry['title']}](../{path})")
    expected = {LIBRARY / path: content for path, content in files.items()}
    expected[PACKAGE / "catalog.json"] = (json.dumps(catalog, indent=2, ensure_ascii=False) + "\n").encode()
    expected[LIBRARY.parent / "references/gamedev-catalog.md"] = ("\n".join(index) + "\n").encode()
    extras = [path for path in LIBRARY.rglob("*") if path.is_file() and path not in expected]
    if extras:
        raise ValueError(f"Review obsolete library files before removing them: {extras}")
    for path, content in expected.items():
        if path.is_file() and path.read_bytes() == content:
            continue
        if check:
            raise ValueError(f"Release differs from pinned source: {path}")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
    print(f"{len(entries)} specialties; {len(files)} upstream files; {digest.hexdigest()}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path, help="upstream Git checkout containing the pinned commit")
    parser.add_argument("--check", action="store_true", help="compare without writing")
    args = parser.parse_args()
    sync(args.checkout.resolve(), args.check)
