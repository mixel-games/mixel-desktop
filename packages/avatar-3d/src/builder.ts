import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  blindBoxHeadMat,
  brushedMetalMat,
  cartoonOutlineMat,
  createClassicShirtMat,
  darkVisorMat,
  emissiveCrystalMat,
  matteFabricMat,
  satinTrimMat,
  trackGeo,
  trackMat,
  vinylSkinMat,
  type DisposalBag,
} from "./materials";
import { createSegmentedNeonBrickRing, makeTransNeonBrickMaterial } from "./brick-kit";
import { hasSculptedPart, mountSculptedPartIntoSlot, type SculptedPartId } from "./sculpted-parts";
import { createFaceTextureController, type FaceTextureController } from "./face";
import type { AvatarExpression, AvatarRigParts, AvatarSockets, ToyAvatarRecipe } from "./types";

function mesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number],
  outlineMat?: THREE.Material,
  outlineScale = 1.07,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  if (outlineMat) {
    const shell = new THREE.Mesh(geo, outlineMat);
    shell.scale.setScalar(outlineScale);
    shell.castShadow = false;
    shell.receiveShadow = false;
    m.add(shell);
  }
  return m;
}

function buildBlindBoxHead(
  bag: DisposalBag,
  recipe: ToyAvatarRecipe,
  headPivot: THREE.Group,
  springTargets: AvatarRigParts["springTargets"],
  inkMat: THREE.Material,
): FaceTextureController {
  const beforeCount = headPivot.children.length;
  const kind = recipe.headKind!;
  const finish = recipe.headFinish ?? "matte";
  const headMat = blindBoxHeadMat(bag, recipe.skinColor, finish);
  const useOutline = finish === "matte" ? inkMat : undefined;

  if (kind === "tv-pixel") {
    const faceCtrl = createFaceTextureController(bag, "orbbot", recipe.skinColor, recipe.eyeColor, recipe.expression);
    const housingGeo = trackGeo(bag, new RoundedBoxGeometry(0.72, 0.56, 0.48, 5, 0.11));
    headPivot.add(mesh(housingGeo, headMat, [0, 0.32, 0], undefined, undefined, useOutline, 1.045));

    // Recessed glossy bezel trim + glowing CRT screen showing animated Mixel >:D face!
    const bezelMat = darkVisorMat(bag);
    headPivot.add(
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.59, 0.43, 0.06, 3, 0.03)), bezelMat, [0, 0.32, 0.225]),
    );
    const screenMat = faceCtrl.texture
      ? trackMat(
          bag,
          new THREE.MeshStandardMaterial({
            map: faceCtrl.texture,
            emissive: "#ffffff",
            emissiveMap: faceCtrl.texture,
            emissiveIntensity: 0.92,
            roughness: 0.12,
            metalness: 0.1,
          }),
        )
      : bezelMat;
    const screen = mesh(trackGeo(bag, new THREE.PlaneGeometry(0.53, 0.38)), screenMat, [0, 0.32, 0.258]);
    screen.castShadow = false;
    headPivot.add(screen);

    // Side retro rotary tuning knobs
    const knobMat = satinTrimMat(bag, recipe.topSecondary);
    headPivot.add(
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.055, 0.055, 0.05, 14)), knobMat, [0.37, 0.4, 0.04], [0, 0, Math.PI / 2]),
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.045, 0.045, 0.05, 14)), knobMat, [0.37, 0.26, 0.04], [0, 0, Math.PI / 2]),
    );

    // Twin springy bunny-ear antennas
    const antMat = brushedMetalMat(bag, "#e2e8f0");
    const tipMat = emissiveCrystalMat(bag, recipe.eyeColor, recipe.eyeColor, 0.96);
    const makeAnt = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.14, 0.59, -0.02);
      g.rotation.z = -side * 0.32;
      g.add(
        mesh(trackGeo(bag, new THREE.CylinderGeometry(0.016, 0.024, 0.24, 8)), antMat, [0, 0.12, 0]),
        mesh(trackGeo(bag, new THREE.SphereGeometry(0.044, 12, 10)), tipMat, [0, 0.25, 0]),
      );
      return g;
    };
    const aL = makeAnt(-1);
    const aR = makeAnt(1);
    headPivot.add(aL, aR);
    springTargets.ears = [aL, aR];
    return faceCtrl;
  }

  // Dynamic eye rig hooks for cube-holo, frog-moss, shark-rook & crystal-prism
  const eyeLeftGrp = new THREE.Group();
  const eyeRightGrp = new THREE.Group();
  let defaultEyeScaleY = 1;

  if (kind === "cube-holo") {
    const cubeGeo = trackGeo(bag, new RoundedBoxGeometry(0.68, 0.64, 0.56, 6, 0.14));
    headPivot.add(mesh(cubeGeo, headMat, [0, 0.34, 0], undefined, undefined, useOutline, 1.045));

    const eyeMat = trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: "#0b0f19",
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
      }),
    );
    const glintMat = trackMat(bag, new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    const eyeGeo = trackGeo(bag, new THREE.CapsuleGeometry(0.068, 0.095, 8, 14));
    const glintGeo = trackGeo(bag, new THREE.SphereGeometry(0.02, 8, 8));

    eyeLeftGrp.position.set(-0.145, 0.36, 0.268);
    eyeLeftGrp.rotation.z = -0.22;
    eyeLeftGrp.add(
      mesh(eyeGeo, eyeMat, [0, 0, 0], undefined, [1.0, 1.05, 0.42]),
      mesh(glintGeo, glintMat, [-0.02, 0.045, 0.026]),
    );

    eyeRightGrp.position.set(0.145, 0.36, 0.268);
    eyeRightGrp.rotation.z = 0.22;
    eyeRightGrp.add(
      mesh(eyeGeo, eyeMat, [0, 0, 0], undefined, [1.0, 1.05, 0.42]),
      mesh(glintGeo, glintMat, [-0.02, 0.045, 0.026]),
    );
    headPivot.add(eyeLeftGrp, eyeRightGrp);
  } else if (kind === "frog-moss") {
    // Plump sculpted matte-vinyl frog head + twin raised glossy eyeball domes!
    headPivot.add(
      mesh(
        trackGeo(bag, new THREE.SphereGeometry(0.355, 24, 18)),
        headMat,
        [0, 0.25, 0],
        undefined,
        [1.24, 0.78, 0.96],
        useOutline,
        1.045,
      ),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.17, 16, 12)), headMat, [-0.26, 0.18, 0.08], undefined, [1.15, 0.85, 0.9]),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.17, 16, 12)), headMat, [0.26, 0.18, 0.08], undefined, [1.15, 0.85, 0.9]),
    );
    const scleraMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.18, metalness: 0.02 }));
    const pupilMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: "#0b1019", roughness: 0.1, metalness: 0.05 }));
    const lidGeo = trackGeo(bag, new THREE.SphereGeometry(0.155, 18, 14));
    const scleraGeo = trackGeo(bag, new THREE.SphereGeometry(0.122, 16, 12));
    const pupilGeo = trackGeo(bag, new THREE.SphereGeometry(0.068, 12, 10));

    for (const [grp, side] of [
      [eyeLeftGrp, -1],
      [eyeRightGrp, 1],
    ] as const) {
      grp.position.set(side * 0.195, 0.51, 0.05);
      grp.add(
        mesh(lidGeo, headMat, [0, 0, 0], undefined, undefined, useOutline, 1.055),
        mesh(scleraGeo, scleraMat, [0, 0.01, 0.068]),
        mesh(pupilGeo, pupilMat, [0.022, 0.025, 0.145]),
      );
      headPivot.add(grp);
    }
  } else if (kind === "cyber-neko") {
    // Cool Y2K Streetwear Cyber-Neko Girl procedural fallback (hot-plugged by Meshy-7 part-head-cyber-neko.glb!)
    const skinM = vinylSkinMat(bag, recipe.skinColor || "#f5cdb0");
    const hairM = matteFabricMat(bag, "#141720", "hoodie");
    const pinkTipM = satinTrimMat(bag, "#f43f5e");
    const bandM = brushedMetalMat(bag, "#1e2433");
    const earGlowM = emissiveCrystalMat(bag, "#22d3ee", "#f472b6", 0.94);
    headPivot.add(
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.6, 0.54, 0.54, 4, 0.16)), skinM, [0, 0.3, 0], undefined, undefined, useOutline, 1.04),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.64, 0.34, 0.58, 3, 0.12)), hairM, [0, 0.44, -0.02]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.11, 0.24, 4)), pinkTipM, [-0.28, 0.2, 0.08], [0, 0, 0.25]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.11, 0.24, 4)), pinkTipM, [0.28, 0.2, 0.08], [0, 0, -0.25]),
      mesh(trackGeo(bag, new THREE.TorusGeometry(0.32, 0.036, 8, 22, Math.PI)), bandM, [0, 0.36, 0]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.095, 0.19, 3)), bandM, [-0.22, 0.68, 0.02], [0, 0, 0.22]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.095, 0.19, 3)), bandM, [0.22, 0.68, 0.02], [0, 0, -0.22]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.055, 0.12, 3)), earGlowM, [-0.22, 0.67, 0.05], [0, 0, 0.22]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.055, 0.12, 3)), earGlowM, [0.22, 0.67, 0.05], [0, 0, -0.22]),
    );
    const eyeMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: "#0b1120", roughness: 0.14 }));
    const eyeGeo = trackGeo(bag, new RoundedBoxGeometry(0.1, 0.12, 0.03, 2, 0.04));
    eyeLeftGrp.position.set(-0.13, 0.31, 0.268);
    eyeLeftGrp.add(mesh(eyeGeo, eyeMat));
    eyeRightGrp.position.set(0.13, 0.31, 0.268);
    eyeRightGrp.add(mesh(eyeGeo, eyeMat));
    headPivot.add(eyeLeftGrp, eyeRightGrp);
  } else if (kind === "frost-axolotl") {
    // Hero #2 (OpenGame "Frost"-inspired matte snow-white horned hypebeast mascot with glowing ice-cyan tips & cool deadpan slit eyes!)
    headPivot.add(
      mesh(
        trackGeo(bag, new RoundedBoxGeometry(0.68, 0.54, 0.56, 4, 0.2)),
        headMat,
        [0, 0.31, 0],
        undefined,
        undefined,
        useOutline,
        1.045,
      ),
    );
    const iceTipMat = emissiveCrystalMat(bag, recipe.eyeColor || "#38f2dc", "#67e8f9", 0.92);
    const hornGeo = trackGeo(bag, new THREE.ConeGeometry(0.068, 0.25, 8));
    const hornTipGeo = trackGeo(bag, new THREE.ConeGeometry(0.044, 0.13, 8));
    const frillSpecs: Array<{ pos: [number, number, number]; rot: [number, number, number]; s: number }> = [
      // Upper crown horns
      { pos: [-0.21, 0.62, 0.02], rot: [0.06, 0, 0.26], s: 1.05 },
      { pos: [0.21, 0.62, 0.02], rot: [0.06, 0, -0.26], s: 1.05 },
      // Mid swept gill-horns
      { pos: [-0.39, 0.42, -0.02], rot: [0, 0, 1.05], s: 0.96 },
      { pos: [0.39, 0.42, -0.02], rot: [0, 0, -1.05], s: 0.96 },
      // Lower cheek gill-horns
      { pos: [-0.37, 0.24, -0.02], rot: [0, 0, 1.48], s: 0.86 },
      { pos: [0.37, 0.24, -0.02], rot: [0, 0, -1.48], s: 0.86 },
    ];
    for (const f of frillSpecs) {
      const fg = new THREE.Group();
      fg.position.set(...f.pos);
      fg.rotation.set(...f.rot);
      fg.scale.setScalar(f.s);
      fg.add(
        mesh(hornGeo, headMat, [0, 0, 0]),
        mesh(hornTipGeo, iceTipMat, [0, 0.09, 0]),
      );
      headPivot.add(fg);
    }

    // Iconic deadpan minimalist flat black eyes (`- -`) + subtle cool line smirk
    const inkEyeMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: "#0b0f18", roughness: 0.18, metalness: 0.08 }));
    const eyeBarGeo = trackGeo(bag, new RoundedBoxGeometry(0.115, 0.048, 0.032, 2, 0.02));
    eyeLeftGrp.position.set(-0.135, 0.33, 0.276);
    eyeLeftGrp.add(mesh(eyeBarGeo, inkEyeMat));
    eyeRightGrp.position.set(0.135, 0.33, 0.276);
    eyeRightGrp.add(mesh(eyeBarGeo, inkEyeMat));
    headPivot.add(
      eyeLeftGrp,
      eyeRightGrp,
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.16, 0.02, 0.02, 1, 0.008)), inkEyeMat, [0, 0.21, 0.278]),
    );
  } else if (kind === "shark-rook") {
    // Hero #3 Tactical matte volcanic-obsidian shark helmet with stitched seam, curved dorsal fin, fierce glowing eyes & angular grin!
    const stitchMat = satinTrimMat(bag, "#334155");
    headPivot.add(
      mesh(
        trackGeo(bag, new THREE.SphereGeometry(0.34, 24, 18)),
        headMat,
        [0, 0.34, 0],
        undefined,
        [1.04, 1.12, 1.06],
        useOutline,
        1.048,
      ),
      // Tactile center neoprene seam ridge running down forehead
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.026, 0.32, 0.03, 1, 0.01)), stitchMat, [0, 0.5, 0.31], [-0.45, 0, 0]),
      // Sculpted shark hood side-fins draping over collar
      mesh(trackGeo(bag, new THREE.CapsuleGeometry(0.11, 0.22, 8, 12)), headMat, [-0.26, 0.16, -0.02], [0.06, 0, 0.48], [0.82, 1.0, 1.05]),
      mesh(trackGeo(bag, new THREE.CapsuleGeometry(0.11, 0.22, 8, 12)), headMat, [0.26, 0.16, -0.02], [0.06, 0, -0.48], [0.82, 1.0, 1.05]),
      // Iconic prominent curved shark dorsal fin rising cleanly above crown silhouette!
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.15, 0.42, 10)), headMat, [0, 0.77, -0.06], [-0.46, 0, 0], [0.46, 1.12, 1.24]),
    );
    const glowColor = new THREE.Color(recipe.eyeColor).multiplyScalar(1.85);
    const slitMat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({
        color: glowColor,
        toneMapped: false,
      }),
    );
    const slitGeo = trackGeo(bag, new RoundedBoxGeometry(0.145, 0.044, 0.032, 2, 0.016));
    eyeLeftGrp.position.set(-0.13, 0.37, 0.34);
    eyeLeftGrp.rotation.z = -0.22;
    eyeLeftGrp.add(mesh(slitGeo, slitMat));

    eyeRightGrp.position.set(0.13, 0.37, 0.34);
    eyeRightGrp.rotation.z = 0.22;
    eyeRightGrp.add(mesh(slitGeo, slitMat));
    headPivot.add(eyeLeftGrp, eyeRightGrp);

    // Fierce glowing shark grin teeth strip across lower jaw!
    const toothGeo = trackGeo(bag, new THREE.ConeGeometry(0.036, 0.075, 4));
    for (let ti = -3; ti <= 3; ti++) {
      const angle = ti * 0.16;
      const tx = Math.sin(angle) * 0.27;
      const tz = Math.cos(angle) * 0.315 + 0.03;
      const ty = 0.225 + Math.abs(ti) * 0.014;
      headPivot.add(mesh(toothGeo, slitMat, [tx, ty, tz], [Math.PI, angle, 0], [0.9, 1.0, 0.6]));
    }
  } else {
    // crystal-prism: Faceted iridescent amethyst octahedron gem head + glowing wink/star eyes!
    headPivot.add(
      mesh(
        trackGeo(bag, new THREE.OctahedronGeometry(0.41, 0)),
        headMat,
        [0, 0.38, 0],
        [0, Math.PI / 4, 0],
        [1.04, 1.18, 0.94],
      ),
      mesh(
        trackGeo(bag, new THREE.TorusGeometry(0.32, 0.022, 8, 24)),
        emissiveCrystalMat(bag, recipe.eyeColor, recipe.eyeColor, 0.92),
        [0, 0.78, -0.04],
        [Math.PI / 2 - 0.18, 0, 0],
      ),
    );
    const gemEyeMat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#ffffff").multiplyScalar(1.6),
        toneMapped: false,
      }),
    );
    const barGeo = trackGeo(bag, new RoundedBoxGeometry(0.11, 0.032, 0.024, 2, 0.01));
    // Left eye cheeky '>' chevron, right eye '*' sparkle!
    eyeLeftGrp.position.set(-0.12, 0.38, 0.255);
    eyeLeftGrp.add(
      mesh(barGeo, gemEyeMat, [0, 0.026, 0], [0, 0, -0.42]),
      mesh(barGeo, gemEyeMat, [0, -0.026, 0], [0, 0, 0.42]),
    );
    eyeRightGrp.position.set(0.12, 0.38, 0.255);
    eyeRightGrp.add(
      mesh(barGeo, gemEyeMat, [0, 0, 0], [0, 0, 0]),
      mesh(barGeo, gemEyeMat, [0, 0, 0], [0, 0, Math.PI / 2]),
      mesh(barGeo, gemEyeMat, [0, 0, 0], [0, 0, Math.PI / 4], [0.75, 0.85, 1]),
      mesh(barGeo, gemEyeMat, [0, 0, 0], [0, 0, -Math.PI / 4], [0.75, 0.85, 1]),
    );
    headPivot.add(eyeLeftGrp, eyeRightGrp);
    defaultEyeScaleY = 1;
  }

  // Hot-plug Meshy-7 4-channel PBR sculpted Blind-Box / Hero head GLB if registered!
  const sculptedHeadMap: Partial<Record<string, { id: SculptedPartId; height: number; offsetY: number; offsetZ?: number; minRoughness: number }>> = {
    "cyber-neko": { id: "head:cyber-neko", height: 0.88, offsetY: -0.14, offsetZ: 0.0, minRoughness: 0.44 },
    "frost-axolotl": { id: "head:frost-axolotl", height: 0.78, offsetY: -0.04, offsetZ: 0.0, minRoughness: 0.68 },
    "shark-rook": { id: "head:shark-rook", height: 0.88, offsetY: -0.07, offsetZ: 0.0, minRoughness: 0.5 },
    "frog-moss": { id: "head:frog-moss", height: 0.72, offsetY: -0.04, offsetZ: 0.02, minRoughness: 0.6 },
  };
  const sculptedCfg = sculptedHeadMap[kind];
  if (sculptedCfg && hasSculptedPart(sculptedCfg.id)) {
    const fallbackNodes = headPivot.children.slice(beforeCount);
    mountSculptedPartIntoSlot(sculptedCfg.id, headPivot, fallbackNodes, {
      targetHeight: sculptedCfg.height,
      offset: [0, sculptedCfg.offsetY, sculptedCfg.offsetZ ?? 0],
      pivot: "bottom",
      minRoughness: sculptedCfg.minRoughness,
    });
  }

  return {
    texture: null,
    setExpression(expr: AvatarExpression) {
      if (expr === "blink") {
        eyeLeftGrp.scale.set(1.08, 0.14, 1);
        eyeRightGrp.scale.set(1.08, 0.14, 1);
      } else if (expr === "excited") {
        eyeLeftGrp.scale.set(1.12, 1.18 * defaultEyeScaleY, 1);
        eyeRightGrp.scale.set(1.12, 1.18 * defaultEyeScaleY, 1);
      } else if (expr === "cool") {
        eyeLeftGrp.scale.set(1.08, 0.72 * defaultEyeScaleY, 1);
        eyeRightGrp.scale.set(1.08, 0.72 * defaultEyeScaleY, 1);
      } else if (expr === "surprised") {
        eyeLeftGrp.scale.set(0.96, 1.24 * defaultEyeScaleY, 1);
        eyeRightGrp.scale.set(1.14, 1.32 * defaultEyeScaleY, 1);
      } else {
        eyeLeftGrp.scale.set(1, defaultEyeScaleY, 1);
        eyeRightGrp.scale.set(1, defaultEyeScaleY, 1);
      }
    },
  };
}

