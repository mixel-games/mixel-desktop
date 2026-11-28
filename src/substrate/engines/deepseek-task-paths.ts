import { createHash } from "node:crypto";
import { userInfo } from "node:os";
import path from "node:path";

/** Like the pinned-runtime cache, this uses the host account's real home, independent of project environment variables. */
export function windowsDeepSeekTaskRoot(profile: string, accountHome = userInfo().homedir): string {
  const identity = path.win32.resolve(profile).toLowerCase();
  const scope = createHash("sha256").update(identity).digest("hex").slice(0, 24);
  return path.win32.join(accountHome, "AppData", "Local", "NewGamesStudio", "Tasks", "DeepSeek", scope);
}

interface TaskPaths {
  cwd: string;
  liveRoot: string;
  privateArea: string;
  readable: readonly string[];
  protectedPaths: readonly string[];
}

/** Grants apply only to the individual task leaf. Preserve every explicit host deny. */
export function assertDeepSeekTaskPaths(
  { cwd, liveRoot, privateArea, readable, protectedPaths }: TaskPaths,
  paths: Pick<typeof path, "relative" | "isAbsolute" | "sep"> = path,
): void {
  const inside = (parent: string, child: string): boolean => {
    const rel = paths.relative(parent, child);
    return !rel || (!paths.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + paths.sep));
  };
  if (protectedPaths.some((root) => inside(root, cwd) || inside(root, liveRoot))) {
    throw new Error("Studio's protected folders overlap the DeepSeek working directories.");
  }
  if ([cwd, ...readable].some((root) => inside(root, privateArea) || inside(privateArea, root))) {
    throw new Error("DeepSeek's private task area overlaps a project or readable folder.");
  }
}
