/** Opt-in cold-turn diagnostics. Callers pass fixed stage names only. */
export function markDeepSeekTime(stage) {
  if (process.env.MIXEL_DSH_TIMING === "1") process.stderr.write(`[mixel-dsh-time] ${Date.now()} ${stage}\n`);
}