function buildHead(
  bag: DisposalBag,
  recipe: ToyAvatarRecipe,
  headPivot: THREE.Group,
  headSocket: THREE.Group,
  faceFrontSocket: THREE.Group,
  springTargets: AvatarRigParts["springTargets"],
  inkMat: THREE.Material,
): FaceTextureController {
  if (recipe.headKind && recipe.headKind !== "default") {
    return buildBlindBoxHead(bag, recipe, headPivot, springTargets, inkMat);
  }
  const faceCtrl = createFaceTextureController(
    bag,
    recipe.body,
    recipe.skinColor,
    recipe.eyeColor,
    recipe.expression,
  );

  if (recipe.body === "orbbot") {
    const shellMat = brushedMetalMat(bag, recipe.skinColor);
    const accentMat = satinTrimMat(bag, recipe.topSecondary);
    const glowMat = emissiveCrystalMat(bag, recipe.eyeColor, recipe.eyeColor, 0.96);

    // Sleek rounded helmet dome (2.4-head vinyl-robot proportions)
    const dome = mesh(
      trackGeo(bag, new THREE.SphereGeometry(0.32, 20, 16)),
      shellMat,
      [0, 0.3, 0],
      undefined,
      [1.06, 0.94, 0.98],
      inkMat,
      1.055,
    );
    headPivot.add(dome);

    // Curved rounded-pill dark glass visor hugging the titanium dome cleanly
    const visorGeo = trackGeo(
      bag,
      new THREE.SphereGeometry(0.328, 22, 16, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.26, Math.PI * 0.48),
    );
    const visorMat = faceCtrl.texture
      ? trackMat(
          bag,
          new THREE.MeshStandardMaterial({
            map: faceCtrl.texture,
            emissive: "#ffffff",
            emissiveMap: faceCtrl.texture,
            emissiveIntensity: 0.55,
            roughness: 0.1,
            metalness: 0.2,
            transparent: true,
          }),
        )
      : darkVisorMat(bag);
    const facePlate = mesh(visorGeo, visorMat, [0, 0.3, 0], undefined, [1.06, 0.94, 0.98]);
    facePlate.castShadow = false;
    headPivot.add(facePlate);

    // Signature rounded M-antenna ears
    const earGeo = trackGeo(bag, new THREE.CapsuleGeometry(0.032, 0.13, 8, 12));
    const earCapGeo = trackGeo(bag, new THREE.CylinderGeometry(0.072, 0.072, 0.05, 16));
    const earL = new THREE.Group();
    earL.position.set(-0.34, 0.32, 0);
    earL.add(mesh(earCapGeo, accentMat, [0, 0, 0], [0, 0, Math.PI / 2]));
    earL.add(mesh(earGeo, shellMat, [-0.02, 0.12, 0], [0, 0, 0.28]));
    earL.add(mesh(trackGeo(bag, new THREE.SphereGeometry(0.028, 10, 10)), glowMat, [-0.045, 0.22, 0]));
    const earR = earL.clone();
    earR.position.x = 0.34;
    earR.scale.x = -1;
    headPivot.add(earL, earR);
    springTargets.ears = [earL, earR];
    return faceCtrl;
  }

  const humanBeforePivot = headPivot.children.length;
  const humanBeforeSocket = headSocket.children.length;

  // Mixel Neo-Blocky 3.0 Chamfered Streetwear Designer-Toy Head (crisp sculpted jawline, zero toddler ball!)
  const skinMat = vinylSkinMat(bag, recipe.skinColor);
  const cranium = mesh(
    trackGeo(bag, new RoundedBoxGeometry(0.6, 0.56, 0.54, 4, 0.16)),
    skinMat,
    [0, 0.3, 0],
    undefined,
    undefined,
    inkMat,
    1.045,
  );
  headPivot.add(cranium);

  // Seamless transparent face decal hugging the chamfered Neo-Blocky front face (ZERO rectangular sticker box!)
  if (faceCtrl.texture) {
    const facePlateGeo = trackGeo(bag, new THREE.PlaneGeometry(0.46, 0.44));
    const faceMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({
        map: faceCtrl.texture,
        transparent: true,
        alphaTest: 0.04,
        depthWrite: false,
        roughness: 0.48,
        metalness: 0.0,
        envMapIntensity: 0.18,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const faceMesh = mesh(facePlateGeo, faceMat, [0, 0.295, 0.273]);
    faceMesh.castShadow = false;
    headPivot.add(faceMesh);
  }

  // Sculpted vinyl side ears
  const earGeo = trackGeo(bag, new THREE.SphereGeometry(0.062, 12, 10));
  headPivot.add(
    mesh(earGeo, skinMat, [-0.305, 0.27, -0.01], undefined, [0.65, 1.0, 0.8]),
    mesh(earGeo, skinMat, [0.305, 0.27, -0.01], undefined, [0.65, 1.0, 0.8]),
  );

  // Sculpted hair (Mixel Neo-Blocky v5 messy anime wolf-cut + classic styles!)
  const hasCoveringHeadwear = recipe.headwear === "beanie" || recipe.headwear === "fox-hood" || recipe.headwear === "dino-hood";
  if (recipe.hairKind !== "none") {
    const hairMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({
        color: recipe.hairColor,
        roughness: 0.46,
        metalness: 0.06,
        envMapIntensity: 0.42,
      }),
    );
    const tipMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({
        color: recipe.hairTipColor ?? recipe.hairColor,
        roughness: 0.36,
        metalness: 0.1,
        emissive: recipe.hairTipColor && recipe.hairTipColor !== recipe.hairColor ? recipe.hairTipColor : "#000000",
        emissiveIntensity: recipe.hairTipColor && recipe.hairTipColor !== recipe.hairColor ? 0.22 : 0,
      }),
    );
    const hairGroup = new THREE.Group();

    // Crown & full back-hair shell (visible & lush from 3rd-person rear view!)
    hairGroup.add(
      mesh(
        trackGeo(bag, new RoundedBoxGeometry(0.66, 0.38, 0.61, 3, 0.14)),
        hairMat,
        [0, 0.46, -0.035],
        [-0.18, 0, 0],
        [1.0, hasCoveringHeadwear ? 0.88 : 1.0, 1.0],
        inkMat,
        1.045,
      ),
      // Layered back nape wolf-cut tufts
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.11, 0.28, 6)), hairMat, [-0.18, 0.16, -0.26], [-2.55, 0, 0.22]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.11, 0.28, 6)), hairMat, [0.18, 0.16, -0.26], [-2.55, 0, -0.22]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.12, 0.3, 6)), hairMat, [0, 0.15, -0.29], [-2.65, 0, 0]),
    );

    if (recipe.hairKind === "wolf-cut" && !hasCoveringHeadwear) {
      // #1 Roblox UGC Bestseller: Lush Sculpted Layered Anime Wolf-Cut Hair (smooth tapered locks hugging head contour — zero thin needle spikes!)
      const sweepGeo = trackGeo(bag, new THREE.CapsuleGeometry(0.064, 0.18, 6, 10));
      const bangTipGeo = trackGeo(bag, new THREE.ConeGeometry(0.072, 0.22, 6));
      const crestGeo = trackGeo(bag, new THREE.CapsuleGeometry(0.088, 0.2, 6, 10));
      const locks: Array<{
        geo: THREE.BufferGeometry;
        pos: [number, number, number];
        rot: [number, number, number];
        scale?: [number, number, number];
        tip?: boolean;
      }> = [
        // Lush layered crown volume hugging top & temples cleanly
        { geo: crestGeo, pos: [-0.14, 0.58, -0.02], rot: [0.18, 0.12, 0.62], scale: [1.15, 1.05, 1.15] },
        { geo: crestGeo, pos: [0.14, 0.58, -0.02], rot: [0.18, -0.12, -0.62], scale: [1.15, 1.05, 1.15] },
        { geo: crestGeo, pos: [0, 0.62, -0.08], rot: [-0.36, 0, 0.18], scale: [1.22, 0.96, 1.15] },
        // Sweeping overlapping anime front bangs framing forehead cleanly above eyes!
        { geo: bangTipGeo, pos: [-0.19, 0.43, 0.25], rot: [2.72, 0.26, -0.42], scale: [1.15, 0.98, 0.68] },
        { geo: bangTipGeo, pos: [-0.06, 0.45, 0.275], rot: [2.78, 0.1, -0.2], scale: [1.18, 0.96, 0.65], tip: true },
        { geo: bangTipGeo, pos: [0.08, 0.45, 0.272], rot: [2.74, -0.1, 0.26], scale: [1.12, 0.94, 0.65] },
        { geo: bangTipGeo, pos: [0.2, 0.42, 0.245], rot: [2.7, -0.26, 0.42], scale: [1.12, 0.96, 0.68], tip: true },
        // Cheek-framing sculpted sideburns hugging temples
        { geo: sweepGeo, pos: [-0.31, 0.29, 0.08], rot: [0.16, 0, 0.16], scale: [0.85, 1.06, 0.95] },
        { geo: sweepGeo, pos: [0.31, 0.29, 0.08], rot: [0.16, 0, -0.16], scale: [0.85, 1.06, 0.95], tip: true },
        // Rear layered wolf-cut mane tufts (stylish from 3rd-person camera!)
        { geo: sweepGeo, pos: [-0.24, 0.36, -0.24], rot: [-0.42, 0, 0.56], scale: [1.05, 1.1, 1.0] },
        { geo: sweepGeo, pos: [0.24, 0.36, -0.24], rot: [-0.42, 0, -0.56], scale: [1.05, 1.1, 1.0], tip: true },
        { geo: sweepGeo, pos: [0, 0.44, -0.27], rot: [-0.62, 0, 0], scale: [1.2, 1.05, 1.0] },
      ];
      for (const l of locks) {
        hairGroup.add(mesh(l.geo, l.tip ? tipMat : hairMat, l.pos, l.rot, l.scale));
      }
    } else if (recipe.hairKind === "spiky" && !hasCoveringHeadwear) {
      // Sculpted spiky anime-toy locks sitting ABOVE eyebrows (Crimson Cyber-Blade signature silhouette)
      const spikeGeo = trackGeo(bag, new THREE.ConeGeometry(0.088, 0.27, 7));
      const spikes: Array<{ pos: [number, number, number]; rot: [number, number, number]; tip?: boolean }> = [
        { pos: [0, 0.65, 0.0], rot: [0.05, 0, -0.08], tip: true },
        { pos: [-0.15, 0.61, 0.02], rot: [0.08, 0, 0.44], tip: true },
        { pos: [0.16, 0.6, 0.01], rot: [0.08, 0, -0.46], tip: true },
        { pos: [-0.26, 0.49, -0.03], rot: [-0.12, 0, 0.88] },
        { pos: [0.26, 0.49, -0.03], rot: [-0.12, 0, -0.88] },
        { pos: [0, 0.56, -0.18], rot: [-0.62, 0, 0] },
        { pos: [-0.13, 0.54, 0.16], rot: [0.52, 0, 0.34], tip: true },
        { pos: [0.12, 0.54, 0.16], rot: [0.54, 0, -0.32] },
      ];
      for (const s of spikes) {
        hairGroup.add(mesh(spikeGeo, s.tip ? tipMat : hairMat, s.pos, s.rot));
      }
    } else if (recipe.hairKind === "bob") {
      // Soft side bob bangs framing cheeks cleanly outside eyes
      const tuftGeo = trackGeo(bag, new THREE.CapsuleGeometry(0.062, 0.17, 8, 12));
      hairGroup.add(
        mesh(tuftGeo, hairMat, [-0.25, 0.26, 0.1], [0.08, 0, 0.16]),
        mesh(tuftGeo, hairMat, [0.25, 0.26, 0.1], [0.08, 0, -0.16]),
        mesh(trackGeo(bag, new THREE.SphereGeometry(0.095, 12, 10)), tipMat, [-0.09, 0.52, 0.19], undefined, [1.25, 0.58, 0.65]),
        mesh(trackGeo(bag, new THREE.SphereGeometry(0.09, 12, 10)), hairMat, [0.1, 0.52, 0.19], undefined, [1.15, 0.55, 0.65]),
      );
    } else {
      // Friendly side-swept starter bangs seated neatly along hairline above brows
      const bangGeo = trackGeo(bag, new THREE.SphereGeometry(0.095, 12, 10));
      hairGroup.add(
        mesh(bangGeo, hairMat, [-0.1, 0.52, 0.19], [0, 0, 0.22], [1.2, 0.55, 0.62]),
        mesh(bangGeo, hairMat, [0.11, 0.51, 0.19], [0, 0, -0.22], [1.1, 0.52, 0.62]),
      );
    }
    headPivot.add(hairGroup);
  }

  // Modular headwear mounted on headSocket
  if (recipe.headwear === "cyber-goggles") {
    // Hero #1 signature reflective holographic cyan/violet cyber goggles pushed stylishly onto messy hair!
    const frameMat = brushedMetalMat(bag, recipe.headwearColor || "#181d29");
    const lensMat = trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: recipe.headwearAccent || "#22d3ee",
        emissive: recipe.headwearAccent || "#06b6d4",
        emissiveIntensity: 0.45,
        roughness: 0.08,
        metalness: 0.55,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        iridescence: 1.0,
        iridescenceIOR: 1.48,
        envMapIntensity: 1.45,
      }),
    );
    const strapMat = matteFabricMat(bag, "#0f172a");
    const goggles = new THREE.Group();
    goggles.position.set(0, 0.56, 0.25);
    goggles.rotation.x = -0.28;
    goggles.add(
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.5, 0.185, 0.11, 2, 0.042)), frameMat, [0, 0, 0]),
      // Solid glossy iridescent cyan visor lens sitting cleanly proud of frame (zero black cutout artifact!)
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.43, 0.128, 0.045, 2, 0.025)), lensMat, [0, 0, 0.056]),
      // Headband wrapping around sides & back of hair
      mesh(trackGeo(bag, new THREE.TorusGeometry(0.325, 0.032, 8, 22)), strapMat, [0, -0.02, -0.26], [Math.PI / 2, 0, 0], [1.04, 1.0, 1.0]),
    );
    headSocket.add(goggles);
  } else if (recipe.headwear === "galaxy-crown") {
    // Hero #4 floating glowing neon-violet & cyan faceted crystal crown!
    const crownViolet = makeTransNeonBrickMaterial(new THREE.Color(recipe.headwearColor || "#a855f7").getHex(), {
      opacity: 0.9,
      emissiveIntensity: 1.25,
    });
    const crownCyan = makeTransNeonBrickMaterial(new THREE.Color(recipe.headwearAccent || "#38f2dc").getHex(), {
      opacity: 0.92,
      emissiveIntensity: 1.35,
    });
    const crownGrp = new THREE.Group();
    crownGrp.position.set(0, 0.78, 0);
    crownGrp.add(
      mesh(trackGeo(bag, new THREE.TorusGeometry(0.24, 0.028, 8, 20)), crownViolet, [0, 0, 0], [Math.PI / 2, 0, 0]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.058, 0.22, 4)), crownCyan, [0, 0.11, 0.22]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.046, 0.16, 4)), crownViolet, [-0.17, 0.08, 0.15], [0, 0, 0.2]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.046, 0.16, 4)), crownViolet, [0.17, 0.08, 0.15], [0, 0, -0.2]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.042, 0.14, 4)), crownCyan, [-0.22, 0.07, -0.05], [0, 0, 0.25]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.042, 0.14, 4)), crownCyan, [0.22, 0.07, -0.05], [0, 0, -0.25]),
    );
    headSocket.add(crownGrp);
  } else if (recipe.headwear === "beanie") {
    const knitMat = matteFabricMat(bag, recipe.headwearColor, "knit");
    const cuffMat = matteFabricMat(bag, recipe.headwearAccent ?? recipe.headwearColor, "knit");
    const hairBangMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({
        color: recipe.hairColor,
        roughness: 0.56,
        metalness: 0.02,
        envMapIntensity: 0.34,
      }),
    );
    const sideLockGeo = trackGeo(bag, new THREE.CapsuleGeometry(0.068, 0.16, 6, 10));
    const frontLockGeo = trackGeo(bag, new THREE.ConeGeometry(0.092, 0.23, 7));
    headSocket.add(
      // Lush multi-lock streetwear bangs & side hair framing cheeks cleanly beneath the beanie!
      mesh(frontLockGeo, hairBangMat, [-0.14, 0.44, 0.24], [0.46, 0.18, 0.68]),
      mesh(frontLockGeo, hairBangMat, [0.0, 0.45, 0.27], [0.54, 0.04, 0.35]),
      mesh(frontLockGeo, hairBangMat, [0.14, 0.44, 0.24], [0.46, -0.14, -0.45]),
      mesh(sideLockGeo, hairBangMat, [-0.27, 0.27, 0.08], [0.08, 0, 0.22]),
      mesh(sideLockGeo, hairBangMat, [0.27, 0.27, 0.08], [0.08, 0, -0.22]),
      // Oversized loose streetwear beanie perched stylishly high & back on the crown
      mesh(
        trackGeo(bag, new THREE.SphereGeometry(0.358, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)),
        knitMat,
        [0, 0.415, -0.055],
        [-0.4, 0, 0],
        [1.06, 1.18, 1.12],
        inkMat,
        1.05,
      ),
      // Thick chunky folded streetwear cuff rim
      mesh(
        trackGeo(bag, new THREE.TorusGeometry(0.328, 0.072, 10, 22)),
        cuffMat,
        [0, 0.495, -0.025],
        [Math.PI / 2 - 0.38, 0, 0],
        [1.06, 1.04, 1.0],
        inkMat,
        1.06,
      ),
    );
  } else if (recipe.headwear === "fox-hood") {
    const fleeceMat = matteFabricMat(bag, recipe.headwearColor);
    const crystalMat = emissiveCrystalMat(bag, recipe.headwearAccent ?? "#92e4ff", "#a5ecff", 0.85);
    // Open-front plush hood hemisphere facing +Z (rotated -PI/2 around X so opening points straight forward!)
    headSocket.add(
      mesh(
        trackGeo(bag, new THREE.SphereGeometry(0.365, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        fleeceMat,
        [0, 0.31, -0.02],
        [-Math.PI / 2, 0, 0],
        [1.05, 1.05, 1.04],
      ),
      mesh(
        trackGeo(bag, new THREE.TorusGeometry(0.335, 0.056, 12, 24)),
        fleeceMat,
        [0, 0.31, 0.09],
        [0, 0, 0],
        [1.04, 1.04, 0.9],
      ),
    );
    // Oversized plush fox ears with translucent ice-crystal ear tips!
    const makeFoxEar = (side: -1 | 1) => {
      const g = new THREE.Group();
      g.position.set(side * 0.22, 0.6, 0.01);
      g.rotation.z = -side * 0.24;
      g.add(mesh(trackGeo(bag, new THREE.ConeGeometry(0.115, 0.26, 8)), fleeceMat, [0, 0.1, 0]));
      g.add(mesh(trackGeo(bag, new THREE.ConeGeometry(0.065, 0.16, 6)), crystalMat, [0, 0.18, 0.025]));
      return g;
    };
    const earL = makeFoxEar(-1);
    const earR = makeFoxEar(1);
    headSocket.add(earL, earR);
    springTargets.ears = [earL, earR];
  } else if (recipe.headwear === "crown") {
    const goldMat = brushedMetalMat(bag, recipe.headwearColor);
    const gemMat = emissiveCrystalMat(bag, recipe.headwearAccent ?? "#ff5864");
    headSocket.add(
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.16, 0.14, 0.11, 8)), goldMat, [0, 0.66, 0]),
      mesh(trackGeo(bag, new THREE.OctahedronGeometry(0.045)), gemMat, [0, 0.67, 0.15]),
    );
  }

  // FaceFrontAttachment modular accessories (stealth angular cyber half-mask, shades, neon visor)
  if (recipe.faceAccessory === "cyber-mask") {
    const maskMat = brushedMetalMat(bag, recipe.faceAccessoryColor || "#141826");
    const trimMat = makeTransNeonBrickMaterial(new THREE.Color(recipe.eyeColor || "#a855f7").getHex(), {
      opacity: 0.92,
      emissiveIntensity: 1.15,
    });
    faceFrontSocket.add(
      // Sleek angular V-shaped lower stealth tactical mask hugging jawline cleanly
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.44, 0.19, 0.14, 2, 0.055)), maskMat, [0, -0.1, 0.01]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.18, 0.17, 0.1, 2, 0.035)), maskMat, [0, -0.1, 0.055]),
      // Glowing slim horizontal intake grille (replaces eye-like circles!)
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.15, 0.022, 0.03, 1, 0.008)), trimMat, [0, -0.08, 0.105]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.11, 0.02, 0.03, 1, 0.008)), trimMat, [0, -0.125, 0.102]),
      // Side-mounted angular cheek filter pods (facing sideways, never forward like eyes!)
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.048, 0.054, 0.07, 10)), maskMat, [-0.21, -0.1, 0.01], [0, 0, Math.PI / 2]),
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.048, 0.054, 0.07, 10)), maskMat, [0.21, -0.1, 0.01], [0, 0, Math.PI / 2]),
    );
  } else if (recipe.faceAccessory === "shades") {
    const frameMat = brushedMetalMat(bag, "#090d16");
    const lensMat = darkVisorMat(bag);
    faceFrontSocket.add(
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.48, 0.13, 0.06, 2, 0.02)), frameMat, [0, 0.02, 0.02]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.19, 0.095, 0.03, 1, 0.015)), lensMat, [-0.115, 0.02, 0.042]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.19, 0.095, 0.03, 1, 0.015)), lensMat, [0.115, 0.02, 0.042]),
    );
  } else if (recipe.faceAccessory === "visor") {
    const visorMat = makeTransNeonBrickMaterial(new THREE.Color(recipe.faceAccessoryColor || "#22d3ee").getHex(), {
      opacity: 0.78,
      emissiveIntensity: 1.15,
    });
    faceFrontSocket.add(
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.54, 0.15, 0.14, 2, 0.04)), visorMat, [0, 0.025, 0.01]),
    );
  }

  // Hot-plug Meshy-7 4-channel PBR Flagship Sculpted Heads (Wolf-Cut Cyber OR Galaxy Overlord)!
  const wantsGalaxyOverlordSculpt =
    recipe.headwear === "galaxy-crown" && recipe.faceAccessory === "cyber-mask";
  const wantsWolfCyberSculpt =
    !wantsGalaxyOverlordSculpt &&
    recipe.hairKind === "wolf-cut" &&
    recipe.headwear === "cyber-goggles" &&
    (!recipe.faceAccessory || recipe.faceAccessory === "none") &&
    recipe.hairColor.toLowerCase() === "#141720";

  if (wantsGalaxyOverlordSculpt && hasSculptedPart("head:galaxy-overlord")) {
    const fallbackNodes = [
      ...headPivot.children.slice(humanBeforePivot),
      ...headSocket.children.slice(humanBeforeSocket),
      ...faceFrontSocket.children,
    ];
    mountSculptedPartIntoSlot("head:galaxy-overlord", headPivot, fallbackNodes, {
      targetHeight: 0.98,
      offset: [0, -0.145, 0.0],
      pivot: "bottom",
      minRoughness: 0.36,
      emissiveBoost: 0.22,
    });
  } else if (wantsWolfCyberSculpt && hasSculptedPart("head:wolf-cyber")) {
    const fallbackNodes = [
      ...headPivot.children.slice(humanBeforePivot),
      ...headSocket.children.slice(humanBeforeSocket),
    ];
    mountSculptedPartIntoSlot("head:wolf-cyber", headPivot, fallbackNodes, {
      targetHeight: 0.86,
      offset: [0, -0.155, 0.0],
      pivot: "bottom",
      minRoughness: 0.42,
    });
  }

  return faceCtrl;
}

