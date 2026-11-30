import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { packageRoot, verifyManifest } from "../vendor/mixel-skills/index.mjs";

/** Include the verified offline distribution in native-readable, unpacked resources. */
export async function stageMixelCraftPack(target) {
  const release = await verifyManifest();
  const metadata = ["LICENSE", "catalog.json", "manifest.json", "manifest.schema.json"];
  for (const name of [...metadata, ...release.skills.flatMap(skill => skill.files.map(file => file.path))]) {
    const dest = path.join(target, name);
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(path.join(packageRoot, name), dest);
  }
  await verifyManifest(target);
}
