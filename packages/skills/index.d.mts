export type SkillName = "mixel-router" | "mixel-quality-bar" | "mixel-game-feel" | "mixel-depth" | "mixel-audio" | "mixel-verification" | "mixel-sdk" | "mixel-remix";
export interface SkillFile { path: string; sha256: string }
export interface CraftSkill { name: SkillName; description: string; files: SkillFile[] }
export interface SkillManifest { schemaVersion: 1; name: "@mixel/skills"; version: "1.4.0"; skills: CraftSkill[] }
export declare const packageRoot: string;
export declare function verifyManifest(root?: string): Promise<SkillManifest>;
