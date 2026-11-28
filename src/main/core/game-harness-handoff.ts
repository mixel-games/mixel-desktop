import type { CheckpointPhase } from "../chat-checkpoints.ts";

export type GameHarness = "codex" | "deepseek-harness";
export function gameHarness(engine: string): engine is GameHarness {
  return engine === "deepseek-harness" || engine === "codex";
}

export interface GameBookmark {
  engine: GameHarness;
  project: string;
  cwd: string;
  scope: string | null;
  sessionId: string;
  messageId?: string;
}

export const bookmarkKey = (engine: GameHarness): string =>
  engine === "codex" ? "mixelCodexBookmark" : "mixelDshBookmark";

function bookmark(metadata: Record<string, unknown>, engine: GameHarness): GameBookmark | null {
  const value = metadata[bookmarkKey(engine)] as Partial<GameBookmark> | undefined;
  return value?.engine === engine &&
    typeof value.sessionId === "string" &&
    typeof value.project === "string" &&
    typeof value.cwd === "string"
    ? (value as GameBookmark)
    : null;
}

function describeHandoffChanges(paths: string[] | null, returning: boolean): string {
  if (!paths) return "A complete file comparison is unavailable. Inspect the current working tree before editing.";
  if (!paths.length) return "The checkpoint comparison found no changed game files.";
  const description = [
    returning ? "Changes since your last turn:" : "Changes since the other harness began its last turn:",
  ];
  description.push(...paths.slice(0, 60).map((file) => file.slice(0, 300)));
  if (paths.length > 60) description.push(`… and ${paths.length - 60} more`);
  return description.join("\n");
}

function matchesSession(next: Omit<GameBookmark, "sessionId">, previous: GameBookmark | null, resume: string): boolean {
  return Boolean(
    next.scope &&
      previous?.scope === next.scope &&
      previous.project === next.project &&
      previous.cwd === next.cwd &&
      previous.sessionId === resume,
  );
}

/** The seed chooses a chat session. Only the host can attest its account, runtime and real working directory. */
export async function gameHandoff(
  metadata: Record<string, unknown>,
  next: Omit<GameBookmark, "sessionId">,
  resume: string | undefined,
  changes: (messageId: string, phase: CheckpointPhase) => Promise<string[] | null>,
): Promise<{ notice?: string; invalid?: string; switched: boolean }> {
  const other = next.engine === "codex" ? "deepseek-harness" : "codex";
  const latest = metadata.contractor as Partial<GameBookmark> | undefined;
  const switched = latest?.engine === other;
  const previous = bookmark(metadata, next.engine);
  // Keep pre-Mixel Codex-only chats' normal resume path until a second harness participates.
  const guarded = next.engine === "deepseek-harness" || switched || Boolean(bookmark(metadata, other));
  if (guarded && resume && !matchesSession(next, previous, resume)) {
    return {
      switched,
      invalid: "Cannot resume this native session: its account, runtime, or game folder could not be verified.",
    };
  }
  if (!switched) return { switched };
  const left = bookmark(metadata, other);
  const samePlace = (mark: GameBookmark | null) => mark?.project === next.project && mark.cwd === next.cwd;
  const returning = samePlace(previous) && Boolean(previous?.messageId);
  const latestInProject = samePlace(left) ? left : null;
  const anchor = returning ? previous : latestInProject;
  const phase = returning ? "after" : "before";
  const paths = anchor?.messageId ? await changes(anchor.messageId, phase) : null;
  const files = describeHandoffChanges(paths, returning);
  return {
    switched,
    notice: [
      `Continuing this game after ${other}. The files on disk include the author's and the other harness's work.`,
      "Read the current versions before editing. Preserve unrelated changes and continue from the playable project.",
      files,
    ].join("\n"),
  };
}
