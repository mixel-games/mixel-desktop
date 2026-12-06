import type { AvatarActionState, AvatarExpression, AvatarRigParts } from "./types";
import type { FaceTextureController } from "./face";

export interface AvatarAnimator {
  setAction(action: AvatarActionState): void;
  getAction(): AvatarActionState;
  setExpression(expression: AvatarExpression): void;
  setLookTarget(yawRad: number, pitchRad?: number): void;
  update(dtSec: number, moveSpeedNormalized?: number): void;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function createAvatarAnimator(
  rig: AvatarRigParts,
  face: FaceTextureController,
  initialExpression: AvatarExpression,
): AvatarAnimator {
  let action: AvatarActionState = "idle";
  let baseExpression: AvatarExpression = initialExpression;
  let elapsed = 0;
  let actionTime = 0;
  let blinkTimer = 2.4 + Math.random() * 2.2;
  let blinkHold = 0;
  let lookYaw = 0;
  let lookPitch = 0;
  let petPhase = Math.random() * Math.PI * 2;

  const baseHipY = rig.hips.position.y;

  return {
    setAction(next) {
      if (next !== action) {
        action = next;
        actionTime = 0;
      }
    },
    getAction() {
      return action;
    },
    setExpression(next) {
      baseExpression = next;
      if (blinkHold <= 0) face.setExpression(next);
    },
    setLookTarget(yawRad, pitchRad = 0) {
      lookYaw = Math.max(-0.65, Math.min(0.65, yawRad));
      lookPitch = Math.max(-0.35, Math.min(0.35, pitchRad));
    },
    update(dtSec, moveSpeedNormalized = 1) {
      const dt = Math.min(0.05, Math.max(0.001, dtSec));
      elapsed += dt;
      actionTime += dt;

      // Natural periodic blinking
      if (blinkHold > 0) {
        blinkHold -= dt;
        if (blinkHold <= 0) face.setExpression(baseExpression);
      } else {
        blinkTimer -= dt;
        if (blinkTimer <= 0) {
          blinkHold = 0.12;
          blinkTimer = 2.8 + Math.random() * 2.8;
          face.setExpression("blink");
        }
      }

      const speed = Math.max(0.25, Math.min(2.0, moveSpeedNormalized));
      let hipY = baseHipY;
      let torsoPitch = 0;
      let torsoYaw = 0;
      let armLX = 0;
      let armRX = 0;
      let armLZ = 0.08;
      let armRZ = -0.08;
      let legLX = 0;
      let legRX = 0;

      if (action === "idle") {
        const breathe = Math.sin(elapsed * 2.6);
        hipY = baseHipY + breathe * 0.014;
        armLZ = 0.1 + breathe * 0.03;
        armRZ = -0.1 - breathe * 0.03;
      } else if (action === "walk" || action === "run") {
        const freq = action === "run" ? 11.5 * speed : 7.5 * speed;
        const amp = action === "run" ? 0.78 : 0.48;
        const cycle = elapsed * freq;
        const s = Math.sin(cycle);
        hipY = baseHipY + Math.abs(Math.cos(cycle)) * (action === "run" ? 0.065 : 0.03);
        torsoPitch = action === "run" ? 0.16 : 0.06;
        torsoYaw = s * (action === "run" ? 0.12 : 0.06);
        legLX = s * amp;
        legRX = -s * amp;
        armLX = -s * amp * 0.85;
        armRX = s * amp * 0.85;
      } else if (action === "jump") {
        hipY = baseHipY + 0.08;
        torsoPitch = -0.06;
        armLX = -0.75;
        armRX = -0.75;
        armLZ = 0.35;
        armRZ = -0.35;
        legLX = 0.32;
        legRX = -0.22;
      } else if (action === "carry") {
        const cycle = elapsed * 10.5 * speed;
        const s = Math.sin(cycle);
        hipY = baseHipY + Math.abs(Math.cos(cycle)) * 0.055;
        torsoPitch = 0.08;
        legLX = s * 0.68;
        legRX = -s * 0.68;
        armLX = -1.12;
        armRX = -1.12;
        armLZ = -0.22;
        armRZ = 0.22;
      } else if (action === "swing") {
        const swingWave = Math.sin(Math.min(1, actionTime * 4.2) * Math.PI);
        torsoYaw = -0.3 + swingWave * 0.75;
        armRX = -1.55 + swingWave * 2.15;
        armRZ = -0.3;
        armLX = 0.25;
      } else if (action === "celebrate") {
        const hop = Math.abs(Math.sin(elapsed * 6.5));
        hipY = baseHipY + hop * 0.11;
        armLX = -2.45 + Math.sin(elapsed * 13) * 0.18;
        armRX = -2.45 - Math.sin(elapsed * 13) * 0.18;
        armLZ = 0.28;
        armRZ = -0.28;
        torsoYaw = Math.sin(elapsed * 4.5) * 0.2;
      }

      rig.hips.position.y = damp(rig.hips.position.y, hipY, 16, dt);
      rig.torso.rotation.x = damp(rig.torso.rotation.x, torsoPitch, 14, dt);
      rig.torso.rotation.y = damp(rig.torso.rotation.y, torsoYaw, 14, dt);
      rig.headPivot.rotation.y = damp(rig.headPivot.rotation.y, lookYaw - torsoYaw * 0.4, 12, dt);
      rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, lookPitch, 12, dt);

      rig.armL.rotation.x = damp(rig.armL.rotation.x, armLX, 16, dt);
      rig.armR.rotation.x = damp(rig.armR.rotation.x, armRX, 16, dt);
      rig.armL.rotation.z = damp(rig.armL.rotation.z, armLZ, 14, dt);
      rig.armR.rotation.z = damp(rig.armR.rotation.z, armRZ, 14, dt);
      rig.legL.rotation.x = damp(rig.legL.rotation.x, legLX, 16, dt);
      rig.legR.rotation.x = damp(rig.legR.rotation.x, legRX, 16, dt);

      // Spring-like micro-physics for ears, floating back gear, scarf & shoulder pet
      const { back, pet, ears, scarfTail } = rig.springTargets;
      if (back) {
        back.position.y = Math.sin(elapsed * 3.1) * 0.025;
        back.rotation.x = damp(back.rotation.x, action === "run" ? -0.18 : 0, 10, dt);
      }
      if (pet) {
        petPhase += dt * 2.7;
        pet.position.y = Math.sin(petPhase) * 0.065;
        pet.position.x = Math.cos(petPhase * 0.7) * 0.035;
        pet.rotation.y = Math.sin(petPhase * 0.6) * 0.28;
      }
      if (ears) {
        const earSway = Math.sin(elapsed * (action === "run" ? 11 : 3.2)) * (action === "run" ? 0.1 : 0.03);
        for (const ear of ears) ear.rotation.x = damp(ear.rotation.x, earSway, 12, dt);
      }
      if (scarfTail) {
        scarfTail.rotation.x = damp(scarfTail.rotation.x, 0.15 + (action === "run" ? 0.45 : Math.sin(elapsed * 3) * 0.06), 10, dt);
      }
    },
  };
}
