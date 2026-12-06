import type { ToyAvatarRecipe } from "./types";

/** Free open-source default starter (Mixel Neo-Blocky 3.0 Messy Wolf-Cut + Cyber Goggles + Streetwear Harness — zero ugly red beanie!). */
export const STARTER_MINT_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  skinColor: "#f0c7a4",
  hairKind: "wolf-cut",
  hairColor: "#141720",
  hairTipColor: "#22d3ee",
  eyeColor: "#38bdf8",
  expression: "happy",
  headwear: "cyber-goggles",
  headwearColor: "#181d29",
  headwearAccent: "#22d3ee",
  faceAccessory: "none",
  topKind: "street-harness",
  shirtPattern: "zip-fleece",
  topPrimary: "#2b303c",
  topSecondary: "#141822",
  topAccent: "#22d3ee",
  bottomColor: "#141820",
  shoePrimary: "#f8fafc",
  shoeAccent: "#22d3ee",
  backKind: "none",
  backColor: "#22d3ee",
  backGlow: "#22d3ee",
  petKind: "none",
  petColor: "#ffffff",
  trailKind: "none",
  auraKind: "none",
};

/** Hero #1 Flagship Showcase (Messy Jet-Black Wolf-Cut + Reflective Cyber Goggles + Washed Charcoal Harness + Cyan Mini-Wings). */
export const HERO_WOLF_CYBER_RECIPE: ToyAvatarRecipe = {
  ...STARTER_MINT_RECIPE,
  backKind: "cyan-mini-wings",
  backColor: "#22d3ee",
  backGlow: "#38f2dc",
  auraKind: "neon-lime-cyan",
};

/** Hero #1B Free Starter Flagship Cool-Girl (Cyber Cat-Ear Headphones + Black/Rose-Pink Streetwear Harness!). */
export const HERO_CYBER_NEKO_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  headKind: "cyber-neko",
  headFinish: "matte",
  skinColor: "#f5cdb0",
  hairKind: "none",
  hairColor: "#141720",
  hairTipColor: "#f43f5e",
  eyeColor: "#22d3ee",
  expression: "happy",
  headwear: "none",
  headwearColor: "#181d29",
  faceAccessory: "none",
  topKind: "street-harness",
  shirtPattern: "cyber-stripe",
  topPrimary: "#1f2433",
  topSecondary: "#111520",
  topAccent: "#f43f5e",
  bottomColor: "#141822",
  shoePrimary: "#f8fafc",
  shoeAccent: "#f43f5e",
  backKind: "none",
  backColor: "#f43f5e",
  petKind: "none",
  petColor: "#ffffff",
  trailKind: "none",
  auraKind: "cyan-ring",
};

/** Hero #2 Flagship Showcase (OpenGame "Frost"-Inspired Matte Snow-White Horned Axolotl + Slate Streetwear Hoodie). */
export const HERO_FROST_AXOLOTL_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  headKind: "frost-axolotl",
  headFinish: "matte",
  skinColor: "#f1f5f9",
  hairKind: "none",
  hairColor: "#f1f5f9",
  eyeColor: "#38f2dc",
  expression: "cool",
  headwear: "none",
  headwearColor: "#f1f5f9",
  topKind: "street-harness",
  shirtPattern: "zip-fleece",
  topPrimary: "#475569",
  topSecondary: "#1e293b",
  topAccent: "#38f2dc",
  bottomColor: "#141822",
  shoePrimary: "#f8fafc",
  shoeAccent: "#7dd3fc",
  backKind: "none",
  backColor: "#38f2dc",
  petKind: "none",
  petColor: "#ffffff",
  trailKind: "none",
  auraKind: "cyan-ring",
};

/** Hero #3 Flagship Showcase (Tactical Matte Volcanic-Obsidian Street-Shark + Hazard-Orange Y2K Bomber). */
export const HERO_OBSIDIAN_SHARK_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  headKind: "shark-rook",
  headFinish: "matte",
  skinColor: "#141824",
  hairKind: "none",
  hairColor: "#141824",
  eyeColor: "#ff8c1a",
  expression: "cool",
  headwear: "none",
  headwearColor: "#141824",
  topKind: "tech-bomber",
  shirtPattern: "cyber-stripe",
  topPrimary: "#181c26",
  topSecondary: "#f97316",
  topAccent: "#ff8c1a",
  bottomColor: "#10131b",
  shoePrimary: "#181c26",
  shoeAccent: "#f97316",
  backKind: "none",
  backColor: "#f97316",
  petKind: "none",
  petColor: "#ffffff",
  trailKind: "none",
  auraKind: "violet-pulse",
};

