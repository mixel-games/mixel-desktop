import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { findBuiltinTemplate } from "./templates.js";
import type { DesktopGameKind, DesktopHarnessId, DesktopProjectRecord, DesktopSettings } from "./types.js";

const PROJECT_ACCENTS = ["#d8ff3e", "#38bdf8", "#fb923c", "#a78bfa", "#34d399", "#f472b6"];

function pickAccent(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PROJECT_ACCENTS[hash % PROJECT_ACCENTS.length] ?? "#d8ff3e";
}

export function slugifyProjectFolder(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || `mixel-game-${Date.now().toString(36)}`;
}

export function defaultProjectsRootDir(): string {
  return path.join(os.homedir(), "MixelGames");
}

export class DesktopProjectStore {
  private readonly projectsFile: string;
  private readonly settingsFile: string;
  private readonly defaultStudioOrigin: string;
  private readonly toyRuntimeBundlePath: string | null;

  constructor(userDataDir: string, defaultStudioOrigin = "https://mixel.games", toyRuntimeBundlePath?: string | null) {
    this.projectsFile = path.join(userDataDir, "recent-projects.json");
    this.settingsFile = path.join(userDataDir, "desktop-settings.json");
    this.defaultStudioOrigin = defaultStudioOrigin;
    this.toyRuntimeBundlePath = toyRuntimeBundlePath ?? null;
  }

  async getSettings(): Promise<DesktopSettings> {
    const fallback: DesktopSettings = {
      defaultProjectsRoot: defaultProjectsRootDir(),
      preferredHarness: "codex",
      studioOrigin: this.defaultStudioOrigin,
      autoCheckpoint: true,
    };
    try {
      const raw = JSON.parse(await readFile(this.settingsFile, "utf8")) as Partial<DesktopSettings>;
      return {
        defaultProjectsRoot:
          typeof raw.defaultProjectsRoot === "string" && raw.defaultProjectsRoot.trim()
            ? raw.defaultProjectsRoot.trim()
            : fallback.defaultProjectsRoot,
        preferredHarness:
          raw.preferredHarness === "opencode" ||
          raw.preferredHarness === "codex" ||
          raw.preferredHarness === "claude" ||
          raw.preferredHarness === "dsh"
            ? raw.preferredHarness
            : fallback.preferredHarness,
        studioOrigin:
          typeof raw.studioOrigin === "string" && raw.studioOrigin.trim()
            ? raw.studioOrigin.trim()
            : fallback.studioOrigin,
        autoCheckpoint: typeof raw.autoCheckpoint === "boolean" ? raw.autoCheckpoint : true,
      };
    } catch {
      return fallback;
    }
  }

  async saveSettings(patch: Partial<DesktopSettings>): Promise<DesktopSettings> {
    const current = await this.getSettings();
    const next: DesktopSettings = {
      defaultProjectsRoot:
        typeof patch.defaultProjectsRoot === "string" && patch.defaultProjectsRoot.trim()
          ? patch.defaultProjectsRoot.trim()
          : current.defaultProjectsRoot,
      preferredHarness:
        patch.preferredHarness === "opencode" ||
        patch.preferredHarness === "codex" ||
        patch.preferredHarness === "claude" ||
        patch.preferredHarness === "dsh"
          ? patch.preferredHarness
          : current.preferredHarness,
      studioOrigin:
        typeof patch.studioOrigin === "string" && patch.studioOrigin.trim()
          ? patch.studioOrigin.trim()
          : current.studioOrigin,
      autoCheckpoint: typeof patch.autoCheckpoint === "boolean" ? patch.autoCheckpoint : current.autoCheckpoint,
    };
    await mkdir(path.dirname(this.settingsFile), { recursive: true });
    await writeFile(this.settingsFile, JSON.stringify(next, null, 2), "utf8");
    return next;
  }

