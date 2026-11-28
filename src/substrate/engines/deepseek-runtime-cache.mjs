import { markDeepSeekTime } from "./deepseek-timing.mjs";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { copyDeepSeekTree } from "./deepseek-copy-tree.mjs";

// The marker is owned by the specific Electron build. It contains a digest, never an executable path.
const markerName = "deepseek-harness.dev.json";
const powershell = path.win32.join(
  process.env.SystemRoot ?? "C:\\Windows",
  "System32",
  "WindowsPowerShell",
  "v1.0",
  "powershell.exe",
);
const digestPattern = /^[0-9a-f]{64}$/;
const pending = new Map();

// NTFS has reparse tags other than symlinks and junctions. Test the native attribute before
// descending. The cache also refuses a redirected ancestor, including one above the cache root.
const checkAttributes = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
$request = ConvertFrom-Json ([Console]::In.ReadToEnd())
function AssertPlain([string] $p) {
  if (([IO.File]::GetAttributes($p) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'DeepSeek runtime contains a reparse point' }
}
$current = [IO.DirectoryInfo]::new($request.path)
while ($null -ne $current) {
  if ($current.Exists -or [IO.File]::Exists($current.FullName)) { AssertPlain $current.FullName }
  $current = $current.Parent
}
if ($request.tree) {
  $stack = [Collections.Generic.Stack[string]]::new()
  $stack.Push($request.path)
  while ($stack.Count -gt 0) {
    foreach ($entry in [IO.Directory]::EnumerateFileSystemEntries($stack.Pop())) {
      AssertPlain $entry
      if ([IO.Directory]::Exists($entry)) { $stack.Push($entry) }
    }
  }
}
`;

async function assertPhysical(root, tree) {
  if (process.platform !== "win32") return;
  if (!/^[a-z]:[\\/]/i.test(root)) throw new Error("DeepSeek runtime needs a local Windows directory.");
  const child = spawn(powershell, ["-NoProfile", "-NonInteractive", "-Command", checkAttributes], {
    windowsHide: true,
    stdio: ["pipe", "ignore", "pipe"],
  });
  const done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(new Error("DeepSeek runtime path failed its Windows reparse-point check.")),
    );
  });
  child.stderr.resume();
  child.stdin.on("error", () => {});
  // Windows PowerShell 5 uses .NET Framework. Its normal drive paths silently lose files at
  // MAX_PATH; the Win32 extended-length prefix keeps the same attribute checks at every depth.
  child.stdin.end(JSON.stringify({ path: path.toNamespacedPath(path.resolve(root)), tree }));
  await done;
}
export { assertPhysical as assertDeepSeekPhysicalPath };

// The verifier is a separate build asset. Validate its pinned executable before starting it.
export const verifierNodeName = "deepseek-verifier-node.exe";
export async function verifyDeepSeekNode(file) {
  await assertPhysical(file, false);
  const stat = await lstat(file);
  if (!stat.isFile() || stat.nlink !== 1) throw new Error("Expected a private physical DeepSeek Node executable.");
  const hash = createHash("sha256");
  for await (const bytes of createReadStream(file, { highWaterMark: 1024 * 1024 })) hash.update(bytes);
  const digest = hash.digest("hex");
  if (digest !== "86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6")
    throw new Error("The Windows x64 Node binary differs from the locked npm distribution.");
  return digest;
}

/** Hash every physical file by its relative name and bytes. Extra modules count as changes too. */
export async function deepSeekTreeDigest(root) {
  markDeepSeekTime("tree-start");
  await assertPhysical(root, true);
  markDeepSeekTime("attributes-checked");
  const files = [],
    directories = [];
  const walk = async (directory) => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      const relative = path.relative(root, file).split(path.sep).join("/");
      if (entry.isDirectory()) {
        directories.push(relative);
        await walk(file);
      } else if (entry.isFile()) files.push(relative);
      else throw new Error("DeepSeek runtime contains a linked or special file.");
    }
  };
  if (!(await lstat(root)).isDirectory()) throw new Error("DeepSeek runtime needs a directory.");
  await walk(root);
  markDeepSeekTime("tree-enumerated");
  files.sort();
  const hashes = new Array(files.length);
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const index = next++;
      const file = path.join(root, files[index]);
      const stat = await lstat(file);
      if (!stat.isFile() || stat.nlink !== 1)
        throw new Error("DeepSeek runtime files must be private physical copies.");
      const hash = createHash("sha256");
      for await (const chunk of createReadStream(file)) hash.update(chunk);
      hashes[index] = hash.digest("hex");
    }
  };
  await Promise.all(Array.from({ length: Math.min(12, files.length) }, worker));
  const digest = createHash("sha256");
  for (const name of directories.sort()) digest.update("dir\0" + name + "\0");
  for (const [index, name] of files.entries()) digest.update("file\0" + name + "\0" + hashes[index] + "\0");
  markDeepSeekTime("tree-hashed");
  return digest.digest("hex");
}

export function deepSeekCacheRoot() {
  // Use the actual host account; a project's environment cannot redirect the runtime.
  return path.join(os.userInfo().homedir, "AppData", "Local", "NewGamesStudio", "Runtime", "deepseek-harness");
}

async function verify(directory, digest, hashTree = deepSeekTreeDigest) {
  if ((await hashTree(directory)) !== digest) throw new Error("DeepSeek runtime does not match this Studio build.");
  return directory;
}

/** Called at build time. A temporary directory on the destination volume inherits its normal integrity label. */
export async function prepareDeepSeekDevRuntime(
  resources,
  cacheRoot = deepSeekCacheRoot(),
  source = path.join(resources, "deepseek-harness"),
) {
  const digest = await deepSeekTreeDigest(source);
  await assertPhysical(cacheRoot, false);
  await mkdir(cacheRoot, { recursive: true });
  await assertPhysical(cacheRoot, false);
  const cached = path.join(cacheRoot, digest);
  const existing = await lstat(cached).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (!existing) {
    const temp = path.join(cacheRoot, ".install-" + randomUUID());
    try {
      await copyDeepSeekTree(source, temp, { assertPhysical });
      await verify(temp, digest);
      try {
        await rename(temp, cached);
      } catch (error) {
        if (!["EEXIST", "EPERM", "ENOTEMPTY"].includes(error.code)) throw error;
        await verify(cached, digest);
      }
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  } else await verify(cached, digest);
  await writeFile(path.join(resources, markerName), JSON.stringify({ digest }) + "\n");
  return cached;
}

/** A same-account cache may have changed since it was built; verify the whole tree once per app process. */
export async function inspectDeepSeekDevRuntime(
  resources,
  cacheRoot = deepSeekCacheRoot(),
  hashTree = deepSeekTreeDigest,
) {
  const marker = path.join(resources, markerName);
  markDeepSeekTime("marker-start");
  await assertPhysical(marker, false);
  if (!(await lstat(marker)).isFile()) throw new Error("Invalid DeepSeek build marker.");
  const { digest } = JSON.parse(await readFile(marker, "utf8"));
  if (typeof digest !== "string" || !digestPattern.test(digest)) throw new Error("Invalid DeepSeek build digest.");
  const cached = path.join(cacheRoot, digest);
  return {
    deepSeekRuntime: cached,
    deepSeekRuntimeCheck: () => {
      let checking = pending.get(cached);
      if (!checking) {
        checking = verify(cached, digest, hashTree)
          .then((verified) => {
            markDeepSeekTime("runtime-verified");
            return verified;
          })
          .catch((error) => {
            pending.delete(cached);
            throw error;
          });
        pending.set(cached, checking);
      }
      return checking;
    },
  };
}
