/** This release is selected by the host, never by a manifest inside the supplied folder. */
import { createHash } from "node:crypto";
import { lstat, open, readdir } from "node:fs/promises";
import path from "node:path";

export const PUBLISHER_ID = "newgames-publish";
export const REVIEW_REFUSAL = "This package does not match the reviewed Mixel Publisher release (0.3.1).";
export const LEGACY_PUBLISHER_VERSION = "0.3.0";
type Review = Record<string, [number, string]>;
const legacy: Review = {
  "README.md": [15905, "9b4c96d711e64a625feb93000b6d8c1cab1e6787883ba02c4e5d7e19a752080e"],
  "THIRD-PARTY-NOTICES.md": [31778, "444189f671998b277a1ed3a1afec92b84866a75eb33d65fa9aa3540389f3da35"],
  "backend.mjs": [1146503, "335346cc151e79b65ba1c8417c59de23ae0cc7eb9e86872f8e81b539714d7712"],
  "build-manifest.json": [2729, "6255d7ac40f5476d69d5db10c17df954eb0cd542e6c6790c5c471bfa7a34f96c"],
  "panel.html": [34632, "2a65bcbfb36e2b12baeefb9096ad8499fe1cfe9afcadc565c55d919d4b23458c"],
  "plugin-sdk/LICENSE": [1068, "93e610b38d0e6b1f81989c13c1421f18461f943c1ca3ea8ca7eecf8327807c1e"],
  "plugin-sdk/index.d.ts": [41716, "e91060e209c0986e8de1edb58be7649f5dd6a96811e024cfbe18b8259d9c0120"],
  "plugin.json": [3308, "861918aea5afb9fdf711fd6b72172a20fb55dbf8f7f035037e846ee36c875554"],
};
const files: Review = {
  ...legacy,
  "README.md": [17001, "120f129608af45da39845fb3352520471e8997f0a158d2a705a04ffe733d185d"],
  "THIRD-PARTY-NOTICES.md": [32882, "ba5e72ae91afe1654757a0a1af47b65d24be01c0cb8b5a2c64472cc9af5dab37"],
  "backend.mjs": [1963790, "1a9f485e8ce70a5d2dd796ec21cff7cbe4d521414defbc49d545e6b64db35b06"],
  "build-manifest.json": [2825, "ed1466af44711b2bc3c2f6361ecfc7c79474537f65f53af3ccc6318f6722f1e6"],
  "panel.html": [35346, "cae359c647ca78288a101c2b353e7d40d066ddc057dc0af848ef068de5ff88d3"],
  "plugin.json": [3298, "fba54ad87be636b3a94e224142f673e400df37ff89afef4e0d050b1c5a1cb5dc"],
};

/** Only eight named files and their one parent may enter the private review or installation copy. */
export function reviewedCopyFilter(root: string): (entry: string) => boolean {
  return (entry) => {
    const rel = path.relative(root, entry).split(path.sep).join("/");
    return rel === "" || rel === "plugin-sdk" || Object.hasOwn(files, rel);
  };
}
async function verifyDirectory(root: string, sub: string, review: Review): Promise<void> {
  const dir = path.join(root, sub);
  if (!(await lstat(dir)).isDirectory()) throw new Error();
  const expected = Object.keys(review)
    .filter((name) => path.posix.dirname(name) === (sub || "."))
    .map((name) => path.posix.basename(name));
  if (!sub) expected.push("plugin-sdk");
  const actual = await readdir(dir);
  if (JSON.stringify(actual.sort()) !== JSON.stringify(expected.sort())) throw new Error();
}
async function verifyFile(file: string, bytes: number, sha: string): Promise<void> {
  const stat = await lstat(file);
  if (!stat.isFile() || stat.size !== bytes) throw new Error();
  const handle = await open(file, "r");
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.size !== bytes || opened.ino !== stat.ino || opened.dev !== stat.dev)
      throw new Error();
    const buffer = Buffer.alloc(bytes);
    for (let pos = 0; pos < bytes; ) {
      const { bytesRead } = await handle.read(buffer, pos, bytes - pos, pos);
      if (!bytesRead) throw new Error();
      pos += bytesRead;
    }
    if ((await handle.stat()).size !== bytes || createHash("sha256").update(buffer).digest("hex") !== sha)
      throw new Error();
  } finally {
    await handle.close();
  }
}
/** Check the complete layout first, then read only fixed-length regular files. */
async function verifyPublisher(root: string, review: Review): Promise<void> {
  try {
    await verifyDirectory(root, "", review);
    await verifyDirectory(root, "plugin-sdk", review);
    for (const [relative, [bytes, sha]] of Object.entries(review))
      await verifyFile(path.join(root, relative), bytes, sha);
  } catch {
    throw new Error(REVIEW_REFUSAL);
  }
}

export const verifyReviewedPublisher = (root: string) => verifyPublisher(root, files);
/** The old package can establish an existing installation for migration only. */
export const verifyLegacyPublisher = (root: string) => verifyPublisher(root, legacy);
