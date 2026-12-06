import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  AVATAR_BUNDLE_CATALOG,
  createBrickOceanShaderMaterial,
  createMixelCameraController,
  createSegmentedNeonBrickRing,
  createToyAvatar,
  DEFAULT_PUBLIC_SCULPTED_PART_URLS,
  hasSculptedPart,
  HERO_CYBER_NEKO_RECIPE,
  HERO_FROST_AXOLOTL_RECIPE,
  HERO_GALAXY_OVERLORD_RECIPE,
  HERO_OBSIDIAN_SHARK_RECIPE,
  HERO_WOLF_CYBER_RECIPE,
  loadSavedAvatarRecipe,
  makeAbsBrickMaterial,
  makeChromeGoldBrickMaterial,
  makeTransNeonBrickMaterial,
  mergeStaticMeshes,
  MixelUiAudio,
  normalizeHostAvatarRecipe,
  recipeFromSeed,
  registerSculptedPartUrls,
  renderToyPortraitDataUrl,
  SHOWCASE_CRIMSON_BLADE_RECIPE,
  SHOWCASE_PRISM_GEM_RECIPE,
  SHOWCASE_ROOK_SHARK_RECIPE,
  SHOWCASE_SNOW_FOX_RECIPE,
  STARTER_HOLO_CUBE_RECIPE,
  STARTER_MINT_RECIPE,
  STARTER_MOSS_FROG_RECIPE,
  STARTER_ORBBOT_RECIPE,
  STARTER_TV_PIXEL_RECIPE,
} from "../src/index.ts";

test("all four Direction A archetypes mount cleanly within 2.4-head height and triangle budget", () => {
  const recipes = [
    STARTER_MINT_RECIPE,
    SHOWCASE_SNOW_FOX_RECIPE,
    SHOWCASE_CRIMSON_BLADE_RECIPE,
    STARTER_ORBBOT_RECIPE,
  ];

  for (const recipe of recipes) {
    const avatar = createToyAvatar(recipe);
    avatar.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(avatar.root);
    const height = box.max.y - box.min.y;
    assert.ok(height >= 1.35 && height <= 2.1, `expected chibi height 1.35..2.1m, got ${height.toFixed(2)}m`);

    // Verify all 7 standard attachment sockets exist and back accessory floats behind torso
    assert.ok(avatar.sockets.head);
    assert.ok(avatar.sockets.back);
    assert.ok(avatar.sockets.handR);
    assert.ok(avatar.sockets.handL);
    assert.ok(avatar.sockets.carry);
    assert.ok(avatar.sockets.shoulderPet);
    assert.ok(avatar.sockets.trail);
    assert.ok(avatar.sockets.back.position.z < -0.2, "back socket must float cleanly behind torso");

    // Count triangles to ensure browser WebGL budget stays lightweight
    let triangles = 0;
    avatar.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const geo = obj.geometry;
        triangles += geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3;
      }
    });
    assert.ok(triangles > 200 && triangles <= 12_000, `triangle budget check failed: ${triangles}`);

    // Step all 7 animation states without NaN
    for (const state of ["idle", "walk", "run", "jump", "carry", "swing", "celebrate"] as const) {
      avatar.setAction(state);
      avatar.setLookTarget(0.3, -0.1);
      avatar.update(0.016, 1.0);
      assert.equal(avatar.getAction(), state);
      assert.ok(Number.isFinite(avatar.rig.hips.position.y));
    }

    avatar.dispose();
  }
});

test("recipeFromSeed is deterministic and never grants paid back/pet slots to unentitled seeds", () => {
  const a = recipeFromSeed("player-42");
  const b = recipeFromSeed("player-42");
  assert.deepEqual(a, b);
  assert.equal(a.backKind, "none");
  assert.equal(a.petKind, "none");

  const orb = recipeFromSeed("v1.ti-rose.visor-mint.eyes-arc.ears-m.aura-none");
  assert.equal(orb.body, "orbbot");
  assert.equal(orb.eyeColor, "#5ef2d6");
});

