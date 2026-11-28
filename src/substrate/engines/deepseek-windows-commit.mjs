import { lstat } from "node:fs/promises";
import path from "node:path";

// Runs inside the same Windows sandbox as the SDK. Updating one existing NTFS file by
// transaction keeps its identity, owner and ACL. A crash before commit rolls it back.
const MAX_BYTES = 32 * 1024 * 1024;
const FILETIME_EPOCH = 116444736000000000n;
let bindings;

async function native() {
  if (bindings) return bindings;
  const koffi = (await import("koffi")).default;
  const kernel = koffi.load("kernel32.dll");
  const ktm = koffi.load("ktmw32.dll");
  bindings = {
    create: ktm.func(
      "intptr_t __stdcall CreateTransaction(void *, void *, uint32_t, uint32_t, uint32_t, uint32_t, const char16_t *)",
    ),
    commit: ktm.func("int __stdcall CommitTransaction(intptr_t)"),
    rollback: ktm.func("int __stdcall RollbackTransaction(intptr_t)"),
    open: kernel.func(
      "intptr_t __stdcall CreateFileTransactedW(const char16_t *, uint32_t, uint32_t, void *, uint32_t, uint32_t, intptr_t, intptr_t, void *, void *)",
    ),
    info: kernel.func("int __stdcall GetFileInformationByHandle(intptr_t, void *)"),
    finalPath: kernel.func("uint32_t __stdcall GetFinalPathNameByHandleW(intptr_t, void *, uint32_t, uint32_t)"),
    read: kernel.func("int __stdcall ReadFile(intptr_t, void *, uint32_t, _Out_ uint32_t *, void *)"),
    seek: kernel.func("int __stdcall SetFilePointerEx(intptr_t, int64_t, void *, uint32_t)"),
    write: kernel.func("int __stdcall WriteFile(intptr_t, const void *, uint32_t, _Out_ uint32_t *, void *)"),
    end: kernel.func("int __stdcall SetEndOfFile(intptr_t)"),
    close: kernel.func("int __stdcall CloseHandle(intptr_t)"),
    error: kernel.func("uint32_t __stdcall GetLastError()"),
  };
  return bindings;
}

function invalid(handle) {
  return BigInt(handle) === -1n || BigInt(handle) === 0n;
}

function stale() {
  return Object.assign(new Error("The game file changed since it was read. Read it again before editing."), {
    code: "FS_STALE_VERSION",
  });
}

function check(api, ok, operation) {
  if (ok) return;
  const win32Code = api.error();
  if ([32, 33, 6800].includes(win32Code)) throw stale();
  const message = [1, 50, 6805, 6831].includes(win32Code)
    ? "This drive does not support the Windows transactional edit. Open the game on a local NTFS drive."
    : `Windows could not commit this game edit at ${operation} (Win32 ${win32Code}).`;
  throw Object.assign(new Error(message), { code: "FS_IO_ERROR", syscall: operation, win32Code });
}

async function verifyTarget(api, handle, file, expectedVersion, length) {
  // BY_HANDLE_FILE_INFORMATION is 52 bytes on both 32- and 64-bit Windows.
  const info = Buffer.alloc(52);
  check(api, api.info(handle, info), "GetFileInformationByHandle");
  const attrs = info.readUInt32LE(0);
  if (attrs & (0x1 | 0x10 | 0x400) || info.readUInt32LE(40) !== 1) {
    throw new Error("Transactional edits require an ordinary writable game file with a single link.");
  }
  const name = Buffer.alloc(32768 * 2);
  const chars = api.finalPath(handle, name, name.length / 2, 0);
  check(api, chars > 0, "GetFinalPathNameByHandleW");
  if (
    chars >= name.length / 2 ||
    path.relative(path.toNamespacedPath(file), name.toString("utf16le", 0, chars * 2)) !== ""
  ) {
    throw new Error("The physical game file no longer matches the selected path.");
  }
  const current = await lstat(file, { bigint: true });
  const inode = (BigInt(info.readUInt32LE(44)) << 32n) | BigInt(info.readUInt32LE(48));
  const size = (BigInt(info.readUInt32LE(32)) << 32n) | BigInt(info.readUInt32LE(36));
  const modified = (info.readBigUInt64LE(20) - FILETIME_EPOCH) * 100n;
  const version = [current.dev, current.ino, current.size, current.mtimeNs, current.ctimeNs].join(":");
  if (version !== expectedVersion || current.ino !== inode || current.mtimeNs !== modified || size !== BigInt(length))
    throw stale();
}

function validateRequest(file, workspaceRoot, expectedBefore, newBytes) {
  if (process.platform !== "win32" || !path.isAbsolute(file) || !path.isAbsolute(workspaceRoot)) {
    throw new Error("Windows transactional edits require a local game project.");
  }
  const relative = path.relative(workspaceRoot, file);
  if (
    !relative ||
    path.isAbsolute(relative) ||
    relative === ".." ||
    relative.startsWith(".." + path.sep) ||
    relative.includes(":")
  ) {
    throw new Error("The file is outside this game project.");
  }
  if (
    !Buffer.isBuffer(expectedBefore) ||
    !Buffer.isBuffer(newBytes) ||
    Math.max(expectedBefore.length, newBytes.length) > MAX_BYTES
  ) {
    throw new Error("The Windows transactional edit limit is 32 MiB per file.");
  }
}

export async function commitGameBytes({ file, workspaceRoot, expectedVersion, expectedBefore, newBytes, signal }) {
  validateRequest(file, workspaceRoot, expectedBefore, newBytes);
  signal?.throwIfAborted();
  const api = await native();
  const transaction = api.create(null, null, 0, 0, 0, 30000, "Mixel Studio game edit");
  check(api, !invalid(transaction), "CreateTransaction");
  let handle;
  let committed = false;
  try {
    // GENERIC_READ|WRITE, share READ only, OPEN_EXISTING, OPEN_REPARSE_POINT.
    handle = api.open(path.toNamespacedPath(file), 0xc0000000, 1, null, 3, 0x00200000, 0, transaction, null, null);
    check(api, !invalid(handle), "CreateFileTransactedW");
    await verifyTarget(api, handle, file, expectedVersion, expectedBefore.length);
    const old = Buffer.alloc(expectedBefore.length);
    const count = [0];
    if (old.length) check(api, api.read(handle, old, old.length, count, null), "ReadFile");
    if (count[0] !== old.length || !old.equals(expectedBefore)) throw stale();
    check(api, api.seek(handle, 0, null, 0), "SetFilePointerEx");
    if (newBytes.length) {
      check(api, api.write(handle, newBytes, newBytes.length, count, null), "WriteFile");
      if (count[0] !== newBytes.length) throw new Error("Windows could not stage all game file bytes.");
    }
    check(api, api.end(handle), "SetEndOfFile");
    check(api, api.close(handle), "CloseHandle");
    handle = null;
    signal?.throwIfAborted();
    check(api, api.commit(transaction), "CommitTransaction");
    committed = true;
  } finally {
    if (handle != null && !invalid(handle)) api.close(handle);
    if (!committed) api.rollback(transaction);
    api.close(transaction);
  }
}
