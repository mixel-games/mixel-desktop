/**
 * What each chat keeps while the user moves between chats: the text typed but not sent, and
 * whether a send from it is still in flight. Both are per thread, so switching chats never
 * carries one chat's draft or busy line into another.
 */
import { useState } from "react";
import { useThreadDraft } from "../state/hooks.ts";
import { createThreadDrafts } from "../state/thread-drafts.ts";

export interface ThreadDrafts {
  /** A send from the open chat is in flight. */
  busy: boolean;
  /** The open chat's unsent text. */
  draft: string;
  /** Replace the open chat's unsent text. */
  setDraft(text: string): void;
  /** Mark a chat's send as started or settled. */
  setSending(threadId: string, sending: boolean): void;
  /** Empty a chat's unsent text (its send took it). */
  clearDraft(threadId: string): void;
  /** Words that come back to a chat's composer (a rewound message), before any draft already there. */
  putBack(threadId: string, text: string): void;
}

/** The open chat's draft and in-flight send, kept per thread. */
export function useThreadDrafts(threadId: string | undefined): ThreadDrafts {
  const [pendingByThread, setPendingByThread] = useState<Record<string, boolean>>({});
  const [drafts] = useState(() => createThreadDrafts());
  const draft = useThreadDraft(drafts, threadId);
  return {
    busy: Boolean(threadId && pendingByThread[threadId]),
    draft,
    setDraft: (text) => {
      if (threadId) drafts.write(threadId, text);
    },
    setSending: (id, sending) => setPendingByThread((current) => ({ ...current, [id]: sending })),
    clearDraft: (id) => drafts.write(id, ""),
    putBack: drafts.putBack,
  };
}