test("v3.0 Blind-Box exotic head archetypes and portrait renderer build cleanly", () => {
  const blindBoxes = [
    ["starter-holo-cube", STARTER_HOLO_CUBE_RECIPE],
    ["starter-moss-frog", STARTER_MOSS_FROG_RECIPE],
    ["starter-tv-pixel", STARTER_TV_PIXEL_RECIPE],
    ["look-rook-shark", SHOWCASE_ROOK_SHARK_RECIPE],
    ["look-prism-gem", SHOWCASE_PRISM_GEM_RECIPE],
  ] as const;

  for (const [id, recipe] of blindBoxes) {
    const avatar = createToyAvatar(recipe);
    avatar.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(avatar.root);
    const height = box.max.y - box.min.y;
    assert.ok(height >= 1.35 && height <= 2.35, `unexpected Blind-Box height for ${id}: ${height.toFixed(2)}m`);
    avatar.setExpression("cool");
    avatar.setAction("run");
    avatar.update(0.016, 1.0);
    assert.ok(Number.isFinite(avatar.rig.hips.position.y));
    avatar.dispose();

    const dataUrl = renderToyPortraitDataUrl(id);
    assert.ok(dataUrl.startsWith("data:image/svg+xml;utf8,"), `portrait svg data URL invalid for ${id}`);
  }

  const audio = new MixelUiAudio();
  audio.setMuted(true);
  audio.playHover();
  audio.playConfirm();
});

