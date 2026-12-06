import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { packageRoot, verifyManifest } from "../index.mjs";

const { name, version } = JSON.parse(await readFile(path.join(packageRoot, "package.json"), "utf8"));
// Project installations copy the manifest's files, not the npm package root.
const license = (await readFile(path.join(packageRoot, "LICENSE"), "utf8")).replaceAll("\r\n", "\n");
await writeFile(path.join(packageRoot, "skills/mixel-router/LICENSE"), license);
const skills = [];
for (const skill of (await readdir(path.join(packageRoot, "skills"))).sort()) {
  const base = "skills/" + skill + "/";
  const doc = await readFile(path.join(packageRoot, base + "SKILL.md"), "utf8");
  const description = doc.match(/^description: (.+)$/m)?.[1];
  const files = [];
  for (const child of (await readdir(path.join(packageRoot, base), { recursive: true, withFileTypes: true }))) {
    if (child.isDirectory()) continue;
    if (!child.isFile()) throw Error("Invalid skill resource");
    const source = path.join(child.parentPath ?? child.path, child.name);
    const pathname = path.relative(packageRoot, source).split(path.sep).join("/");
    files.push({path: pathname, sha256: createHash("sha256").update(await readFile(source)).digest("hex")});
  }
  files.sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  skills.push({name: skill, description, files});
}
await writeFile(path.join(packageRoot, "manifest.json"), JSON.stringify({schemaVersion:1, name, version, skills}, null, 2) + "\n");
await verifyManifest();
const remix = await readFile(path.join(packageRoot, "skills/mixel-remix/SKILL.md"), "utf8");
const legacy = await readFile(path.join(packageRoot, "history/mixel-remix-1.1.0.md"), "utf8");
await writeFile(path.join(packageRoot, "remix.generated.mjs"), "export const legacyRemixSkillMarkdown = " + JSON.stringify(legacy) + ";\n" + "export const remixSkillMarkdown = " + JSON.stringify(remix) + ";\n");
