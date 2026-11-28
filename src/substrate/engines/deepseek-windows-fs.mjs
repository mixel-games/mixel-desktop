import { lstat, open, realpath } from "node:fs/promises";
import path from "node:path";

const MAX_TEXT_BYTES = 32 * 1024 * 1024;
const CONTROL_DIR = /^(?:\.git|\.claude|\.codex|\.studio|\.mixel|node_modules)$/i;
const normalize = (text) => text.replaceAll("\r\n", "\n");
const versionOf = (info) => [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(":");

function replacementAclDenied(error) {
  const cause = error?.cause;
  return (
    error?.code === "FS_PERMISSION_DENIED" &&
    cause?.win32Code === 5 &&
    (cause.syscall === "SetFileSecurityW" || cause.syscall === "ReplaceFileW")
  );
}

function decodeText(bytes) {
  if (bytes.includes(0)) throw new Error("The existing file is not UTF-8 text.");
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
}

/** The pinned provider's literal matching and majority line-ending rule. Preserve an existing BOM on edits. */
function editedText(original, edit) {
  const bom = original.startsWith("\uFEFF") ? "\uFEFF" : "";
  const source = original.slice(bom.length);
  const before = normalize(source);
  const find = normalize(edit.oldString);
  if (!find) throw new Error("An edit needs nonempty old text.");
  const parts = before.split(find);
  if (parts.length < 2 || (!edit.replaceAll && parts.length !== 2)) {
    throw new Error("Reread the file and supply a unique literal match.");
  }
  const after = parts.join(normalize(edit.newString));
  const sample = source.slice(0, 4096);
  const crlfCount = sample.split("\r\n").length - 1;
  const lfCount = sample.split("\n").length - 1 - crlfCount;
  return { before, after, bytes: Buffer.from(bom + (crlfCount > lfCount ? after.replaceAll("\n", "\r\n") : after)) };
}

/** Prove ordinary data-write access with the current sandbox token; read only through the checked handle. */
async function currentFile(workspaceRoot, target, expectedVersion) {
  const root = await realpath(workspaceRoot);
  const file = await realpath(target.targetKey);
  const name = path.relative(root, file);
  if (
    !name ||
    path.isAbsolute(name) ||
    name.split(path.sep).some((part) => part === ".." || CONTROL_DIR.test(part) || /[:\x00-\x1f]/.test(part)) ||
    path.relative(file, path.resolve(target.displayPath)) !== ""
  ) {
    throw new Error("Choose an existing ordinary file inside this game project.");
  }
  const handle = await open(file, "r+");
  try {
    const opened = await handle.stat({ bigint: true });
    const named = await lstat(file, { bigint: true });
    if (
      !opened.isFile() ||
      opened.nlink !== 1n ||
      !named.isFile() ||
      versionOf(named) !== versionOf(opened) ||
      versionOf(opened) !== expectedVersion ||
      opened.size > BigInt(MAX_TEXT_BYTES)
    ) {
      throw new Error("The file has changed or is not an ordinary text file. Reread it.");
    }
    const buffer = Buffer.alloc(Number(opened.size) + 1);
    let read = 0;
    while (read < buffer.length) {
      const { bytesRead } = await handle.read(buffer, read, buffer.length - read, read);
      if (!bytesRead) break;
      read += bytesRead;
    }
    if (BigInt(read) !== opened.size || versionOf(await handle.stat({ bigint: true })) !== expectedVersion) {
      throw new Error("The file changed while being read. Reread it.");
    }
    return { file, root, bytes: buffer.subarray(0, read) };
  } finally {
    await handle.close();
  }
}

/** Cordis mounts this subclass as its filesystem service. The native tools keep their policies and observations. */
export function studioFilesystem(SandboxedFileSystem, commit) {
  async function commitExisting(fs, target, expectedVersion, signal, policy, transform) {
    signal?.throwIfAborted();
    const original = await currentFile(policy.workspaceRoot, target, expectedVersion);
    const { before, after, bytes } = transform(decodeText(original.bytes));
    if (bytes.length > MAX_TEXT_BYTES || bytes.includes(0))
      throw new Error("Edited content exceeds the text-file limits.");
    signal?.throwIfAborted();
    await commit({
      file: original.file,
      workspaceRoot: original.root,
      expectedVersion,
      expectedBefore: original.bytes,
      newBytes: bytes,
      signal,
    });
    const changed = await fs.stat(target);
    if (!changed?.version) throw new Error("Could not read the published project file.");
    return { before, after, version: changed.version };
  }

  return class StudioFilesystem extends SandboxedFileSystem {
    async editText(target, edit, expected, signal, policy) {
      try {
        return await super.editText(target, edit, expected, signal, policy);
      } catch (error) {
        if (!replacementAclDenied(error) || policy?.mode !== "workspace-write" || !expected?.version) throw error;
        return commitExisting(this, target, expected.version, signal, policy, (original) => editedText(original, edit));
      }
    }

    async writeText(target, content, expected, signal, policy) {
      try {
        return await super.writeText(target, content, expected, signal, policy);
      } catch (error) {
        if (!replacementAclDenied(error) || policy?.mode !== "workspace-write" || expected?.kind !== "replaceIfVersion")
          throw error;
        const outcome = await commitExisting(this, target, expected.version, signal, policy, (original) => ({
          before: normalize(original.replace(/^\uFEFF/, "")),
          after: normalize(content),
          bytes: Buffer.from(content),
        }));
        return { ...outcome, operation: "update" };
      }
    }
  };
}
