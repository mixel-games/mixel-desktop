import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { lstat, mkdir, mkdtemp, open, readdir, realpath, rename, rm, rmdir, unlink } from "node:fs/promises";
import path from "node:path";
import { Transform, Writable } from "node:stream";
import { StringDecoder } from "node:string_decoder";
import { pipeline } from "node:stream/promises";
import { createZstdDecompress } from "node:zlib";
import { assertDeepSeekPhysicalPath } from "./deepseek-runtime-cache.mjs";

// This is the canonical root log emitted by the pinned SDK profile. Never archive profile code,
// plugin settings, credential files, scratch files, other sessions or model-created symlinks.
const LOG = "session.v4.jsonl.zstd";
const ID = /^session-[0-9a-f]{32}$/;
const REVISION = /^[0-9]{12}$/;
const absent = (error) => error?.code === "ENOENT";
const revisionName = (number) => String(number).padStart(12, "0");
const invalidBookmark = () =>
  new Error("This DeepSeek session cannot be restored. Start a new session in the same game project.");

// The profile's readable Windows/POSIX project-key format (UTF-16 units, including surrogate pairs).
export function deepSeekProjectDirectory(cwd) {
  const slug =
    cwd
      .replace(/[\\/:]+/g, "-")
      .replace(/[^A-Za-z0-9._-]/g, (unit) => "~" + unit.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"))
      .replace(/^-+/, "") || "root";
  return "--" + slug.slice(0, 251) + "--";
}

async function revisions(archive) {
  const entries = await readdir(archive, { withFileTypes: true }).catch((error) => {
    if (!absent(error)) throw error;
    return [];
  });
  return entries
    .filter((entry) => REVISION.test(entry.name) && entry.isDirectory())
    .map((entry) => Number(entry.name))
    .sort((a, b) => a - b);
}

async function samePhysicalPath(file) {
  await assertDeepSeekPhysicalPath(file, false);
  if (path.relative(path.resolve(file), await realpath(file)) !== "")
    throw new Error("Linked DeepSeek session paths are refused.");
}

const preparingRoots = new Map();

/** SRT protects existing directories as directories. An absent deny path would become a zero-byte file. */
export function prepareDeepSeekVaultRoot(dir) {
  const root = path.resolve(dir);
  let preparing = preparingRoots.get(root);
  if (!preparing) {
    preparing = ensureVaultRoot(root).finally(() => preparingRoots.delete(root));
    preparingRoots.set(root, preparing);
  }
  return preparing;
}

async function ensureVaultRoot(root) {
  if (path.parse(root).root === root) throw new Error("A dedicated DeepSeek session directory is required.");
  const existing = await lstat(root, { bigint: true }).catch((error) => {
    if (!absent(error)) throw error;
    return null;
  });
  if (existing?.isDirectory()) {
    await samePhysicalPath(root);
    return;
  }
  await assertDeepSeekPhysicalPath(root, false);
  await mkdir(path.dirname(root), { recursive: true });
  await samePhysicalPath(path.dirname(root));
  if (existing) {
    // Only the dedicated desktop location previously given to srt-win as a missing deny path can be migrated.
    if (path.basename(root) !== "dsh-sessions" || !existing.isFile() || existing.nlink !== 1n || existing.size !== 0n)
      throw new Error("DeepSeek's private session directory is occupied by an existing file.");
    await samePhysicalPath(root);
    const backup = root + ".srt-placeholder-" + randomUUID();
    await rename(root, backup);
    const moved = await lstat(backup, { bigint: true });
    if (
      !moved.isFile() ||
      moved.ino !== existing.ino ||
      moved.dev !== existing.dev ||
      moved.nlink !== 1n ||
      moved.size !== 0n
    )
      throw new Error(
        "DeepSeek's existing session path changed during migration. Its original data was preserved at " + backup,
      );
  }
  await mkdir(root, { recursive: true });
  await samePhysicalPath(root);
  if (!(await lstat(root)).isDirectory()) throw new Error("Could not create DeepSeek's private session directory.");
}

// DSH appends independent Zstandard frames. Electron's Node 24.21 decoder can stop at
// the first frame or reject the next one. Feed the verified standalone Node only bytes on
// stdin. The decoder uses only built-ins, inherits no credentials and needs no file access.
const decodeStream =
  'import { pipeline } from "node:stream/promises"; import { createZstdDecompress } from "node:zlib"; await pipeline(process.stdin, createZstdDecompress(), process.stdout);';

async function validateLog(file, id, cwd, decoderNode) {
  let header = false;
  let tail = "";
  const decoder = new StringDecoder("utf8");
  const check = (line) => {
    if (!line.trim()) return;
    const row = JSON.parse(line);
    if (!header) {
      if (
        row.type !== "session" ||
        row.version !== 4 ||
        row.id !== id ||
        typeof row.cwd !== "string" ||
        path.relative(cwd, row.cwd) !== ""
      )
        throw invalidBookmark();
      header = true;
    }
  };
  const records = new Writable({
    write(chunk, _, next) {
      try {
        const lines = (tail + decoder.write(chunk)).split("\n");
        tail = lines.pop();
        for (const line of lines) check(line);
        next();
      } catch (error) {
        next(error);
      }
    },
    final(next) {
      try {
        check(tail + decoder.end());
        next();
      } catch (error) {
        next(error);
      }
    },
  });
  if (decoderNode) {
    const decoder = spawn(decoderNode, ["--permission", "--input-type=module", "--eval", decodeStream], {
      cwd: path.dirname(decoderNode),
      env: { SystemRoot: process.env.SystemRoot },
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    const closed = new Promise((resolve, reject) => {
      decoder.once("error", reject);
      decoder.once("close", (code) => (code === 0 ? resolve() : reject(invalidBookmark())));
    });
    try {
      await Promise.all([closed, pipeline(createReadStream(file), decoder.stdin), pipeline(decoder.stdout, records)]);
    } finally {
      decoder.kill();
      await closed.catch(() => {});
    }
  } else {
    await pipeline(createReadStream(file), createZstdDecompress(), records);
  }
  if (!header) throw invalidBookmark();
}

// Open once, compare file identities and read through that handle. The root writer has exited
// before saving. Validate the copied compressed stream before publishing it or admitting a resume.
async function copyLog(source, dest, id, cwd, decoderNode) {
  await samePhysicalPath(source);
  const stat = await lstat(source, { bigint: true });
  if (!stat.isFile() || stat.nlink !== 1n) throw new Error("DeepSeek session logs must be physical files.");
  const handle = await open(source, "r");
  try {
    const opened = await handle.stat({ bigint: true });
    if (opened.dev !== stat.dev || opened.ino !== stat.ino || opened.nlink !== 1n) throw invalidBookmark();
    await samePhysicalPath(source);
    const hash = createHash("sha256");
    await pipeline(
      handle.createReadStream({ autoClose: false }),
      new Transform({
        transform(bytes, _, next) {
          hash.update(bytes);
          next(null, bytes);
        },
      }),
      createWriteStream(dest, { flags: "wx", mode: 0o600 }),
    );
    const after = await handle.stat({ bigint: true });
    if (after.size !== opened.size || after.mtimeNs !== opened.mtimeNs || after.nlink !== 1n) throw invalidBookmark();
    await validateLog(dest, id, cwd, decoderNode);
    return hash.digest("hex");
  } finally {
    await handle.close();
  }
}

async function digestFile(file) {
  const h = createHash("sha256");
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return h.digest("hex");
}

async function publishRevision(archive, temp, revision, hash) {
  if (!REVISION.test(revisionName(revision))) throw new Error("DeepSeek snapshot revision limit reached.");
  const next = path.join(archive, revisionName(revision));
  // Renaming a populated directory onto another populated directory cannot replace the winner
  // on Windows or POSIX. A crashed copy remains invisible under .incoming-*.
  try {
    await rename(temp, next);
  } catch (error) {
    if (
      !["EEXIST", "ENOTEMPTY", "EPERM"].includes(error.code) ||
      (await digestFile(path.join(next, LOG)).catch(() => null)) !== hash
    )
      throw error;
  }
}

async function pruneRevisions(archive, newest) {
  // Only remove the known log in a plain revision. The latest two versions remain recoverable.
  for (const old of (await revisions(archive)).filter((number) => number < newest - 1)) {
    const directory = path.join(archive, revisionName(old));
    await samePhysicalPath(directory);
    await unlink(path.join(directory, LOG))
      .then(() => rmdir(directory))
      .catch(() => {});
  }
}

/** A task receives only its current game and one randomly named temporary home. Its durable vault is never granted. */
/** @typedef {{ revision: number, hash: string }} PublishedLog */
/** @typedef {{ copyTo: (id: string, dest: string) => Promise<string>, published: Promise<PublishedLog | undefined> }} ClosedTurn */
/** @param {{ liveRoot: string, projectVault: string, cwd: string, resume?: string, decoderNode?: string, preceding?: ClosedTurn }} options */
export async function openDeepSeekTaskHome({ liveRoot, projectVault, cwd, resume, decoderNode, preceding }) {
  if (resume && !ID.test(resume)) throw invalidBookmark();
  const existingRoot = await lstat(liveRoot).catch((error) => {
    if (!absent(error)) throw error;
    return null;
  });
  if (!existingRoot) {
    await assertDeepSeekPhysicalPath(liveRoot, false);
    await mkdir(liveRoot, { recursive: true });
  }
  await samePhysicalPath(liveRoot);
  if (existingRoot && !existingRoot.isDirectory()) throw new Error("Expected a physical DeepSeek task directory.");
  const home = await mkdtemp(path.join(liveRoot, randomUUID() + "-"));
  const clean = () => rm(home, { recursive: true, force: true });
  const project = deepSeekProjectDirectory(cwd);
  const archiveFor = (id) => path.join(projectVault, "native-v1", id);
  const active = (id) => path.join(home, "sessions", project, id);
  let base = 0,
    priorDigest;
  try {
    if (resume && preceding) {
      // The writer has exited. Validate a separate copy while the old turn publishes the same bytes.
      await mkdir(active(resume), { recursive: true });
      priorDigest = await preceding.copyTo(resume, path.join(active(resume), LOG));
    } else if (resume) {
      const archive = archiveFor(resume);
      await Promise.all([samePhysicalPath(projectVault), assertDeepSeekPhysicalPath(archive, false)]);
      base = (await revisions(archive)).at(-1) ?? 0;
      const previous = base
        ? path.join(archive, revisionName(base), LOG)
        : path.join(projectVault, "sessions", project, resume, LOG); // existing first-preview bookmark
      await mkdir(active(resume), { recursive: true });
      priorDigest = await copyLog(previous, path.join(active(resume), LOG), resume, cwd, decoderNode);
    }
  } catch (error) {
    await clean();
    throw absent(error) ? invalidBookmark() : error;
  }
  return {
    home,
    clean,
    async copyClosedLog(id, dest) {
      if (!ID.test(id) || (resume && resume !== id)) throw invalidBookmark();
      return copyLog(path.join(active(id), LOG), dest, id, cwd, decoderNode);
    },
    async acceptPublication() {
      if (!preceding) return true;
      const saved = await preceding.published;
      if (!saved || saved.hash !== priorDigest) return false;
      base = saved.revision;
      return true;
    },
    async current() {
      if (!resume || !base) return false;
      const archive = archiveFor(resume);
      const previous = path.join(archive, revisionName(base), LOG);
      await samePhysicalPath(previous);
      const stat = await lstat(previous);
      return (
        stat.isFile() &&
        stat.nlink === 1 &&
        priorDigest === (await digestFile(previous)) &&
        (await revisions(archive)).at(-1) === base
      );
    },
    async save(id) {
      if (!ID.test(id) || (resume && resume !== id)) throw invalidBookmark();
      const archive = archiveFor(id);
      await assertDeepSeekPhysicalPath(archive, false);
      await mkdir(archive, { recursive: true });
      await samePhysicalPath(archive);
      // Windows mkdtemp rejects long profile paths even when mkdir supports them.
      const temp = path.join(archive, ".incoming-" + randomUUID());
      await mkdir(temp, {mode: 0o700});
      try {
        const hash = await copyLog(path.join(active(id), LOG), path.join(temp, LOG), id, cwd, decoderNode);
        if (base && hash === priorDigest) return { revision: base, hash }; // a stop with no new durable events
        const current = (await revisions(archive)).at(-1) ?? 0;
        if (current !== base) {
          if (current && (await digestFile(path.join(archive, revisionName(current), LOG))) === hash)
            return { revision: current, hash };
          throw new Error("A newer DeepSeek session snapshot exists. Resume this game again to use it.");
        }
        const revision = base + 1;
        await publishRevision(archive, temp, revision, hash);
        priorDigest = hash;
        base = revision;
        await pruneRevisions(archive, revision);
        return { revision, hash };
      } finally {
        await rm(temp, { recursive: true, force: true });
      }
    },
  };
}