/** Hero #4 Flagship Flex Showcase (Silver Wolf-Cut + Floating Galaxy Crown + Cyber Mask + Cosmic Nebula Armor + Glowing Galaxy Crystal Wings!). */
export const HERO_GALAXY_OVERLORD_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  skinColor: "#e6d8e8",
  hairKind: "wolf-cut",
  hairColor: "#e2e8f0",
  hairTipColor: "#c084fc",
  eyeColor: "#38f2dc",
  expression: "cool",
  headwear: "galaxy-crown",
  headwearColor: "#a855f7",
  headwearAccent: "#38f2dc",
  faceAccessory: "cyber-mask",
  faceAccessoryColor: "#141828",
  topKind: "galaxy-armor",
  shirtPattern: "galaxy-nebula",
  topPrimary: "#1e1040",
  topSecondary: "#a855f7",
  topAccent: "#38f2dc",
  bottomColor: "#140b2e",
  shoePrimary: "#2e1065",
  shoeAccent: "#38f2dc",
  backKind: "galaxy-wings",
  backColor: "#a855f7",
  backGlow: "#38f2dc",
  petKind: "none",
  petColor: "#38f2dc",
  trailKind: "stardust",
  auraKind: "violet-pulse",
};

/** Free classic Orb-Bot Street Edition sharing the exact 3.3-head rig. */
export const STARTER_ORBBOT_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "orbbot",
  skinColor: "#dce4ee",
  hairKind: "none",
  hairColor: "#cbd5e1",
  eyeColor: "#38f2dc",
  expression: "cool",
  headwear: "none",
  headwearColor: "#dce4ee",
  topKind: "mech-vest",
  topPrimary: "#262b36",
  topSecondary: "#ff5e3a",
  topAccent: "#38f2dc",
  bottomColor: "#181c24",
  shoePrimary: "#e2e8f0",
  shoeAccent: "#ff5e3a",
  backKind: "jetpack",
  backColor: "#94a3b8",
  backGlow: "#38f2dc",
  petKind: "none",
  petColor: "#38f2dc",
  trailKind: "none",
};

/** Reference showcase recipes matching specs/035-flagship-avatar-commerce/art/dir-a-*.jpg. */
export const SHOWCASE_SNOW_FOX_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  skinColor: "#fad9c8",
  hairKind: "bob",
  hairColor: "#b8d9fa",
  hairTipColor: "#7ab5ee",
  eyeColor: "#4672c9",
  expression: "happy",
  headwear: "fox-hood",
  headwearColor: "#ebd7bc",
  headwearAccent: "#7bdcff",
  topKind: "plush-parka",
  topPrimary: "#e8d2b7",
  topSecondary: "#8bc1e8",
  topAccent: "#77b4e0",
  bottomColor: "#f3cdb8",
  shoePrimary: "#7eb6e0",
  shoeAccent: "#ebd7bc",
  backKind: "crystal-wings",
  backColor: "#9ee5ff",
  backGlow: "#66d8ff",
  petKind: "cloud-ghost",
  petColor: "#ffffff",
  petGlow: "#b8ebff",
  trailKind: "frost",
};

export const SHOWCASE_CRIMSON_BLADE_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  skinColor: "#efc2a0",
  hairKind: "spiky",
  hairColor: "#2e1e1c",
  hairTipColor: "#b8252a",
  eyeColor: "#f28b30",
  expression: "cool",
  headwear: "none",
  headwearColor: "#24262b",
  topKind: "tech-bomber",
  topPrimary: "#26282e",
  topSecondary: "#b81f28",
  topAccent: "#f2b84b",
  bottomColor: "#1f2228",
  shoePrimary: "#23262c",
  shoeAccent: "#d92b35",
  backKind: "greatblade",
  backColor: "#262a33",
  backGlow: "#ff4838",
  petKind: "flame-fox",
  petColor: "#d93526",
  petGlow: "#ffae34",
  trailKind: "ember",
};

export const STARTER_HOLO_CUBE_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  headKind: "cube-holo",
  headFinish: "holo",
  skinColor: "#e8eef8",
  hairKind: "none",
  hairColor: "#cbd5e1",
  eyeColor: "#0f172a",
  expression: "cool",
  headwear: "none",
  headwearColor: "#e8eef8",
  topKind: "hoodie",
  topPrimary: "#e2e8f0",
  topSecondary: "#1e293b",
  topAccent: "#38bdf8",
  bottomColor: "#141820",
  shoePrimary: "#f8fafc",
  shoeAccent: "#38bdf8",
  backKind: "none",
  backColor: "#ffffff",
  petKind: "none",
  petColor: "#ffffff",
  trailKind: "none",
};