test("v5 Neo-Blocky 3.0 modular streetwear heroes, 11 sockets, and Scheme A brick-kit build cleanly", () => {
  const heroes = [
    HERO_WOLF_CYBER_RECIPE,
    HERO_CYBER_NEKO_RECIPE,
    HERO_FROST_AXOLOTL_RECIPE,
    HERO_OBSIDIAN_SHARK_RECIPE,
    HERO_GALAXY_OVERLORD_RECIPE,
  ];
  assert.ok(AVATAR_BUNDLE_CATALOG.length >= 8);

  for (const recipe of heroes) {
    const avatar = createToyAvatar(recipe);
    avatar.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(avatar.root);
    const height = box.max.y - box.min.y;
    assert.ok(height >= 1.4 && height <= 2.35, `expected Neo-Blocky height 1.4..2.35m, got ${height.toFixed(2)}m`);

    // Verify full 11 modular sockets exist
    assert.ok(avatar.sockets.faceFront);
    assert.ok(avatar.sockets.neck);
    assert.ok(avatar.sockets.waist);
    assert.ok(avatar.sockets.footAura);

    avatar.setAction("run");
    avatar.update(0.016, 1.0);
    assert.ok(Number.isFinite(avatar.rig.hips.position.y));
    avatar.dispose();
  }

  // Scheme A ABS brick-kit headless verification
  const absMat = makeAbsBrickMaterial(0x9a5b25, { mode: "plank", repeatX: 4, repeatY: 2 });
  const transMat = makeTransNeonBrickMaterial(0x22d3ee);
  const goldMat = makeChromeGoldBrickMaterial();
  const ring = createSegmentedNeonBrickRing(0x84ff2e, 0x22f3ff);
  const oceanMat = createBrickOceanShaderMaterial(0x06b6d4, 0x0369a1, 0xffffff, 34);
  assert.ok(absMat.clearcoat >= 0.2);
  assert.ok(transMat.transparent);
  assert.ok(goldMat.metalness > 0.8);
  assert.ok(ring.children.length >= 2 && ring.children.length <= 4, "merged segmented brick ring should use <= 4 draw calls");
  assert.ok(oceanMat.uniforms.uTileSize.value > 0);
  oceanMat.dispose();

  // Standardized Roblox-style RMB orbit camera & wide zoom range (up to 56m default)
  const camCtrl = createMixelCameraController(null, { defaultYaw: 0, defaultPitch: 0.5, defaultDistance: 14 });
  const fwd0 = camCtrl.getMoveVector(1, 0);
  assert.ok(Math.abs(fwd0.x) < 1e-6 && fwd0.z < -0.99, "W at yaw=0 must move toward -Z");
  camCtrl.setAngles(Math.PI / 2, 0.5, 52, true);
  assert.equal(camCtrl.distance, 52, "Roblox-wide default maxDistance should reach >= 52m");
  const fwd90 = camCtrl.getMoveVector(1, 0);
  assert.ok(fwd90.x < -0.99 && Math.abs(fwd90.z) < 1e-6, "W at yaw=90deg must move camera-relative toward -X");
  const posOut = new THREE.Vector3();
  const lookOut = new THREE.Vector3();
  camCtrl.computeOrbitCamera(0, 0, 0, posOut, lookOut);
  assert.ok(posOut.x > 40 && posOut.y > 20, "wide-zoom orbit camera should sit far behind rotated yaw");
  camCtrl.dispose();

  // Static mesh batching collapses many meshes sharing materials into minimal draw calls
  const rawBatch = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: 0x05a817 });
  const matB = new THREE.MeshStandardMaterial({ color: 0x5e3e29 });
  for (let i = 0; i < 20; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), i % 2 === 0 ? matA : matB);
    m.position.set(i * 2, 0, 0);
    rawBatch.add(m);
  }
  const merged = mergeStaticMeshes(rawBatch, { disposeSourceGeometries: true });
  assert.equal(merged.children.length, 2, "20 static boxes sharing 2 materials should collapse into 2 draw calls");
  matA.dispose();
  matB.dispose();

  // URL-based 4-channel PBR sculpted part registry & shared storage fallback (all 13 Stage 2+3 parts)
  registerSculptedPartUrls(DEFAULT_PUBLIC_SCULPTED_PART_URLS);
  assert.equal(Object.keys(DEFAULT_PUBLIC_SCULPTED_PART_URLS).length, 13);
  assert.equal(hasSculptedPart("head:wolf-cyber"), true);
  assert.equal(hasSculptedPart("head:cyber-neko"), true);
  assert.equal(hasSculptedPart("head:galaxy-overlord"), true);
  assert.equal(hasSculptedPart("back:crimson-greatblade"), true);
  assert.equal(hasSculptedPart("back:aero-jetpack"), true);
  assert.equal(hasSculptedPart("pet:flame-fox"), true);
  assert.equal(hasSculptedPart("pet:cloud-ghost"), true);
  assert.equal(hasSculptedPart("prop:golden-jackpot-chest"), true);
  assert.equal(hasSculptedPart("prop:cosmic-brick-whale"), true);
  const loaded = loadSavedAvatarRecipe();
  assert.equal(loaded.hairKind, HERO_WOLF_CYBER_RECIPE.hairKind);
  for (const id of ["starter-mint", "starter-cyber-neko", "starter-frost-axolotl", "look-galaxy-overlord", "back-galaxy-wings"]) {
    assert.ok(renderToyPortraitDataUrl(id).startsWith("data:image/svg+xml;utf8,"));
  }

  // Host avatar sync payload normalization (035 cross-game verified wardrobe bridge)
  assert.equal(normalizeHostAvatarRecipe(null), null);
  assert.equal(normalizeHostAvatarRecipe({ foo: "bar" }), null);
  const synced = normalizeHostAvatarRecipe({
    body: "human",
    headwear: "galaxy-crown",
    faceAccessory: "cyber-mask",
    backKind: "greatblade",
    petKind: "flame-fox",
    expression: "cool",
  });
  assert.ok(synced);
  assert.equal(synced.version, 2);
  assert.equal(synced.backKind, "greatblade");
  assert.equal(synced.petKind, "flame-fox");
  assert.equal(synced.expression, "cool");
});