  async listProjects(): Promise<DesktopProjectRecord[]> {
    try {
      const parsed = JSON.parse(await readFile(this.projectsFile, "utf8")) as unknown;
      if (!Array.isArray(parsed)) return [];
      const existing: DesktopProjectRecord[] = [];
      for (const item of parsed) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Partial<DesktopProjectRecord>;
        if (typeof rec.path !== "string" || !rec.path.trim()) continue;
        const dirExists = await stat(rec.path).then((s) => s.isDirectory()).catch(() => false);
        if (!dirExists) continue;
        const hasTuning = await stat(path.join(rec.path, "tuning.json")).then((s) => s.isFile()).catch(() => false);
        existing.push({
          path: rec.path,
          name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : path.basename(rec.path),
          templateId: typeof rec.templateId === "string" ? rec.templateId : "custom",
          gameKind: rec.gameKind === "web-3d" || rec.gameKind === "party" ? rec.gameKind : "web-2d",
          accent: typeof rec.accent === "string" ? rec.accent : pickAccent(rec.path),
          lastOpenedAt: typeof rec.lastOpenedAt === "string" ? rec.lastOpenedAt : new Date().toISOString(),
          headCommitSha: typeof rec.headCommitSha === "string" ? rec.headCommitSha : null,
          hasTuning,
        });
      }
      return existing.sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt));
    } catch {
      return [];
    }
  }

  async upsertProject(record: {
    path: string;
    name?: string;
    templateId?: string;
    gameKind?: DesktopGameKind;
    accent?: string;
    headCommitSha?: string | null;
  }): Promise<DesktopProjectRecord> {
    const list = await this.listProjects();
    const prev = list.find((p) => p.path.toLowerCase() === record.path.toLowerCase());
    const hasTuning = await stat(path.join(record.path, "tuning.json")).then((s) => s.isFile()).catch(() => false);
    const next: DesktopProjectRecord = {
      path: record.path,
      name: record.name?.trim() || prev?.name || path.basename(record.path),
      templateId: record.templateId || prev?.templateId || "custom",
      gameKind: record.gameKind || prev?.gameKind || "web-2d",
      accent: record.accent || prev?.accent || pickAccent(record.path),
      lastOpenedAt: new Date().toISOString(),
      headCommitSha: record.headCommitSha !== undefined ? record.headCommitSha : (prev?.headCommitSha ?? null),
      hasTuning,
    };
    const filtered = list.filter((p) => p.path.toLowerCase() !== record.path.toLowerCase());
    const updated = [next, ...filtered].slice(0, 32);
    await mkdir(path.dirname(this.projectsFile), { recursive: true });
    await writeFile(this.projectsFile, JSON.stringify(updated, null, 2), "utf8");
    return next;
  }

  async removeProject(dirPath: string): Promise<DesktopProjectRecord[]> {
    const list = await this.listProjects();
    const updated = list.filter((p) => p.path.toLowerCase() !== dirPath.toLowerCase());
    await mkdir(path.dirname(this.projectsFile), { recursive: true });
    await writeFile(this.projectsFile, JSON.stringify(updated, null, 2), "utf8");
    return updated;
  }

  async scaffoldProject(input: {
    name: string;
    templateId?: string;
    parentDir?: string;
    gameKind?: DesktopGameKind;
  }): Promise<{ dirPath: string; name: string; templateId: string; gameKind: DesktopGameKind; accent: string }> {
    const settings = await this.getSettings();
    const baseRoot = input.parentDir?.trim() || settings.defaultProjectsRoot;
    await mkdir(baseRoot, { recursive: true });

    const template = findBuiltinTemplate(input.templateId || "blank-canvas");
    const displayName = input.name.trim() || template.title;
    const baseSlug = slugifyProjectFolder(displayName);
    let candidate = path.join(baseRoot, baseSlug);
    let suffix = 2;
    while (await stat(candidate).then(() => true).catch(() => false)) {
      candidate = path.join(baseRoot, `${baseSlug}-${suffix++}`);
    }
    await mkdir(candidate, { recursive: true });
    await mkdir(path.join(candidate, ".mixel", "assets"), { recursive: true });

    if (template.requiresToyRuntime && this.toyRuntimeBundlePath) {
      const runtimeExists = await stat(this.toyRuntimeBundlePath).then((s) => s.isFile()).catch(() => false);
      if (runtimeExists) {
        await mkdir(path.join(candidate, "vendor"), { recursive: true });
        await copyFile(this.toyRuntimeBundlePath, path.join(candidate, "vendor", "mixel-toy-runtime.js"));
      }
    }

    await writeFile(path.join(candidate, "index.html"), template.indexHtml, "utf8");
    await writeFile(path.join(candidate, "tuning.json"), JSON.stringify(template.tuningJson, null, 2), "utf8");
    await writeFile(
      path.join(candidate, "README.md"),
      `# ${displayName}\n\nCreated with Mixel Studio Desktop v2 (template: \`${template.id}\`).\n`,
      "utf8",
    );

    return {
      dirPath: candidate,
      name: displayName,
      templateId: template.id,
      gameKind: input.gameKind || template.gameKind,
      accent: template.accent,
    };
  }
}

export type { DesktopHarnessId };