export const STARTER_MOSS_FROG_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  headKind: "frog-moss",
  headFinish: "matte",
  skinColor: "#3f7d28",
  hairKind: "none",
  hairColor: "#2f5f1e",
  eyeColor: "#0f172a",
  expression: "happy",
  headwear: "none",
  headwearColor: "#3f7d28",
  topKind: "hoodie",
  topPrimary: "#475569",
  topSecondary: "#1e293b",
  topAccent: "#a3e635",
  bottomColor: "#171c24",
  shoePrimary: "#f1f5f9",
  shoeAccent: "#4ade80",
  backKind: "none",
  backColor: "#ffffff",
  petKind: "none",
  petColor: "#ffffff",
  trailKind: "none",
};

export const STARTER_TV_PIXEL_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "orbbot",
  headKind: "tv-pixel",
  headFinish: "chrome",
  skinColor: "#d6dee8",
  hairKind: "none",
  hairColor: "#cbd5e1",
  eyeColor: "#38f2dc",
  expression: "excited",
  headwear: "none",
  headwearColor: "#d6dee8",
  topKind: "mech-vest",
  topPrimary: "#232938",
  topSecondary: "#f59e0b",
  topAccent: "#38f2dc",
  bottomColor: "#161b26",
  shoePrimary: "#f8fafc",
  shoeAccent: "#f59e0b",
  backKind: "none",
  backColor: "#ffffff",
  petKind: "none",
  petColor: "#ffffff",
  trailKind: "none",
};

export const SHOWCASE_ROOK_SHARK_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  headKind: "shark-rook",
  headFinish: "matte",
  skinColor: "#1e293b",
  hairKind: "none",
  hairColor: "#1e293b",
  eyeColor: "#f8fafc",
  expression: "cool",
  headwear: "none",
  headwearColor: "#1e293b",
  topKind: "hoodie",
  topPrimary: "#334155",
  topSecondary: "#0f172a",
  topAccent: "#38bdf8",
  bottomColor: "#111620",
  shoePrimary: "#e2e8f0",
  shoeAccent: "#1e293b",
  backKind: "none",
  backColor: "#ffffff",
  petKind: "none",
  petColor: "#ffffff",
  trailKind: "none",
};

export const SHOWCASE_PRISM_GEM_RECIPE: ToyAvatarRecipe = {
  version: 2,
  body: "human",
  headKind: "crystal-prism",
  headFinish: "pearl",
  skinColor: "#a855f7",
  hairKind: "none",
  hairColor: "#a855f7",
  eyeColor: "#fef08a",
  expression: "excited",
  headwear: "none",
  headwearColor: "#a855f7",
  topKind: "tech-bomber",
  topPrimary: "#1d1b2e",
  topSecondary: "#9333ea",
  topAccent: "#fde047",
  bottomColor: "#141422",
  shoePrimary: "#f8fafc",
  shoeAccent: "#c084fc",
  backKind: "none",
  backColor: "#ffffff",
  petKind: "none",
  petColor: "#ffffff",
  trailKind: "none",
};

export const FREE_STARTER_PRESETS: Record<string, ToyAvatarRecipe> = {
  "starter-mint": STARTER_MINT_RECIPE,
  "starter-cyber-neko": HERO_CYBER_NEKO_RECIPE,
  "hero-wolf-cyber": HERO_WOLF_CYBER_RECIPE,
  "hero-cyber-neko": HERO_CYBER_NEKO_RECIPE,
  "hero-frost-axolotl": HERO_FROST_AXOLOTL_RECIPE,
  "hero-obsidian-shark": HERO_OBSIDIAN_SHARK_RECIPE,
  "hero-galaxy-overlord": HERO_GALAXY_OVERLORD_RECIPE,
  "starter-orbbot": STARTER_ORBBOT_RECIPE,
  "starter-holo-cube": STARTER_HOLO_CUBE_RECIPE,
  "starter-moss-frog": STARTER_MOSS_FROG_RECIPE,
  "starter-tv-pixel": STARTER_TV_PIXEL_RECIPE,
};

export interface AvatarBundleEntry {
  id: string;
  name: string;
  tag: string;
  swatch: string;
  recipe: ToyAvatarRecipe;
}

