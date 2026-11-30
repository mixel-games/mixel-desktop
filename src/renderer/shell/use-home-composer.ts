/**
 * Home's composer model: what a new game's chat would open with. Home reads the last model and
 * effort picked in any game chat, every time it opens, and a pick made there is the next game's
 * (`stored-model.ts`); its own key is forgotten so it never keeps a stale pick of its own.
 */
import { useState } from "react";
import { ThreadKind } from "../../shared/event-log.ts";
import { PermissionMode } from "../../shared/permissions.ts";
import { isStudioHarness } from "../../shared/providers.ts";
import { useComposerModel } from "../chat/use-composer-model.ts";
import { parseModelKey } from "../model-key.ts";
import { safeStorage, storageKeyFor, type KeyValueStorage } from "../storage.ts";
import type { EngineDescriptor, ThreadMeta } from "../types.ts";

/** The chat home's composer stands in for: a game chat with no game yet. */
const HOME_CHAT: { id: string; meta: ThreadMeta } = { id: "home", meta: { kind: ThreadKind.Game, project: null } };

/** Home opens on the last game pick, not on one it pinned the last time it was open. */
function forgetHomePick(storage: KeyValueStorage): typeof HOME_CHAT {
  storage.removeItem(storageKeyFor.threadModel(HOME_CHAT.id));
  storage.removeItem(storageKeyFor.threadEffort(HOME_CHAT.id));
  return HOME_CHAT;
}

/** The model, effort and roles home's first message is sent with. */
export function useHomeComposerModel(engines: EngineDescriptor[], onEnginesRefresh: () => void) {
  const [storage] = useState(safeStorage);
  const [thread] = useState(() => forgetHomePick(storage));
  return useComposerModel({ thread, engines, onEnginesRefresh, storage });
}

/** Access for the game this draft will open, scoped to the harness the user picked it for. */
export function useHomeGameAccess(modelKey: string | null) {
  const { engine } = parseModelKey(modelKey);
  const [pick, setPick] = useState<{ engine: string; mode: PermissionMode } | null>(null);
  if (pick && pick.engine !== engine) setPick(null);
  const mode = pick?.engine === engine ? pick.mode : undefined;
  const permissions = isStudioHarness(engine)
    ? {
        engine,
        mode: mode ?? PermissionMode.Auto,
        autoUnavailable: false,
        onMode: (next: PermissionMode) => setPick({ engine, mode: next }),
      }
    : null;
  return { mode, permissions };
}
