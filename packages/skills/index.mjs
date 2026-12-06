import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const packageRoot = path.dirname(fileURLToPath(import.meta.url));
const libraryPrefix = "skills/mixel-router/library/";
// Review the generated catalog before advancing this pin. Its source digest covers
// names and bytes of every bundled upstream document, tool, template and notice.
const catalogSHA256 = "18ad8e3628484bec00e3b5e5b7bcc9b7172c9a71354c723d7305af8abbc8d1d1";
const skillNames = [
  "mixel-router", "mixel-quality-bar", "mixel-game-feel", "mixel-depth",
  "mixel-audio", "mixel-verification", "mixel-sdk", "mixel-remix",
];

function check(condition, detail) {
  if (!condition) throw new Error("Invalid Mixel skill pack: " + detail);
}

function exactKeys(object, keys) {
  return object !== null && typeof object === "object" && !Array.isArray(object) &&
    Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));
}

async function listFiles(root, relative) {
  const directory = path.join(root, relative);
  check((await lstat(directory)).isDirectory(), relative);
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = relative + "/" + entry.name;
    if (entry.isDirectory()) files.push(...await listFiles(root, name));
    else {
      check(entry.isFile(), "expected a regular file under " + relative);
      files.push(name);
    }
  }
  return files.sort();
}

/** Verify against the published v1 schema, then bind every installable byte to its digest. */
export async function verifyManifest(root = packageRoot) {
  const file = path.join(root, "manifest.json");
  check((await lstat(file)).isFile(), "expected regular manifest.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  check(exactKeys(manifest, ["schemaVersion", "name", "version", "skills"]), "manifest fields");
  check(manifest.schemaVersion === 1 && manifest.name === "@mixel/skills" && manifest.version === "1.4.0", "version");
  check(Array.isArray(manifest.skills) && manifest.skills.length === skillNames.length, "skill count");
  const onDisk = new Set(await listFiles(root, "skills"));
  const catalogFile = path.join(root, "catalog.json");
  check((await lstat(catalogFile)).isFile(), "expected regular catalog.json");
  const catalogData = await readFile(catalogFile);
  check(createHash("sha256").update(catalogData).digest("hex") === catalogSHA256, "catalog digest");
  const catalog = JSON.parse(catalogData.toString("utf8"));
  const sourceFiles = [];
  const names = new Set();
  for (const skill of manifest.skills) {
    check(exactKeys(skill, ["name", "description", "files"]), "skill fields");
    check(skillNames.includes(skill.name) && !names.has(skill.name), "unknown or repeated name");
    check(typeof skill.description === "string" && skill.description.trim() && skill.description.length <= 1024, "description");
    check(Array.isArray(skill.files) && skill.files.length, "empty skill");
    names.add(skill.name);
    const prefix = "skills/" + skill.name + "/";
    let hasInstructions = false;
    for (const entry of skill.files) {
      check(exactKeys(entry, ["path", "sha256"]) && typeof entry.path === "string" &&
        typeof entry.sha256 === "string" && /^[a-f0-9]{64}$/.test(entry.sha256), "invalid file record");
      const isLibrary = entry.path.startsWith(libraryPrefix);
      const validPath = isLibrary
        ? /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(entry.path.slice(libraryPrefix.length))
        : entry.path === "skills/mixel-router/LICENSE" ||
          /^(SKILL\.md|helpers\/[a-z-]+\.(js|mjs)|references\/[a-z-]+\.md)$/.test(entry.path.slice(prefix.length));
      check(entry.path.startsWith(prefix) && validPath, "invalid skill path");
      check(onDisk.delete(entry.path), "missing or duplicate file " + entry.path);
      const data = await readFile(path.join(root, entry.path));
      check(createHash("sha256").update(data).digest("hex") === entry.sha256, "digest of " + entry.path);
      if (isLibrary) sourceFiles.push(entry.path.slice(libraryPrefix.length) + "\0" + entry.sha256 + "\n");
      if (entry.path === prefix + "SKILL.md") {
        const header = "---\nname: " + skill.name + "\ndescription: " + skill.description + "\n---\n";
        check(data.toString("utf8").startsWith(header), "frontmatter of " + entry.path);
        hasInstructions = true;
      }
    }
    check(hasInstructions, "missing SKILL.md");
  }
  check(onDisk.size === 0, "unlisted skill files");
  check(sourceFiles.length === catalog.source.fileCount &&
    createHash("sha256").update(sourceFiles.sort().join("")).digest("hex") === catalog.source.sha256,
    "pinned upstream source tree");
  return manifest;
}