export const MIXEL_SHARED_AVATAR_STORAGE_KEY = "mixel_avatar_recipe_v5";

/**
 * Loads the player's saved Neo-Blocky 3.0 avatar recipe from shared platform localStorage
 * (optionally migrating a per-game legacy key), falling back cleanly to `fallback`.
 */
export function loadSavedAvatarRecipe(
  fallback: ToyAvatarRecipe = HERO_WOLF_CYBER_RECIPE,
  legacyKey?: string,
): ToyAvatarRecipe {
  if (typeof window === "undefined") return { ...fallback };
  try {
    const raw =
      window.localStorage.getItem(MIXEL_SHARED_AVATAR_STORAGE_KEY) ??
      (legacyKey ? window.localStorage.getItem(legacyKey) : null);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ToyAvatarRecipe>;
      if (parsed && typeof parsed === "object" && parsed.version === 2) {
        return { ...fallback, ...parsed, version: 2 };
      }
    }
  } catch {
    // Ignore storage restriction inside strict sandboxes
  }
  return { ...fallback };
}

/** Persists the player's customized Neo-Blocky 3.0 avatar recipe across all Mixel 3D games. */
export function saveAvatarRecipe(recipe: ToyAvatarRecipe): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MIXEL_SHARED_AVATAR_STORAGE_KEY, JSON.stringify({ ...recipe, version: 2 }));
  } catch {
    // Ignore storage restriction inside strict sandboxes
  }
}

/**
 * Safely normalizes an inbound server-verified avatar recipe payload received over `postMessage`
 * (`playlab-host` -> `mixel-avatar-sync`) into a complete Direction A+ / Neo-Blocky `ToyAvatarRecipe`.
 */
export function normalizeHostAvatarRecipe(
  raw: unknown,
  fallback: ToyAvatarRecipe = STARTER_MINT_RECIPE,
): ToyAvatarRecipe | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const hasKnownKey =
    typeof src.body === "string" ||
    typeof src.headKind === "string" ||
    typeof src.hairKind === "string" ||
    typeof src.topKind === "string" ||
    typeof src.backKind === "string" ||
    typeof src.petKind === "string";
  if (!hasKnownKey) return null;

  const clean: Partial<ToyAvatarRecipe> = {};
  const strKeys = [
    "body",
    "headKind",
    "headFinish",
    "skinColor",
    "hairKind",
    "hairColor",
    "hairTipColor",
    "eyeColor",
    "expression",
    "headwear",
    "headwearColor",
    "headwearAccent",
    "faceAccessory",
    "faceAccessoryColor",
    "topKind",
    "shirtPattern",
    "topPrimary",
    "topSecondary",
    "topAccent",
    "bottomColor",
    "shoePrimary",
    "shoeAccent",
    "backKind",
    "backColor",
    "backGlow",
    "petKind",
    "petColor",
    "petGlow",
    "trailKind",
    "auraKind",
    "auraColor",
    "auraAccent",
  ] as const;

  for (const key of strKeys) {
    const val = src[key];
    if (typeof val === "string" && val.length > 0 && val.length <= 48) {
      (clean as Record<string, string>)[key] = val;
    }
  }

  return {
    ...fallback,
    ...clean,
    version: 2,
  };
}

export interface HostAvatarSyncMeta {
  creatorId?: string;
  creatorName?: string;
  ownedItemIds?: string[];
  loadout?: unknown;
}

/**
 * Subscribes a sandboxed game iframe to server-verified `/wardrobe` avatar sync messages
 * (`{ source: "playlab-host", type: "mixel-avatar-sync", recipe }`) without weakening iframe isolation.
 */
export function bindHostAvatarSync(
  onApply: (recipe: ToyAvatarRecipe, meta: HostAvatarSyncMeta) => void,
  fallback: ToyAvatarRecipe = STARTER_MINT_RECIPE,
): () => void {
  if (typeof window === "undefined") return () => {};
  const onMessage = (event: MessageEvent) => {
    const data = event.data as Record<string, unknown> | null;
    if (!data || typeof data !== "object" || data.source !== "playlab-host") return;
    let rawRecipe: unknown = null;
    let meta: HostAvatarSyncMeta = {};
    if (data.type === "mixel-avatar-sync") {
      rawRecipe = data.recipe;
      meta = {
        creatorId: typeof data.creatorId === "string" ? data.creatorId : undefined,
        creatorName: typeof data.creatorName === "string" ? data.creatorName : undefined,
        ownedItemIds: Array.isArray(data.ownedItemIds)
          ? data.ownedItemIds.filter((x): x is string => typeof x === "string")
          : undefined,
        loadout: data.loadout,
      };
    } else if (data.type === "mixel-identity" && data.value && typeof data.value === "object") {
      const val = data.value as Record<string, unknown>;
      const av = val.avatar as Record<string, unknown> | undefined;
      if (av?.toyAvatarRecipe) {
        rawRecipe = av.toyAvatarRecipe;
      }
    }
    if (!rawRecipe) return;
    const normalized = normalizeHostAvatarRecipe(rawRecipe, fallback);
    if (!normalized) return;
    saveAvatarRecipe(normalized);
    onApply(normalized, meta);
  };
  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}

