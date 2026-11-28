import { deepSeekTreeDigest } from "./deepseek-runtime-cache.mjs";

// Emit a digest only after every path and byte has passed the same checks used by the build.
try {
  process.stdout.write(await deepSeekTreeDigest(process.argv[2]));
} catch {
  process.exitCode = 1;
}
