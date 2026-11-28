import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { access, mkdir, open, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { studioFilesystem } from "../../src/substrate/engines/deepseek-windows-fs.mjs";
import { tmpDir } from "../helpers/tmp.ts";

const modules = fileURLToPath(new URL("../../scripts/dsh-windows-x64/node_modules/@deepseek-ai/", import.meta.url));
const entry = (pkg: string) => pathToFileURL(path.join(modules, pkg, "lib/index.js")).href;
const installed = process.platform === "win32" && existsSync(path.join(modules, "dsh-fs-sandbox/lib/index.js"));
const failure = (syscall: string) =>
  Object.assign(new Error("Fixture data access denied"), { code: "EACCES", syscall, win32Code: 5 });

test("only an upstream Windows ACL-copy failure uses a scoped existing-file transaction", {
  skip: !installed,
}, async () => {
  const root = await tmpDir("deepseek-windows-fs");
  const game = path.join(root, "game");
  await mkdir(game);
  const file = path.join(game, "index.html");
  await writeFile(file, "\uFEFF<h1>Garden</h1>\r\n<p>Retry</p>\r\n");
  const { Context } = await import(entry("cordis"));
  const { SandboxedFileSystem } = await import(entry("dsh-fs-sandbox"));
  const context = new Context();
  const policy = { mode: "workspace-write", workspaceRoot: game };
  context.provide("sandboxPolicy", { defaultMode: policy.mode, resolve: () => policy });
  let calls = 0;
  // The transaction primitive has its own Windows tests. Here the seam checks exactly what the real provider requests.
  const providerClass = studioFilesystem(
    SandboxedFileSystem,
    async (request: { file: string; workspaceRoot: string; expectedBefore: Buffer; newBytes: Buffer }) => {
      assert.equal(request.file, file);
      assert.equal(request.workspaceRoot, game);
      const handle = await open(file, "r+");
      try {
        assert.deepEqual(await handle.readFile(), request.expectedBefore);
        await handle.write(request.newBytes, 0, request.newBytes.length, 0);
        await handle.truncate(request.newBytes.length);
      } finally {
        await handle.close();
      }
      calls++;
    },
  );
  const plugin = await context.plugin(providerClass, { cwd: game });
  try {
    const fs = context.get("fs");
    const target = await fs.resolve("index.html", { cwd: game });
    const observed = { version: (await fs.stat(target)).version };
    const edit = { oldString: "Retry", newString: "R to retry", replaceAll: false };
    fs.internals.copyFileDacl = async () => {
      throw failure("SetFileSecurityW");
    };
    const changed = await fs.editText(target, edit, observed, undefined, policy);
    assert.equal(changed.after, "<h1>Garden</h1>\n<p>R to retry</p>\n");
    assert.equal(await readFile(file, "utf8"), "\uFEFF<h1>Garden</h1>\r\n<p>R to retry</p>\r\n");
    await assert.rejects(fs.editText(target, edit, observed, undefined, policy), { code: "FS_STALE_VERSION" });
    const fresh = { kind: "replaceIfVersion", version: (await fs.stat(target)).version };
    await assert.rejects(fs.writeText(target, "denied", fresh, undefined, { ...policy, mode: "read-only" }), {
      code: "FS_SANDBOX_DENIED",
    });
    fs.internals.copyFileDacl = async () => {
      throw failure("open");
    };
    await assert.rejects(fs.writeText(target, "denied", fresh, undefined, policy), { code: "FS_PERMISSION_DENIED" });
    assert.equal(calls, 1);
    fs.internals.copyFileDacl = async () => {};
    fs.internals.replaceFile = async () => {
      throw failure("ReplaceFileW");
    };
    const updated = await fs.writeText(target, "<h1>Retried</h1>", fresh, undefined, policy);
    assert.equal(updated.operation, "update");
    assert.equal(await readFile(file, "utf8"), "<h1>Retried</h1>");
    assert.equal(calls, 2);
  } finally {
    await plugin.dispose();
  }
});

test("the actual SDK loads the Windows filesystem plugin on startup", {
  skip: !installed,
  timeout: 100_000,
}, async () => {
  const root = await tmpDir("deepseek-windows-fs-sdk"),
    home = path.join(root, "home"),
    cwd = path.join(root, "game");
  await Promise.all([mkdir(home), mkdir(cwd)]);
  const sdkEntry = path.join(root, "sdk.mjs"),
    marker = path.join(root, "fs-plugin-loaded");
  await writeFile(
    sdkEntry,
    `export * from ${JSON.stringify(entry("dsh-sdk-client"))}; export const mixelDshVersion="0.2.3-alpha.2";`,
  );
  const cli = path.join(modules, "dsh/lib/bin.js");
  await writeFile(
    path.join(root, "messages-cli.mjs"),
    `process.argv[1]=${JSON.stringify(cli)}; const {runCli}=await import(${JSON.stringify(pathToFileURL(cli).href)}); await runCli();`,
  );
  await writeFile(
    path.join(root, "windows-fs-plugin.mjs"),
    [
      `import { SandboxedFileSystem } from ${JSON.stringify(entry("dsh-fs-sandbox"))};`,
      `import { studioFilesystem } from ${JSON.stringify(new URL("../../src/substrate/engines/deepseek-windows-fs.mjs", import.meta.url).href)};`,
      'import {writeFile} from "node:fs/promises";',
      `await writeFile(${JSON.stringify(marker)}, "loaded");`,
      'export default studioFilesystem(SandboxedFileSystem, () => { throw new Error("state-only check"); });',
    ].join("\n"),
  );
  const helper = fileURLToPath(new URL("../../src/substrate/engines/deepseek-harness-helper.mjs", import.meta.url));
  const child = spawn(process.execPath, [helper], {
    windowsHide: true,
    stdio: "pipe",
    cwd,
    env: {
      SystemRoot: process.env.SystemRoot,
      WINDIR: process.env.WINDIR,
      PATH: process.env.PATH,
      HOME: home,
      USERPROFILE: home,
      LOCALAPPDATA: home,
      APPDATA: home,
      TEMP: root,
      TMP: root,
      TMPDIR: root,
    },
  });
  const done = once(child, "close");
  child.stderr.resume();
  try {
    child.stdin.write(
      JSON.stringify({
        kind: "start",
        messagesCli: true,
        sdkEntry,
        home,
        cwd,
        model: "deepseek-flash",
        token: "local-test-key",
        baseURL: "http://127.0.0.1:1",
        content: "/permission workspace-write",
      }) + "\n",
    );
    const frames = [];
    for await (const line of createInterface({ input: child.stdout })) {
      const frame = JSON.parse(line);
      assert.notEqual(frame.kind, "messages");
      frames.push(frame.kind);
    }
    assert.equal((await done)[0], 0);
    assert.ok(frames.includes("sdk-initialized") && frames.includes("done"));
    await access(marker);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
});
