export const mixelTemplates = [
  { id: "remix-tide", name: "Remix · Tide Courier" },
  { id: "world-postcard", name: "Mixel World · Coastal Passport" },
  { id: "party-board", name: "Party · Two-player Tic-Tac-Toe" },
] as const;

export type MixelTemplateId = (typeof mixelTemplates)[number]["id"];

export function isMixelTemplate(value: unknown): value is MixelTemplateId {
  return mixelTemplates.some(template => template.id === value);
}