function buildBackAccessory(
  bag: DisposalBag,
  recipe: ToyAvatarRecipe,
  backSocket: THREE.Group,
  springTargets: AvatarRigParts["springTargets"],
): void {
  if (recipe.backKind === "none") return;

  const wrap = new THREE.Group();
  if (recipe.backKind === "greatblade") {
    // Sculpted obsidian-titanium floating greatblade with crimson crystal runes (zero clipping!)
    const metalMat = brushedMetalMat(bag, "#a9b4c4");
    const bladeMat = satinTrimMat(bag, recipe.backColor);
    const glowMat = emissiveCrystalMat(bag, recipe.backGlow ?? "#ff4838", recipe.backGlow ?? "#ff4838", 0.94);

    const bladeGroup = new THREE.Group();
    bladeGroup.position.set(0.02, 0.18, -0.02);
    bladeGroup.rotation.z = 0.62;
    // Pommel & hilt rising heroically above left/right shoulder
    bladeGroup.add(
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.026, 0.028, 0.3, 10)), metalMat, [0, 0.44, 0]),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.046, 10, 10)), metalMat, [0, 0.59, 0]),
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.26, 0.065, 0.065)), metalMat, [0, 0.28, 0]),
    );
    // Broad obsidian blade + glowing energy edge & rune core
    bladeGroup.add(
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.16, 0.84, 0.036)), bladeMat, [0, -0.16, 0]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.11, 0.24, 4)), bladeMat, [0, -0.7, 0], [Math.PI, Math.PI / 4, 0], [1.0, 1.0, 0.35]),
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.195, 0.8, 0.018)), glowMat, [0, -0.17, 0]),
      mesh(trackGeo(bag, new THREE.OctahedronGeometry(0.055)), glowMat, [0, 0.14, 0.024]),
    );
    wrap.add(bladeGroup);
    if (hasSculptedPart("back:crimson-greatblade")) {
      mountSculptedPartIntoSlot("back:crimson-greatblade", wrap, [bladeGroup], {
        targetHeight: 1.38,
        offset: [0.02, 0.14, -0.05],
        rotationZ: -0.56,
        pivot: "center",
        emissiveBoost: 0.28,
      });
    }
  } else if (recipe.backKind === "cyan-mini-wings") {
    // Hero #1 sleek translucent faceted electric-cyan crystal mini-wings!
    const wingMat = makeTransNeonBrickMaterial(new THREE.Color(recipe.backColor || "#22d3ee").getHex(), {
      opacity: 0.86,
      emissiveIntensity: 1.18,
    });
    const bladeGeo = trackGeo(bag, new THREE.ConeGeometry(0.085, 0.42, 4));
    const makeMiniWing = (side: -1 | 1) => {
      const w = new THREE.Group();
      w.position.set(side * 0.1, 0.08, -0.02);
      w.add(
        mesh(bladeGeo, wingMat, [side * 0.22, 0.14, -0.04], [0.18, 0, -side * 1.12], [0.85, 1.05, 0.42]),
        mesh(bladeGeo, wingMat, [side * 0.2, 0.0, -0.02], [0.12, 0, -side * 1.48], [0.75, 0.88, 0.38]),
        mesh(bladeGeo, wingMat, [side * 0.14, -0.1, 0.0], [0.06, 0, -side * 1.88], [0.65, 0.68, 0.35]),
      );
      return w;
    };
    wrap.add(makeMiniWing(-1), makeMiniWing(1));
  } else if (recipe.backKind === "galaxy-wings") {
    // Hero #4 dramatic layered electric-violet & cyan translucent cosmic crystal wings!
    const violetWingMat = makeTransNeonBrickMaterial(new THREE.Color(recipe.backColor || "#a855f7").getHex(), {
      opacity: 0.86,
      emissiveIntensity: 1.32,
    });
    const cyanWingMat = makeTransNeonBrickMaterial(new THREE.Color(recipe.backGlow || "#38f2dc").getHex(), {
      opacity: 0.9,
      emissiveIntensity: 1.38,
    });
    const bigShardGeo = trackGeo(bag, new THREE.ConeGeometry(0.105, 0.64, 4));
    const makeGalaxyWing = (side: -1 | 1) => {
      const w = new THREE.Group();
      w.position.set(side * 0.1, 0.1, -0.02);
      w.add(
        mesh(bigShardGeo, cyanWingMat, [side * 0.3, 0.24, -0.06], [0.22, 0, -side * 0.95], [0.9, 1.12, 0.36]),
        mesh(bigShardGeo, violetWingMat, [side * 0.34, 0.1, -0.04], [0.16, 0, -side * 1.25], [0.86, 1.0, 0.36]),
        mesh(bigShardGeo, cyanWingMat, [side * 0.3, -0.05, -0.02], [0.1, 0, -side * 1.56], [0.8, 0.86, 0.34]),
        mesh(bigShardGeo, violetWingMat, [side * 0.22, -0.16, 0.0], [0.05, 0, -side * 1.9], [0.7, 0.68, 0.32]),
      );
      return w;
    };
    const fallbackWingL = makeGalaxyWing(-1);
    const fallbackWingR = makeGalaxyWing(1);
    wrap.add(fallbackWingL, fallbackWingR);
    if (hasSculptedPart("back:galaxy-wings")) {
      mountSculptedPartIntoSlot("back:galaxy-wings", wrap, [fallbackWingL, fallbackWingR], {
        targetWidth: 1.58,
        offset: [0, 0.14, -0.06],
        pivot: "center",
        emissiveBoost: 0.42,
      });
    }
  } else if (recipe.backKind === "crystal-wings") {
    // Translucent ice-crystal mini star wings
    const wingMat = emissiveCrystalMat(bag, recipe.backColor, recipe.backGlow ?? "#8be4ff", 0.78);
    const shardGeo = trackGeo(bag, new THREE.ConeGeometry(0.11, 0.42, 5));
    const makeWing = (side: -1 | 1) => {
      const w = new THREE.Group();
      w.position.set(side * 0.08, 0.06, -0.02);
      w.add(
        mesh(shardGeo, wingMat, [side * 0.2, 0.12, -0.04], [0.15, 0, -side * 1.15]),
        mesh(shardGeo, wingMat, [side * 0.18, -0.06, -0.02], [0.1, 0, -side * 1.65], [0.82, 0.78, 0.82]),
      );
      return w;
    };
    wrap.add(makeWing(-1), makeWing(1));
  } else if (recipe.backKind === "jetpack") {
    const metalMat = brushedMetalMat(bag, recipe.backColor);
    const glowMat = emissiveCrystalMat(bag, recipe.backGlow ?? "#3be8ff", recipe.backGlow ?? "#3be8ff", 0.95);
    const podGeo = trackGeo(bag, new THREE.CapsuleGeometry(0.078, 0.18, 8, 12));
    const fallbackPack = new THREE.Group();
    fallbackPack.add(
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.22, 0.2, 0.1)), metalMat, [0, 0.02, -0.02]),
      mesh(podGeo, metalMat, [-0.11, 0.02, -0.05]),
      mesh(podGeo, metalMat, [0.11, 0.02, -0.05]),
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.055, 0.072, 0.05, 12)), glowMat, [-0.11, -0.14, -0.05]),
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.055, 0.072, 0.05, 12)), glowMat, [0.11, -0.14, -0.05]),
    );
    wrap.add(fallbackPack);
    if (hasSculptedPart("back:aero-jetpack")) {
      mountSculptedPartIntoSlot("back:aero-jetpack", wrap, [fallbackPack], {
        targetHeight: 0.56,
        offset: [0, 0.04, -0.08],
        rotationY: Math.PI,
        pivot: "center",
        emissiveBoost: 0.18,
      });
    }
  }

  backSocket.add(wrap);
  springTargets.back = wrap;
}

