import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import type { DelegateRequest } from "../substrate/engines/types.ts";

interface CraftEntry {
  name: string;
  description: string;
  path: string;
}

/** Keep the model context short and the library outside author-owned game files. */
export function withMixelCraft(request: DelegateRequest, root?: string): DelegateRequest {
  if (!root || request.reviewer || request.compact) return request;
  const router = path.join(root, "skills", "mixel-router", "SKILL.md");
  const note = `For game-development work, read the offline Mixel Skills router at ${JSON.stringify(router)} and follow the matching local reference. Respect this game's engine version, project instructions and the author's scope.`;
  return {
    ...request,
    system: [request.system, note].filter(Boolean).join("\n\n"),
    extraReads: [...new Set([...(request.extraReads ?? []), root])],
  };
}

/** Read the same installed guides that native game assistants can open, only when Skills is visited. */
export async function studioCraftSkills(root: string) {
  const base = await realpath(root);
  const [manifest, catalog] = await Promise.all([
    readFile(path.join(base, "manifest.json"), "utf8").then(JSON.parse),
    readFile(path.join(base, "catalog.json"), "utf8").then(JSON.parse),
  ]);
  const entries: CraftEntry[] = [
    ...manifest.skills.map((skill: { name: string; description: string }) => ({
      name: skill.name, description: skill.description, path: `skills/${skill.name}/SKILL.md`,
    })),
    ...catalog.entries.map((skill: { id: string; group: string; description: string; path: string }) => ({
      name: skill.id, description: `Mixel · ${skill.group} · ${skill.description}`, path: skill.path,
    })),
  ];
  return Promise.all(entries.map(async entry => {
    if (!/^skills\/(?:[a-z0-9-]+\/)+SKILL\.md$/.test(entry.path)) throw Error("Invalid Mixel craft entry");
    const file = path.join(base, entry.path);
    if (await realpath(file) !== file) throw Error("Linked Mixel craft entry");
    return { name: entry.name, description: entry.description, text: await readFile(file, "utf8") };
  }));
}