export const AVATAR_BUNDLE_CATALOG: AvatarBundleEntry[] = [
  { id: "hero-wolf-cyber", name: "赛博碎发少年", tag: "✨ 精雕 PBR", swatch: "#22d3ee", recipe: HERO_WOLF_CYBER_RECIPE },
  { id: "hero-cyber-neko", name: "赛博猫耳酷妹", tag: "✨ 精雕酷妹", swatch: "#f43f5e", recipe: HERO_CYBER_NEKO_RECIPE },
  { id: "hero-frost-axolotl", name: "霜白极简角兽", tag: "✨ 精雕盲盒", swatch: "#e2e8f0", recipe: HERO_FROST_AXOLOTL_RECIPE },
  { id: "hero-obsidian-shark", name: "黑曜战术鲨", tag: "✨ 精雕机能", swatch: "#f97316", recipe: HERO_OBSIDIAN_SHARK_RECIPE },
  { id: "hero-galaxy-overlord", name: "银河晶翼魔王", tag: "✨ 全套精雕", swatch: "#a855f7", recipe: HERO_GALAXY_OVERLORD_RECIPE },
  { id: "starter-moss-frog", name: "电光毒箭蛙", tag: "✨ 植绒精雕", swatch: "#4ade80", recipe: STARTER_MOSS_FROG_RECIPE },
  { id: "starter-holo-cube", name: "全息珠光方糖", tag: "炫彩软胶", swatch: "#38bdf8", recipe: STARTER_HOLO_CUBE_RECIPE },
  { id: "starter-tv-pixel", name: "像素电视机", tag: "复古金属", swatch: "#f59e0b", recipe: STARTER_TV_PIXEL_RECIPE },
];

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

const SKIN_PALETTE = ["#f2c6a0", "#eab892", "#f9dbc4", "#d4986d", "#9c6747"];
const HAIR_PALETTE = ["#1b1c22", "#3b2314", "#b91c1c", "#ea580c", "#1d4ed8", "#7c3aed"];
const TOP_PALETTE = ["#232730", "#1e3a8a", "#991b1b", "#14532d", "#4c1d95", "#27272a", "#0f766e", "#1d4ed8"];
const ACCENT_PALETTE = ["#39ff14", "#ff5e3a", "#fde047", "#38bdf8", "#f43f5e", "#a855f7"];
const BOTTOM_PALETTE = ["#141820", "#1f2430", "#1e293b", "#27272a", "#172554"];
const SHOE_PALETTE = ["#ef4444", "#2563eb", "#22c55e", "#f97316", "#ec4899", "#18181b"];
const EXPR_PALETTE: ToyAvatarRecipe["expression"][] = ["happy", "cool", "excited", "surprised"];

/**
 * Deterministic backward-compatible adapter that maps a legacy Mixel resident/Orb-Bot
 * recipe string or guest seed into a clean Direction A+ street-toy appearance.
 * Never grants unentitled paid items; paid slots stay on free defaults unless
 * explicitly provided by a server-verified ToyAvatarRecipe.
 */