function buildShoulderPet(
  bag: DisposalBag,
  recipe: ToyAvatarRecipe,
  petSocket: THREE.Group,
  springTargets: AvatarRigParts["springTargets"],
): void {
  if (recipe.petKind === "none") return;

  const pet = new THREE.Group();
  if (recipe.petKind === "cloud-ghost") {
    const cloudMat = emissiveCrystalMat(bag, recipe.petColor, recipe.petGlow ?? "#d9f4ff", 0.95);
    const eyeMat = matteFabricMat(bag, "#1e2430");
    const fallbackGhost = new THREE.Group();
    fallbackGhost.add(
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.11, 14, 12)), cloudMat, [0, 0, 0], undefined, [1.18, 0.95, 0.96]),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.068, 10, 10)), cloudMat, [-0.085, -0.03, 0]),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.068, 10, 10)), cloudMat, [0.085, -0.03, 0]),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.016, 8, 8)), eyeMat, [-0.036, 0.015, 0.098]),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.016, 8, 8)), eyeMat, [0.036, 0.015, 0.098]),
    );
    pet.add(fallbackGhost);
    if (hasSculptedPart("pet:cloud-ghost")) {
      mountSculptedPartIntoSlot("pet:cloud-ghost", pet, [fallbackGhost], {
        targetHeight: 0.36,
        offset: [0.02, 0.04, 0],
        pivot: "center",
        minRoughness: 0.38,
      });
    }
  } else if (recipe.petKind === "flame-fox") {
    const bodyMat = satinTrimMat(bag, recipe.petColor);
    const glowMat = emissiveCrystalMat(bag, recipe.petGlow ?? "#ffae34", recipe.petGlow ?? "#ffae34", 0.96);
    const fallbackFox = new THREE.Group();
    fallbackFox.add(
      mesh(trackGeo(bag, new THREE.OctahedronGeometry(0.105, 0)), bodyMat, [0, 0.02, 0], [0.1, 0, 0], [0.95, 1.0, 1.15]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.044, 0.11, 4)), bodyMat, [-0.055, 0.12, 0.01], [0, 0, 0.25]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.044, 0.11, 4)), bodyMat, [0.055, 0.12, 0.01], [0, 0, -0.25]),
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.062, 0.17, 5)), glowMat, [0, -0.02, -0.14], [-1.1, 0, 0]),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.018, 8, 8)), glowMat, [-0.038, 0.028, 0.095]),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.018, 8, 8)), glowMat, [0.038, 0.028, 0.095]),
    );
    pet.add(fallbackFox);
    if (hasSculptedPart("pet:flame-fox")) {
      mountSculptedPartIntoSlot("pet:flame-fox", pet, [fallbackFox], {
        targetHeight: 0.42,
        offset: [0.04, 0.05, 0],
        pivot: "center",
        minRoughness: 0.45,
        emissiveBoost: 0.14,
      });
    }
  } else {
    const shellMat = brushedMetalMat(bag, "#f0f4f8");
    const glowMat = emissiveCrystalMat(bag, recipe.petGlow ?? "#5ef2d6");
    pet.add(
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.095, 14, 12)), shellMat),
      mesh(trackGeo(bag, new THREE.SphereGeometry(0.055, 10, 10)), glowMat, [0, 0, 0.058]),
    );
  }

  petSocket.add(pet);
  springTargets.pet = pet;
}

