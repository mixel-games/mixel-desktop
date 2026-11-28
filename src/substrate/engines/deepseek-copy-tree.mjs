import { execFile } from "node:child_process";
import { cp, lstat, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const SCAN_WIDTH = 24;

async function inventoryDirectory(root, relative, excludeRoot, entries, next) {
  const children = await readdir(path.join(root, relative), { withFileTypes: true });
  await Promise.all(
    children.map(async (entry) => {
      const name = path.join(relative, entry.name);
      const file = path.join(root, name);
      const stat = await lstat(file);
      if (stat.isSymbolicLink() || (!stat.isDirectory() && (!stat.isFile() || stat.nlink !== 1))) {
        throw new Error("DeepSeek runtime copy requires private, physical files: " + name);
      }
      if (name === excludeRoot) {
        if (!stat.isDirectory()) throw new Error("Expected an excluded package directory: " + name);
        return;
      }
      entries.set(name, stat.isDirectory() ? -1 : stat.size);
      if (stat.isDirectory()) next.push(name);
    }),
  );
}

/** Check file types and hard links, and remember exact relative paths/sizes (including empty folders). */
async function inventory(root, excludeRoot) {
  const entries = new Map();
  let directories = [""];
  while (directories.length) {
    const next = [];
    for (let start = 0; start < directories.length; start += SCAN_WIDTH) {
      await Promise.all(
        directories.slice(start, start + SCAN_WIDTH).map(async (relative) => {
          await inventoryDirectory(root, relative, excludeRoot, entries, next);
        }),
      );
    }
    directories = next;
  }
  return entries;
}

function inside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep));
}

async function copyWindowsTree(from, to, excludeRoot) {
  const robocopy = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "robocopy.exe");
  const args = [
    from,
    to,
    "/E",
    "/COPY:DAT",
    "/DCOPY:DAT",
    "/MT:16",
    "/XJ",
    "/SL",
    "/R:1",
    "/W:1",
    "/NFL",
    "/NDL",
    "/NJH",
    "/NJS",
    "/NP",
  ];
  if (excludeRoot) args.push("/XD", path.join(from, excludeRoot));
  try {
    await exec(robocopy, args, { windowsHide: true, maxBuffer: 256 * 1024 });
  } catch (error) {
    // In a newly created target: 0 is empty, 1 copied files. Extras, mismatches and failures all fail closed.
    if (error.code !== 1)
      throw new Error("Windows runtime copy failed (robocopy exit " + String(error.code) + ").", { cause: error });
  }
}

/** A physical tree in a brand-new sibling or unrelated directory. Never mirror, purge or inherit source ACLs. */
export async function copyDeepSeekTree(source, destination, { assertPhysical, excludeRoot } = {}) {
  if (typeof assertPhysical !== "function") throw new Error("A physical path verifier is required.");
  const from = path.resolve(source),
    to = path.resolve(destination);
  if (inside(from, to) || inside(to, from) || path.parse(from).root === from || path.parse(to).root === to)
    throw new Error("Runtime source and destination must be distinct package directories.");
  if (excludeRoot !== undefined && !/^[a-z0-9][a-z0-9._-]*$/i.test(excludeRoot))
    throw new Error("Invalid runtime package exclusion.");
  await Promise.all([assertPhysical(from, true), assertPhysical(path.dirname(to), false)]);
  if (!(await lstat(from)).isDirectory()) throw new Error("Expected a source package directory.");
  // Exclusive creation prevents sharing a target with an earlier build or a caller's pre-existing files.
  await mkdir(to);
  const expected = await inventory(from, excludeRoot);
  if (process.platform === "win32") {
    await copyWindowsTree(from, to, excludeRoot);
  } else {
    await cp(from, to, {
      recursive: true,
      force: false,
      errorOnExist: true,
      filter: (file) => !excludeRoot || path.relative(from, file) !== excludeRoot,
    });
  }
  await Promise.all([assertPhysical(from, true), assertPhysical(to, true)]);
  const copied = await inventory(to);
  if (copied.size !== expected.size || [...expected].some(([file, size]) => copied.get(file) !== size))
    throw new Error("Staged runtime differs from its source file/size inventory.");
}
