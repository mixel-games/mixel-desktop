import type * as THREE from "three";

export type AvatarBodyKind = "human" | "orbbot";

export type AvatarHeadKind =
  | "default"
  | "cyber-neko"
  | "frost-axolotl"
  | "shark-rook"
  | "frog-moss"
  | "cube-holo"
  | "tv-pixel"
  | "crystal-prism";

export type AvatarFinishKind = "matte" | "holo" | "chrome" | "pearl" | "neon";

export type AvatarExpression = "happy" | "cool" | "excited" | "surprised" | "blink";

export type AvatarActionState =
  | "idle"
  | "walk"
  | "run"
  | "jump"
  | "carry"
  | "swing"
  | "celebrate";

export type AvatarHeadwearKind =
  | "none"
  | "cyber-goggles"
  | "galaxy-crown"
  | "beanie"
  | "fox-hood"
  | "dino-hood"
  | "crown";

export type AvatarFaceAccessoryKind = "none" | "cyber-mask" | "shades" | "visor";

export type AvatarHairKind = "wolf-cut" | "short-sweep" | "spiky" | "bob" | "none";

export type AvatarTopKind =
  | "street-harness"
  | "galaxy-armor"
  | "hoodie"
  | "tech-bomber"
  | "plush-parka"
  | "mech-vest";

export type AvatarShirtPattern =
  | "solid"
  | "zip-fleece"
  | "galaxy-nebula"
  | "cyber-stripe"
  | "street-grid";

export type AvatarBackKind =
  | "none"
  | "cyan-mini-wings"
  | "galaxy-wings"
  | "greatblade"
  | "crystal-wings"
  | "jetpack";

export type AvatarPetKind = "none" | "cloud-ghost" | "flame-fox" | "mini-orb";

export type AvatarTrailKind = "none" | "stardust" | "ember" | "frost";

export type AvatarAuraKind =
  | "none"
  | "neon-lime-cyan"
  | "cyan-ring"
  | "violet-pulse"
  | "gold-jackpot";

/**
 * Portable modular appearance descriptor for Mixel Neo-Blocky 3.0 Designer-Toy Avatars.
 * Abstracts Body Parts (head/face/torso/limbs) + Dual-Layer Clothing (L1 2D UV patterns + L2 3D tops)
 * + 10 Attachment Sockets (hair/headwear/faceAccessory/back/pet/aura/hands/carry/trail).
 * Open Core note: paid catalog IDs are resolved and verified exclusively by
 * Mixel's closed-source entitlement backend before recipes are issued to clients.
 */
export interface ToyAvatarRecipe {
  version: 2;
  body: AvatarBodyKind;
  /** Swappable modular head archetype ("default" Neo-Blocky head or Blind-Box sculpted heads). */
  headKind?: AvatarHeadKind;
  /** Surface finish treatment for Blind-Box heads (matte / holo / chrome / pearl / neon). */
  headFinish?: AvatarFinishKind;
  skinColor: string;
  hairKind: AvatarHairKind;
  hairColor: string;
  hairTipColor?: string;
  eyeColor: string;
  expression: AvatarExpression;
  headwear: AvatarHeadwearKind;
  headwearColor: string;
  headwearAccent?: string;
  /** Optional FaceFrontAttachment accessory (cyber half-mask, shades, visor). */
  faceAccessory?: AvatarFaceAccessoryKind;
  faceAccessoryColor?: string;
  topKind: AvatarTopKind;
  /** Optional L1 2D UV classic clothing graphic overlay mapped cleanly onto torso & sleeves. */
  shirtPattern?: AvatarShirtPattern;
  topPrimary: string;
  topSecondary: string;
  topAccent: string;
  bottomColor: string;
  shoePrimary: string;
  shoeAccent: string;
  backKind: AvatarBackKind;
  backColor: string;
  backGlow?: string;
  petKind: AvatarPetKind;
  petColor: string;
  petGlow?: string;
  trailKind?: AvatarTrailKind;
  /** Optional Scheme A segmented translucent ABS neon brick ground aura. */
  auraKind?: AvatarAuraKind;
}

export interface AvatarSockets {
  head: THREE.Group;
  faceFront: THREE.Group;
  neck: THREE.Group;
  back: THREE.Group;
  waist: THREE.Group;
  handR: THREE.Group;
  handL: THREE.Group;
  carry: THREE.Group;
  shoulderPet: THREE.Group;
  trail: THREE.Group;
  footAura: THREE.Group;
}

export interface AvatarRigParts {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  springTargets: {
    back?: THREE.Object3D;
    pet?: THREE.Object3D;
    ears?: THREE.Object3D[];
    scarfTail?: THREE.Object3D;
  };
}

export interface ToyAvatarInstance {
  readonly root: THREE.Group;
  readonly sockets: AvatarSockets;
  readonly rig: AvatarRigParts;
  readonly recipe: ToyAvatarRecipe;
  setAction(action: AvatarActionState): void;
  getAction(): AvatarActionState;
  setExpression(expression: AvatarExpression): void;
  setLookTarget(yawRad: number, pitchRad?: number): void;
  update(dtSec: number, moveSpeedNormalized?: number): void;
  dispose(): void;
}