export function buildToyAvatarRig(
  bag: DisposalBag,
  recipe: ToyAvatarRecipe,
): { rig: AvatarRigParts; sockets: AvatarSockets; face: FaceTextureController } {
  const root = new THREE.Group();
  root.name = "MixelToyAvatar";

  const hips = new THREE.Group();
  // Direction A+ 3.3-head gender-neutral sporty street-toy proportions (taller athletic legs & crisp beveled torso!)
  hips.position.set(0, 0.62, 0);
  root.add(hips);

  const torso = new THREE.Group();
  hips.add(torso);

  const springTargets: AvatarRigParts["springTargets"] = {};

  // Materials (authentic textured heather fleece, washed denim jeans & soft flocked vinyl mittens!)
  const isBlindBox = Boolean(recipe.headKind && recipe.headKind !== "default");
  const inkMat = cartoonOutlineMat(bag);
  const skinMat =
    isBlindBox
      ? vinylSkinMat(bag, recipe.headKind === "shark-rook" || recipe.headKind === "frog-moss" ? "#cbd5e1" : recipe.skinColor)
      : recipe.body === "orbbot"
        ? brushedMetalMat(bag, recipe.skinColor)
        : vinylSkinMat(bag, recipe.skinColor);
  const useClassicShirt = Boolean(recipe.shirtPattern && recipe.shirtPattern !== "solid");
  const topPrimaryMat =
    recipe.topKind === "galaxy-armor"
      ? createClassicShirtMat(bag, recipe.topPrimary, recipe.topAccent, "galaxy-nebula")
      : useClassicShirt
        ? createClassicShirtMat(bag, recipe.topPrimary, recipe.topAccent, recipe.shirtPattern)
        : recipe.topKind === "mech-vest"
          ? brushedMetalMat(bag, recipe.topPrimary)
          : matteFabricMat(bag, recipe.topPrimary, "hoodie");
  const topSecondaryMat =
    recipe.topKind === "tech-bomber" || recipe.topKind === "galaxy-armor"
      ? satinTrimMat(bag, recipe.topSecondary)
      : matteFabricMat(bag, recipe.topSecondary, "hoodie");
  const accentMat =
    recipe.topKind === "tech-bomber" || recipe.topKind === "street-harness"
      ? brushedMetalMat(bag, recipe.topAccent)
      : satinTrimMat(bag, recipe.topAccent);
  const bottomMat =
    recipe.topKind === "galaxy-armor"
      ? createClassicShirtMat(bag, recipe.bottomColor, recipe.topAccent, "galaxy-nebula")
      : matteFabricMat(bag, recipe.bottomColor, "denim");
  const shoePrimaryMat = vinylSkinMat(bag, recipe.shoePrimary);
  const shoeAccentMat = vinylSkinMat(bag, recipe.shoeAccent);

  // Sculpted Neo-Blocky RoundedBox streetwear jacket (crisp broad streetwear shoulders!)
  const torsoGeo = trackGeo(bag, new RoundedBoxGeometry(0.51, 0.55, 0.34, 2, 0.068));
  torso.add(
    mesh(torsoGeo, topPrimaryMat, [0, 0.275, 0]),
    // Crisp lower jacket hem rib cuff separating hoodie from techwear cargo pants
    mesh(
      trackGeo(bag, new RoundedBoxGeometry(0.52, 0.075, 0.35, 1, 0.024)),
      topSecondaryMat,
      [0, 0.03, 0],
    ),
  );
  if (isBlindBox || recipe.topKind === "street-harness") {
    // Signature OpenGame/Y2K matte streetwear zip-hoodie + tactical harness straps & buckle!
    const strapMat = matteFabricMat(bag, recipe.topSecondary || "#111622", "denim");
    const zipMat = brushedMetalMat(bag, "#cbd5e1");
    torso.add(
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.056, 0.49, 0.365, 1, 0.015)), strapMat, [-0.145, 0.285, 0]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.056, 0.49, 0.365, 1, 0.015)), strapMat, [0.145, 0.285, 0]),
      // Horizontal tactical chest strap + center metallic buckle
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.32, 0.048, 0.038, 1, 0.012)), strapMat, [0, 0.36, 0.172]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.075, 0.064, 0.048, 1, 0.012)), zipMat, [0, 0.36, 0.178]),
      // Clean metallic front zip + kangaroo pockets + folded back hood
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.018, 0.44, 0.025)), zipMat, [0, 0.25, 0.168]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.31, 0.14, 0.055, 1, 0.02)), strapMat, [0, 0.125, 0.158]),
      mesh(trackGeo(bag, new THREE.TorusGeometry(0.145, 0.045, 8, 16)), topPrimaryMat, [0, 0.535, 0], [Math.PI / 2, 0, 0]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.34, 0.18, 0.15, 1, 0.04)), topPrimaryMat, [0, 0.46, -0.175], [0.22, 0, 0]),
    );
  }

  // Outfit signature front & back detailing
  if (recipe.topKind === "galaxy-armor") {
    const coreGlow = makeTransNeonBrickMaterial(new THREE.Color(recipe.topAccent || "#38f2dc").getHex(), {
      opacity: 0.94,
      emissiveIntensity: 1.4,
    });
    const trimGlow = makeTransNeonBrickMaterial(new THREE.Color(recipe.topSecondary || "#a855f7").getHex(), {
      opacity: 0.9,
      emissiveIntensity: 1.15,
    });
    torso.add(
      // Glowing hexagonal chest power core + beveled cyber armor chest-plate & shoulder guards
      mesh(trackGeo(bag, new THREE.OctahedronGeometry(0.068, 0)), coreGlow, [0, 0.32, 0.175], [0, 0, 0], [0.85, 1.2, 0.45]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.36, 0.04, 0.36, 1, 0.012)), trimGlow, [0, 0.44, 0]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.16, 0.1, 0.24, 1, 0.025)), topSecondaryMat, [-0.28, 0.5, 0], [0, 0, 0.22]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.16, 0.1, 0.24, 1, 0.025)), topSecondaryMat, [0.28, 0.5, 0], [0, 0, -0.22]),
    );
  } else if (recipe.topKind === "hoodie" && !isBlindBox) {
    torso.add(
      // Playful minimalist street pizza-slice chest badge (iconic goofy Roblox/street-toy energy!)
      mesh(trackGeo(bag, new THREE.ConeGeometry(0.095, 0.17, 3)), accentMat, [0, 0.31, 0.155], [Math.PI, 0, 0], [1, 1, 0.22]),
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.14, 0.032, 0.035)), topSecondaryMat, [0, 0.39, 0.158]),
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.28, 0.13, 0.06)), bottomMat, [0, 0.12, 0.15]),
      mesh(trackGeo(bag, new THREE.TorusGeometry(0.14, 0.046, 10, 18)), topPrimaryMat, [0, 0.53, 0], [Math.PI / 2, 0, 0]),
      // Sculpted folded hood resting on upper back (signature 3rd-person street silhouette!)
      mesh(
        trackGeo(bag, new THREE.BoxGeometry(0.32, 0.18, 0.15)),
        topPrimaryMat,
        [0, 0.46, -0.17],
        [0.24, 0, 0],
        undefined,
        inkMat,
        1.09,
      ),
    );
  } else if (recipe.topKind === "tech-bomber") {
    // Rich layered streetwear collar, metallic front zipper & gold chest badges
    torso.add(
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.15, 0.17, 0.1, 16)), bottomMat, [0, 0.45, 0]),
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.032, 0.42, 0.04)), accentMat, [0, 0.22, 0.215]),
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.085, 0.03, 0.04)), topSecondaryMat, [-0.11, 0.34, 0.2], [0, 0, -0.35]),
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.085, 0.03, 0.04)), topSecondaryMat, [0.11, 0.34, 0.2], [0, 0, 0.35]),
    );
  } else if (recipe.topKind === "plush-parka") {
    // Cozy knitted scarf wrapping the neck + dangling scarf tail!
    const scarfMat = matteFabricMat(bag, recipe.topSecondary);
    torso.add(
      mesh(trackGeo(bag, new THREE.TorusGeometry(0.185, 0.068, 12, 22)), scarfMat, [0, 0.41, 0.01], [Math.PI / 2, 0, 0]),
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.26, 0.13, 0.09)), scarfMat, [0, 0.11, 0.18]),
    );
    const scarfTail = mesh(trackGeo(bag, new THREE.BoxGeometry(0.095, 0.2, 0.045)), scarfMat, [0.05, 0.26, 0.22], [0.15, 0, -0.1]);
    torso.add(scarfTail);
    springTargets.scarfTail = scarfTail;
  } else if (recipe.topKind === "mech-vest") {
    const glowMat = emissiveCrystalMat(bag, recipe.topAccent, recipe.topAccent, 0.95);
    torso.add(
      mesh(trackGeo(bag, new THREE.BoxGeometry(0.32, 0.32, 0.09)), topSecondaryMat, [0, 0.24, 0.16]),
      mesh(trackGeo(bag, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14)), glowMat, [0, 0.27, 0.22], [Math.PI / 2, 0, 0]),
    );
  }

  // Head pivot + head/face/neck sockets (Mixel Neo-Blocky 3.0 heroic 3.0-head proportions!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0);
  headPivot.scale.setScalar(isBlindBox ? 0.98 : 0.88);
  torso.add(headPivot);

  const headSocket = new THREE.Group();
  headSocket.name = "socket_head";
  headPivot.add(headSocket);

  const faceFrontSocket = new THREE.Group();
  faceFrontSocket.name = "socket_faceFront";
  faceFrontSocket.position.set(0, 0.3, 0.26);
  headPivot.add(faceFrontSocket);

  const neckSocket = new THREE.Group();
  neckSocket.name = "socket_neck";
  neckSocket.position.set(0, 0.54, 0);
  torso.add(neckSocket);

  const face = buildHead(bag, recipe, headPivot, headSocket, faceFrontSocket, springTargets, inkMat);

  // Arms + Closed Rounded Block-Fist Hands (100% ZERO LEGO C-claw IP risk, matches Neo-Blocky 4-Hero Lineup!)
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 0.48, 0);
    const sleeveMat = recipe.topKind === "tech-bomber" ? topSecondaryMat : topPrimaryMat;
    const handMat = recipe.topKind === "galaxy-armor" || recipe.headKind === "shark-rook" ? matteFabricMat(bag, "#1b2030") : skinMat;
    const sleeveGeo = trackGeo(bag, new RoundedBoxGeometry(0.178, 0.38, 0.184, 2, 0.052));
    const fistGeo = trackGeo(bag, new RoundedBoxGeometry(0.148, 0.142, 0.156, 2, 0.042));
    const thumbGeo = trackGeo(bag, new RoundedBoxGeometry(0.062, 0.068, 0.072, 1, 0.022));
    pivot.add(
      mesh(sleeveGeo, sleeveMat, [side * 0.02, -0.18, 0], [0, 0, side * 0.07]),
      mesh(trackGeo(bag, new RoundedBoxGeometry(0.184, 0.058, 0.19, 1, 0.02)), topSecondaryMat, [side * 0.036, -0.36, 0]),
      // Crisp closed rounded block-fist + inner thumb block
      mesh(fistGeo, handMat, [side * 0.045, -0.445, 0.01]),
      mesh(thumbGeo, handMat, [side * -0.015, -0.44, 0.068]),
    );
    const handSocket = new THREE.Group();
    handSocket.name = side < 0 ? "socket_handL" : "socket_handR";
    handSocket.position.set(side * 0.048, -0.445, 0.085);
    pivot.add(handSocket);
    torso.add(pivot);
    return { pivot, handSocket };
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs + Baggy Cargo Side-Pockets + Chunky Multi-Tone Hypebeast Sneakers!
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.135, 0.02, 0);
    const legGeo = trackGeo(bag, new RoundedBoxGeometry(0.195, 0.44, 0.215, 2, 0.048));
    const pocketGeo = trackGeo(bag, new RoundedBoxGeometry(0.055, 0.16, 0.145, 1, 0.018));
    const shoeUpperGeo = trackGeo(bag, new RoundedBoxGeometry(0.215, 0.135, 0.305, 2, 0.042));
    const shoeSoleGeo = trackGeo(bag, new RoundedBoxGeometry(0.228, 0.065, 0.335, 1, 0.022));
    const toeCapGeo = trackGeo(bag, new RoundedBoxGeometry(0.185, 0.055, 0.1, 1, 0.02));
    pivot.add(
      mesh(legGeo, bottomMat, [0, -0.24, 0]),
      mesh(pocketGeo, bottomMat, [side * 0.098, -0.22, 0.01]),
      mesh(shoeUpperGeo, shoePrimaryMat, [0, -0.52, 0.04]),
      mesh(toeCapGeo, shoeAccentMat, [0, -0.505, 0.155]),
      mesh(shoeSoleGeo, shoeAccentMat, [0, -0.59, 0.05]),
    );
    hips.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Standardized zero-clipping sockets (Full 11-socket Roblox-grade Modular Avatar architecture!)
  const backSocket = new THREE.Group();
  backSocket.name = "socket_back";
  backSocket.position.set(0, 0.29, -0.25);
  torso.add(backSocket);

  const waistSocket = new THREE.Group();
  waistSocket.name = "socket_waist";
  waistSocket.position.set(0, 0.02, 0);
  hips.add(waistSocket);

  const carrySocket = new THREE.Group();
  carrySocket.name = "socket_carry";
  carrySocket.position.set(0, 0.24, 0.34);
  torso.add(carrySocket);

  const shoulderPetSocket = new THREE.Group();
  shoulderPetSocket.name = "socket_shoulderPet";
  shoulderPetSocket.position.set(0.46, 0.86, 0.04);
  torso.add(shoulderPetSocket);

  const trailSocket = new THREE.Group();
  trailSocket.name = "socket_trail";
  trailSocket.position.set(0, 0.06, -0.16);
  root.add(trailSocket);

  const footAuraSocket = new THREE.Group();
  footAuraSocket.name = "socket_footAura";
  footAuraSocket.position.set(0, 0.02, 0);
  root.add(footAuraSocket);

  if (recipe.auraKind && recipe.auraKind !== "none") {
    const auraColors: Record<Exclude<NonNullable<ToyAvatarRecipe["auraKind"]>, "none">, [number, number]> = {
      "neon-lime-cyan": [0x84ff2e, 0x22f3ff],
      "cyan-ring": [0x22f3ff, 0x38bdf8],
      "violet-pulse": [0xc084fc, 0x38f2dc],
      "gold-jackpot": [0xfacc15, 0xf97316],
    };
    const [colA, colB] = auraColors[recipe.auraKind];
    const ring = createSegmentedNeonBrickRing(colA, colB, 0.56, 0.72, 12);
    ring.scale.setScalar(0.85);
    footAuraSocket.add(ring);
  }

  buildBackAccessory(bag, recipe, backSocket, springTargets);
  buildShoulderPet(bag, recipe, shoulderPetSocket, springTargets);

  return {
    rig: { root, hips, torso, headPivot, armL: leftArm.pivot, armR: rightArm.pivot, legL, legR, springTargets },
    sockets: {
      head: headSocket,
      faceFront: faceFrontSocket,
      neck: neckSocket,
      back: backSocket,
      waist: waistSocket,
      handR: rightArm.handSocket,
      handL: leftArm.handSocket,
      carry: carrySocket,
      shoulderPet: shoulderPetSocket,
      trail: trailSocket,
      footAura: footAuraSocket,
    },
    face,
  };
}
