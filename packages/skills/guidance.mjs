export { remixSkillMarkdown, legacyRemixSkillMarkdown } from "./remix.generated.mjs";

/** Short directives shared by the installed skills and the hosted workshop prompt. */
export const craftGuidance = Object.freeze({
  "mixel-quality-bar": "Give the opening screen a legible objective, an intentional start control and a visible response to the first meaningful input. Have an independent observer enter, play and restart the candidate. Record each tested action and leave unobserved behavior unverified.",
  "mixel-game-feel": "Acknowledge accepted input immediately, telegraph the committed action and show the consequence at contact. Keep hitstop bounded, preserve buffered input once, and offer a stationary feedback cue when motion is reduced.",
  "mixel-audio": "Unlock sound from the player's first deliberate gesture. Route action cues through a mute-aware master gain. Provide a synthesized fallback for missing sounds and a visible equivalent for each essential audio cue.",
  "mixel-sdk": "Keep the game playable with or without the host. Use the optional v1 bridge for public Orb-Bot identity, declared run boards and read-only Pin state. Keep credentials, private saves and financial entitlements outside the game payload."
});