export function recipeFromSeed(seed: string): ToyAvatarRecipe {
  const clean = (seed || "guest").trim();
  if (clean.startsWith("v1.ti-")) {
    const isRose = clean.includes("ti-rose");
    const isGraphite = clean.includes("ti-graphite");
    const visorMint = clean.includes("visor-mint");
    const visorIce = clean.includes("visor-ice");
    return {
      ...STARTER_ORBBOT_RECIPE,
      topPrimary: isRose ? "#3b2830" : isGraphite ? "#202630" : "#262b36",
      skinColor: isRose ? "#f5dfd4" : isGraphite ? "#98a6b5" : "#dce4ee",
      eyeColor: visorMint ? "#5ef2d6" : visorIce ? "#7ecbff" : "#f7be6d",
      topAccent: visorMint ? "#5ef2d6" : visorIce ? "#7ecbff" : "#f7be6d",
      backGlow: visorMint ? "#5ef2d6" : visorIce ? "#7ecbff" : "#f7be6d",
    };
  }
  const h = hashSeed(clean);
  const topColor = TOP_PALETTE[(h >>> 16) % TOP_PALETTE.length];
  const accentColor = ACCENT_PALETTE[(h >>> 20) % ACCENT_PALETTE.length];
  const bottomColor = BOTTOM_PALETTE[(h >>> 13) % BOTTOM_PALETTE.length];
  const shoeColor = SHOE_PALETTE[(h >>> 24) % SHOE_PALETTE.length];

  // Mixel Visual v5.0 Zero-Cliff Neo-Blocky NPC Diversity Pool:
  // Mix sculpted 4-channel PBR Blind-Box & Cool-Girl heads (Cyber-Neko / Frost-Axolotl / Electric Frog / Holo Cube / Pixel TV / Orb-Bot)
  // with upgraded dark Wolf-Cut + Cyber Goggles streetwear humans — strictly zero paid back/pet slots!
  const archetypeSlot = h % 8;
  if (archetypeSlot === 0) {
    return {
      ...HERO_CYBER_NEKO_RECIPE,
      backKind: "none",
      petKind: "none",
      auraKind: "none",
      expression: EXPR_PALETTE[(h >>> 8) % EXPR_PALETTE.length],
      topPrimary: topColor,
      topAccent: accentColor,
      bottomColor,
      shoeAccent: accentColor,
    };
  }
  if (archetypeSlot === 1) {
    return {
      ...HERO_FROST_AXOLOTL_RECIPE,
      backKind: "none",
      petKind: "none",
      auraKind: "none",
      expression: EXPR_PALETTE[(h >>> 8) % EXPR_PALETTE.length],
      topPrimary: topColor,
      topAccent: accentColor,
      bottomColor,
      shoeAccent: accentColor,
    };
  }
  if (archetypeSlot === 2) {
    return {
      ...STARTER_MOSS_FROG_RECIPE,
      expression: EXPR_PALETTE[(h >>> 8) % EXPR_PALETTE.length],
      topPrimary: topColor,
      topSecondary: accentColor,
      bottomColor,
      shoePrimary: shoeColor,
    };
  }
  if (archetypeSlot === 3) {
    return {
      ...STARTER_HOLO_CUBE_RECIPE,
      expression: EXPR_PALETTE[(h >>> 8) % EXPR_PALETTE.length],
      topPrimary: topColor,
      topSecondary: accentColor,
      bottomColor,
      shoePrimary: shoeColor,
    };
  }
  if (archetypeSlot === 4) {
    return {
      ...STARTER_TV_PIXEL_RECIPE,
      eyeColor: accentColor,
      expression: EXPR_PALETTE[(h >>> 8) % EXPR_PALETTE.length],
      topPrimary: topColor,
      topSecondary: accentColor,
      bottomColor,
      shoePrimary: shoeColor,
    };
  }
  if (archetypeSlot === 5) {
    return {
      ...STARTER_ORBBOT_RECIPE,
      backKind: "none",
      eyeColor: accentColor,
      expression: EXPR_PALETTE[(h >>> 8) % EXPR_PALETTE.length],
      topPrimary: topColor,
      topSecondary: accentColor,
      bottomColor,
      shoePrimary: shoeColor,
    };
  }

  const hairChoices: ToyAvatarRecipe["hairKind"][] = ["wolf-cut", "spiky", "bob"];
  const headwearChoices: ToyAvatarRecipe["headwear"][] = ["cyber-goggles", "none", "cyber-goggles"];
  return {
    ...STARTER_MINT_RECIPE,
    skinColor: SKIN_PALETTE[h % SKIN_PALETTE.length],
    hairKind: hairChoices[(h >>> 3) % hairChoices.length],
    hairColor: HAIR_PALETTE[(h >>> 6) % HAIR_PALETTE.length],
    hairTipColor: accentColor,
    expression: EXPR_PALETTE[(h >>> 8) % EXPR_PALETTE.length],
    headwear: headwearChoices[(h >>> 10) % headwearChoices.length],
    headwearColor: "#181d29",
    headwearAccent: accentColor,
    topPrimary: topColor,
    topSecondary: "#141822",
    topAccent: accentColor,
    bottomColor,
    shoePrimary: "#f8fafc",
    shoeAccent: accentColor,
  };
}
