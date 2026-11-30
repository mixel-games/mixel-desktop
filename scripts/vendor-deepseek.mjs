import { createHash } from "node:crypto";
import { access, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  assertDeepSeekPhysicalPath,
  deepSeekTreeDigest,
  prepareDeepSeekDevRuntime,
  verifierNodeName,
  verifyDeepSeekNode,
} from "../src/substrate/engines/deepseek-runtime-cache.mjs";
import { packDesktopReferences } from "./deepseek-desktop-assets.mjs";
import { shareScopedZod } from "./deepseek-scoped-zod.mjs";
import { copyDeepSeekTree } from "../src/substrate/engines/deepseek-copy-tree.mjs";

const version = "0.2.3-alpha.2";
const nodeVersion = "24.22.3";
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function verifyDependencies(source, modules, nodeFile) {
  for (const name of ["@deepseek-ai/dsh", "@deepseek-ai/dsh-sdk-client", "node-win-x64"]) {
    const manifest = JSON.parse(await readFile(path.join(modules, name, "package.json"), "utf8"));
    if (manifest.version !== (name === "node-win-x64" ? nodeVersion : version)) {
      throw new Error("Unexpected DeepSeek runtime dependency version: " + name);
    }
  }
  const nodeSha256 = await verifyDeepSeekNode(nodeFile);
  const lock = await readFile(path.join(source, "package-lock.json"));
  for (const [entry, pkg] of Object.entries(JSON.parse(lock).packages)) {
    if (entry && (pkg.link || !pkg.integrity || !pkg.resolved?.startsWith("https://registry.npmjs.org/")))
      throw new Error("Unexpected runtime dependency source: " + entry);
  }
  return { nodeSha256, lock };
}

/** A stock Node launches the SDK's own child. All three processes must use physical files. */
export async function vendorDeepSeek(root, resources, required, cacheRoot) {
  if (process.platform !== "win32" || process.arch !== "x64") return false;
  const source = path.join(root, "scripts", "dsh-windows-x64");
  const modules = path.join(source, "node_modules");
  const dest = path.join(resources, "deepseek-harness");
  const nodeFile = path.join(modules, "node-win-x64", "bin", "node.exe");
  try {
    await access(nodeFile);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    if (required) throw new Error("Install the pinned Windows runtime with npm run deps:deepseek first.");
    // A reused dist from an earlier build must not advertise an out-of-date runtime.
    await rm(dest, { recursive: true, force: true });
    await rm(path.join(resources, "deepseek-harness.dev.json"), { force: true });
    await rm(path.join(resources, verifierNodeName), { force: true });
    return false;
  }
  const { nodeSha256, lock } = await verifyDependencies(source, modules, nodeFile);
  await mkdir(resources, { recursive: true });
  await assertDeepSeekPhysicalPath(resources, false);
  // The main sandbox grants read access to resources. Only the worker needs the SDK tree.
  const stageRoot = required ? resources : path.dirname(resources);
  await assertDeepSeekPhysicalPath(stageRoot, false);
  // Release builds start with an empty dist. Populate their exclusive final directory directly:
  // Windows may lock a descendant of a 100k-file tree and refuse to rename its parent.
  // The manifest is written last and a failed build discards the incomplete directory.
  let temp;
  if (required) {
    await mkdir(dest);
    temp = dest;
  } else {
    temp = await mkdtemp(path.join(stageRoot, ".deepseek-"));
  }
  let complete = false;
  try {
    await copyDeepSeekTree(modules, path.join(temp, "node_modules"), {
      assertPhysical: assertDeepSeekPhysicalPath,
      excludeRoot: "node-win-x64",
    });
    await shareScopedZod(temp, JSON.parse(lock).packages);
    await packDesktopReferences(temp);
    await copyFile(nodeFile, path.join(temp, "node.exe"));
    await copyFile(path.join(source, "Node-LICENSE.txt"), path.join(temp, "Node-LICENSE.txt"));
    await copyFile(path.join(root, "src/substrate/engines/deepseek-harness-helper.mjs"), path.join(temp, "helper.mjs"));
    await copyFile(
      path.join(root, "src/substrate/engines/deepseek-messages-cli.mjs"),
      path.join(temp, "messages-cli.mjs"),
    );
    await copyFile(path.join(root, "src/substrate/engines/deepseek-windows-fs.mjs"), path.join(temp, "windows-fs.mjs"));
    await copyFile(
      path.join(root, "src/substrate/engines/deepseek-windows-commit.mjs"),
      path.join(temp, "windows-commit.mjs"),
    );
    await writeFile(
      path.join(temp, "windows-fs-plugin.mjs"),
      [
        'import { SandboxedFileSystem } from "@deepseek-ai/dsh-fs-sandbox";',
        'import { studioFilesystem } from "./windows-fs.mjs";',
        'import { commitGameBytes } from "./windows-commit.mjs";',
        "export default studioFilesystem(SandboxedFileSystem, commitGameBytes);",
        "",
      ].join("\n"),
    );
    await writeFile(
      path.join(temp, "sdk.mjs"),
      'export * from "@deepseek-ai/dsh-sdk-client";\n' +
        "export const mixelDshVersion = " +
        JSON.stringify(version) +
        ";\n",
    );
    await writeFile(
      path.join(temp, "versions.json"),
      JSON.stringify(
        {
          harness: version,
          sdk: version,
          node: nodeVersion,
          lockSha256: sha256(lock),
          nodeSha256,
        },
        null,
        2,
      ) + "\n",
    );
    if (required) {
      const main = path.join(path.dirname(resources), "main");
      await mkdir(main, { recursive: true });
      await writeFile(path.join(main, "deepseek-installed.sha256"), await deepSeekTreeDigest(dest));
    } else {
      // The verifier must start without loading any executable from the tree it is about to check.
      await copyFile(nodeFile, path.join(resources, verifierNodeName));
      await prepareDeepSeekDevRuntime(resources, cacheRoot, temp);
      // A reused output folder may still contain an earlier build's full runtime.
      await rm(dest, { recursive: true, force: true });
    }
    complete = true;
    return true;
  } finally {
    if (!required || !complete) await rm(temp, { recursive: true, force: true });
  }
}
