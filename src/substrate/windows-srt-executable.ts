import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";

/** Host-only selection of the pinned Windows sandbox broker. */
export const NEWGAMES_SRT_EXECUTABLE = "NEWGAMES_SRT_EXECUTABLE";
/** The reviewed sandbox-runtime 0.0.81 x64 broker, independent of mutable installed files. */
export const SRT_X64_SHA256 = "a8e22bc098ac1146ec9b9151d5f1770c05b897cd1ac588161e1287a248cc9176";
const ATTRIBUTE_TIMEOUT_MS = 10_000;
const ATTRIBUTE_SCRIPT =
  "$ErrorActionPreference='Stop'; $paths=ConvertFrom-Json ([Console]::In.ReadToEnd()); foreach($p in $paths) { if (([IO.File]::GetAttributes($p) -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'SRT path contains a reparse point' } }";
const MESSAGE = {
  Path: "NEWGAMES_SRT_EXECUTABLE must be an unambiguous local absolute file path.",
  File: "NEWGAMES_SRT_EXECUTABLE must be a regular file with no linked or reparse ancestors.",
  Architecture: "NEWGAMES_SRT_EXECUTABLE is reviewed only for sandbox-runtime 0.0.81 on Windows x64.",
  Digest:
    "NEWGAMES_SRT_EXECUTABLE and the bundled broker must both match the pinned sandbox-runtime 0.0.81 x64 SHA-256.",
} as const;

function localFilePath(file: string): boolean {
  if (!/^[a-z]:[\\/]/i.test(file)) return false;
  return file
    .slice(3)
    .split(/[\\/]/)
    .every((part) => {
      const reserved = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part);
      const control = [...part].some((character) => character < " ");
      const ambiguous = !part || control || /[<>:"|?*]/.test(part) || /[. ]$/.test(part);
      return !reserved && !ambiguous;
    });
}

function plainFile(file: string): void {
  const ancestors = [file];
  for (let at = path.win32.dirname(file); ; at = path.win32.dirname(at)) {
    ancestors.push(at);
    if (at === path.win32.dirname(at)) break;
  }
  for (const [index, at] of ancestors.entries()) {
    const stat = lstatSync(at);
    const ordinary = index === 0 ? stat.isFile() : stat.isDirectory();
    if (stat.isSymbolicLink() || !ordinary) throw new Error(MESSAGE.File);
  }
  const real = path.win32.normalize(realpathSync.native(file)).toLowerCase();
  if (real !== path.win32.normalize(file).toLowerCase()) throw new Error(MESSAGE.File);
  // Node exposes symlinks/junctions but not every Windows reparse tag. Query attributes
  // using a static OS-shell script and data on stdin; never execute the broker.
  const systemRoot = process.env.SystemRoot ?? "C:\\Windows";
  execFileSync(
    path.win32.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", ATTRIBUTE_SCRIPT],
    {
      input: JSON.stringify(ancestors),
      encoding: "utf8",
      windowsHide: true,
      timeout: ATTRIBUTE_TIMEOUT_MS,
      env: { SystemRoot: systemRoot, WINDIR: systemRoot },
    },
  );
}

const FILE_CHECKS: SrtExecutableChecks = {
  plainFile,
  sha256: (file) => createHash("sha256").update(readFileSync(file)).digest("hex"),
};

/** File checks are injectable so refusal paths need no executable fixture or system mutation. */
export interface SrtExecutableChecks {
  plainFile(file: string): void;
  sha256(file: string): string;
}

/** Host configuration only; no value comes from a game, worker, plugin or model tool. */
export interface SrtExecutableOptions {
  env?: Record<string, string | undefined>;
  platform?: NodeJS.Platform;
  arch?: string;
  checks?: SrtExecutableChecks;
}

/** Default behavior is retained until the explicit Windows override is supplied. */
export function resolveSrtExecutable(bundled: string, options: SrtExecutableOptions = {}): string {
  if ((options.platform ?? process.platform) !== "win32") return bundled;
  const env = options.env ?? process.env;
  const override = Object.entries(env).find(([name]) => name.toUpperCase() === NEWGAMES_SRT_EXECUTABLE)?.[1];
  if (override === undefined) return bundled;
  if ((options.arch ?? process.arch) !== "x64") throw new Error(MESSAGE.Architecture);
  if (!localFilePath(override)) throw new Error(MESSAGE.Path);
  const checks = options.checks ?? FILE_CHECKS;
  checks.plainFile(override);
  const selectedHash = checks.sha256(override);
  const bundledHash = checks.sha256(bundled);
  if (selectedHash !== SRT_X64_SHA256 || bundledHash !== selectedHash) throw new Error(MESSAGE.Digest);
  return override;
}
