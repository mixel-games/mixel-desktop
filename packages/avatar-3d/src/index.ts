import { createAvatarAnimator } from "./animator";
import { buildToyAvatarRig } from "./builder";
import { createDisposalBag, disposeBag } from "./materials";
import { STARTER_MINT_RECIPE } from "./presets";
import type { ToyAvatarInstance, ToyAvatarRecipe } from "./types";

export * from "./types";
export * from "./presets";
export * from "./brick-kit";
export * from "./sculpted-parts";
export * from "./wardrobe-modal";
export * from "./glb-loader";
export * from "./hdr-kit";
export * from "./camera-rig";
export * from "./console-ui";
export * from "./toy-pop-ui";
export * from "./world-ui";
export * from "./live-portrait-studio";

/**
 * Create a Direction A (2.4-head Designer Vinyl Toy) 3D avatar ready to mount in any Three.js scene.
 *
 * Example (3-line integration):
 *   const avatar = createToyAvatar(recipeFromSeed(player.id));
 *   scene.add(avatar.root);
 *   avatar.update(dt);
 */
export function createToyAvatar(recipe: Partial<ToyAvatarRecipe> = {}): ToyAvatarInstance {
  const resolved: ToyAvatarRecipe = {
    ...STARTER_MINT_RECIPE,
    ...recipe,
    version: 2,
  };
  const bag = createDisposalBag();
  const { rig, sockets, face } = buildToyAvatarRig(bag, resolved);
  const animator = createAvatarAnimator(rig, face, resolved.expression);

  return {
    root: rig.root,
    sockets,
    rig,
    recipe: resolved,
    setAction: animator.setAction,
    getAction: animator.getAction,
    setExpression: animator.setExpression,
    setLookTarget: animator.setLookTarget,
    update: animator.update,
    dispose() {
      rig.root.removeFromParent();
      disposeBag(bag);
    },
  };
}
