/**
 * Send feedback, from the bug button at the top of the sidebar: what the dialog hands main. Main
 * posts it, anonymously, to genex.games, where the team reads it in the admin panel
 * (`main/feedback.ts`).
 */

/** Where the person was when they opened Send feedback. */
export const FeedbackScreen = {
  Home: "home",
  Chat: "chat",
  Harness: "harness",
  Plugins: "plugins",
} as const;
export type FeedbackScreen = (typeof FeedbackScreen)[keyof typeof FeedbackScreen];

/** The longest feedback a person can send, in characters. */
export const FEEDBACK_TEXT_MAX_CHARS = 5_000;
export const MIXEL_SUPPORT_EMAIL = "support@auth.mixel.games";
export const MIXEL_SUPPORT_MAILTO = "mailto:" + MIXEL_SUPPORT_EMAIL;
const SUPPORT_DRAFT_PREFIX = MIXEL_SUPPORT_MAILTO + "?subject=Mixel%20Studio&body=";

/** Keep shell mail links short on Windows. Longer reports can be pasted from the clipboard. */
export function supportMailDraft(text: string): string {
  try {
    const draft = SUPPORT_DRAFT_PREFIX + encodeURIComponent(text);
    return draft.length <= 1800 ? draft : MIXEL_SUPPORT_MAILTO;
  } catch {
    return MIXEL_SUPPORT_MAILTO;
  }
}

export function isSupportMailDraft(value: unknown): boolean {
  if (value === MIXEL_SUPPORT_MAILTO) return true;
  if (typeof value !== "string" || value.length > 1800 || !value.startsWith(SUPPORT_DRAFT_PREFIX)) return false;
  try {
    return supportMailDraft(decodeURIComponent(value.slice(SUPPORT_DRAFT_PREFIX.length))) === value;
  } catch {
    return false;
  }
}

/** One report, as the dialog sends it. */
export interface FeedbackDraft {
  text: string;
  screen: FeedbackScreen;
  /** Attach the redacted diagnostics report: versions, provider status and the app's recent log. */
  appLogs: boolean;
  /** The chat whose recent events to attach, or null to attach none. */
  chatId: string | null;
}

const SCREENS: ReadonlySet<string> = new Set(Object.values(FeedbackScreen));

/** Whether `value` names one of the screens a report can come from. */
export const isFeedbackScreen = (value: unknown): value is FeedbackScreen =>
  typeof value === "string" && SCREENS.has(value);
