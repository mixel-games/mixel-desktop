import { createStore } from "zustand/vanilla";
import { safeStorage, storageKeyFor, type KeyValueStorage } from "../storage.ts";

/** A draft with words put back in front of it; a draft that already says them is replaced. */
function withPutBack(draft: string | undefined, text: string): string {
  const kept = draft?.trim() ?? "";
  return kept && kept !== text.trim() ? `${text}\n\n${kept}` : text;
}

/** Each edit is saved before the app can quit, including an empty draft after sending. */
export function createThreadDrafts(storage: KeyValueStorage = safeStorage()) {
  const values = createStore<Record<string, string | undefined>>(() => ({}));
  const read = (id: string, state = values.getState()) =>
    state[id] ?? storage.getItem(storageKeyFor.threadDraft(id)) ?? "";
  const write = (id: string, text: string) => {
    const key = storageKeyFor.threadDraft(id);
    if (text) storage.setItem(key, text);
    else storage.removeItem(key);
    values.setState({ [id]: text });
  };
  return { values, read, write, putBack: (id: string, text: string) => write(id, withPutBack(read(id), text)) };
}
