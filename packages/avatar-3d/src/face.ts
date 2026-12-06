import * as THREE from "three";
import type { AvatarExpression } from "./types";
import { trackTex, type DisposalBag } from "./materials";

export interface FaceTextureController {
  texture: THREE.CanvasTexture | null;
  setExpression(expression: AvatarExpression): void;
}

/**
 * Direction A+ (Mixel Visual v2.5) minimalist, gender-neutral, street-cool & playfully deadpan/smug faces:
 * Zero baby blush, zero giant kindergarten doll eyes — universal 10-30yo appeal & meme readability!
 */
function drawHumanFace(
  ctx: CanvasRenderingContext2D,
  skinColor: string,
  eyeColor: string,
  expression: AvatarExpression,
): void {
  ctx.save();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  // Render in logical 256x256 space onto 512x512 Retina canvas for razor-sharp 2x curves!
  ctx.scale(ctx.canvas.width / 256, ctx.canvas.height / 256);

  // Transparent decal layer (zero rectangular sticker box seam on chamfered Neo-Blocky cranium!)
  // Subtle warm contour tint only in center nose bridge
  void skinColor;
  ctx.fillStyle = "rgba(120, 74, 52, 0.24)";
  ctx.beginPath();
  ctx.moveTo(128, 145);
  ctx.lineTo(133, 154);
  ctx.lineTo(123, 154);
  ctx.closePath();
  ctx.fill();

  // Sharp, confident anime-streetwear eyebrows
  ctx.strokeStyle = "#11141c";
  ctx.lineWidth = 9.5;
  ctx.lineCap = "round";
  const drawBrow = (side: -1 | 1) => {
    const x0 = 128 + side * 18;
    const x1 = 128 + side * 66;
    let y0 = 96;
    let y1 = 85;
    if (expression === "cool") {
      y0 = 100;
      y1 = 83;
    } else if (expression === "excited") {
      y0 = 98;
      y1 = 79;
    } else if (expression === "surprised") {
      y0 = side < 0 ? 94 : 76;
      y1 = side < 0 ? 88 : 80;
    } else {
      y0 = 97;
      y1 = 85;
    }
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  drawBrow(-1);
  drawBrow(1);

  if (expression === "cool") {
    // Bold geometric cyber-street sunglasses
    ctx.fillStyle = "#090d16";
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.roundRect(44, 108, 74, 42, 9);
    ctx.roundRect(138, 108, 74, 42, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(114, 118, 28, 9);
    ctx.fillRect(20, 117, 26, 9);
    ctx.fillRect(210, 117, 26, 9);
    ctx.fillStyle = "rgba(56, 242, 220, 0.45)";
    for (const lx of [54, 148]) {
      ctx.beginPath();
      ctx.moveTo(lx + 10, 111);
      ctx.lineTo(lx + 26, 111);
      ctx.lineTo(lx + 8, 146);
      ctx.lineTo(lx - 4, 146);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Sharp anime-cool almond eyes (matches Neo-Blocky Hero #1 — confident, stylish, zero toddler roundness!)
    const drawEye = (cx: number, side: -1 | 1) => {
      const cy = 128;
      if (expression === "blink") {
        ctx.strokeStyle = "#11141c";
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.moveTo(cx - 20, cy + 2);
        ctx.quadraticCurveTo(cx, cy + 8, cx + 20, cy + 2);
        ctx.stroke();
        return;
      }

      const rx = 21;
      const ry = expression === "surprised" && side > 0 ? 18 : 14.5;

      // Crisp almond sclera
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.moveTo(cx - side * rx, cy + 2);
      ctx.quadraticCurveTo(cx, cy - ry * 1.15, cx + side * rx, cy - 3);
      ctx.quadraticCurveTo(cx, cy + ry * 1.05, cx - side * rx, cy + 2);
      ctx.closePath();
      ctx.fill();

      // Rich colored iris + dark pupil core
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.ellipse(cx + side * 1.5, cy + 1, 11.5, 11.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#0b101c";
      ctx.beginPath();
      ctx.ellipse(cx + side * 1.5, cy + 0.5, 6.8, 7.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Razor-sharp catchlight glints
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - 3.5, cy - 4.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 5.2, cy + 4.5, 2.0, 0, Math.PI * 2);
      ctx.fill();

      // Bold angular anime upper lash line (gives instant confident cool attitude!)
      ctx.strokeStyle = "#0b0e14";
      ctx.lineWidth = 7.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - side * (rx + 2), cy + 1);
      ctx.quadraticCurveTo(cx, cy - ry * 1.25, cx + side * (rx + 3), cy - 4);
      ctx.stroke();
    };
    drawEye(84, -1);
    drawEye(172, 1);
  }

  // Confident streetwear smirk (clean, cool, zero cartoon open baby smile!)
  ctx.strokeStyle = "#161a24";
  ctx.lineWidth = 6.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (expression === "cool") {
    ctx.moveTo(106, 178);
    ctx.quadraticCurveTo(132, 181, 154, 168);
    ctx.stroke();
  } else if (expression === "surprised") {
    ctx.moveTo(110, 178);
    ctx.lineTo(146, 175);
    ctx.stroke();
  } else if (expression === "excited") {
    ctx.fillStyle = "#ffffff";
    ctx.moveTo(100, 170);
    ctx.lineTo(156, 168);
    ctx.quadraticCurveTo(150, 192, 128, 192);
    ctx.quadraticCurveTo(106, 192, 100, 170);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.moveTo(106, 175);
    ctx.quadraticCurveTo(130, 183, 152, 170);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOrbBotFace(
  ctx: CanvasRenderingContext2D,
  eyeColor: string,
  expression: AvatarExpression,
): void {
  ctx.save();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.scale(ctx.canvas.width / 256, ctx.canvas.height / 256);
  const W = 256;
  const H = 256;

  ctx.beginPath();
  ctx.roundRect(14, 24, W - 28, H - 48, 56);
  ctx.clip();

  const bg = ctx.createLinearGradient(0, 20, 0, H - 20);
  bg.addColorStop(0, "#111b27");
  bg.addColorStop(1, "#05080d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const sheen = ctx.createLinearGradient(0, 20, W * 0.7, H * 0.6);
  sheen.addColorStop(0, "rgba(255,255,255,0.22)");
  sheen.addColorStop(0.45, "rgba(255,255,255,0.02)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  ctx.shadowColor = eyeColor;
  ctx.shadowBlur = 18;
  ctx.fillStyle = eyeColor;
  ctx.strokeStyle = eyeColor;
  ctx.lineWidth = 11;
  ctx.lineCap = "round";

  const drawDigitalEye = (cx: number, side: -1 | 1) => {
    const cy = 122;
    if (expression === "blink") {
      ctx.beginPath();
      ctx.moveTo(cx - 18, cy);
      ctx.lineTo(cx + 18, cy);
      ctx.stroke();
    } else if (expression === "excited") {
      // Cheeky > < kaomoji!
      ctx.beginPath();
      ctx.moveTo(cx - side * 14, cy - 14);
      ctx.lineTo(cx + side * 14, cy);
      ctx.lineTo(cx - side * 14, cy + 14);
      ctx.stroke();
    } else if (expression === "cool") {
      // Half-lidded smug cyber eyes (¬_¬)
      ctx.fillRect(cx - 18, cy - 4, 36, 16);
    } else {
      ctx.beginPath();
      ctx.roundRect(cx - 13, cy - 16, 26, 32, 9);
      ctx.fill();
    }
  };
  drawDigitalEye(86, -1);
  drawDigitalEye(170, 1);

  ctx.lineWidth = 9;
  ctx.beginPath();
  if (expression === "surprised") {
    ctx.moveTo(110, 166);
    ctx.lineTo(146, 166);
  } else {
    ctx.moveTo(108, 162);
    ctx.quadraticCurveTo(132, 176, 152, 156);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.restore();
}

export function createFaceTextureController(
  bag: DisposalBag,
  body: "human" | "orbbot",
  skinColor: string,
  eyeColor: string,
  initial: AvatarExpression,
): FaceTextureController {
  if (typeof document === "undefined") {
    return { texture: null, setExpression() {} };
  }
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { texture: null, setExpression() {} };

  const render = (expr: AvatarExpression) => {
    if (body === "orbbot") drawOrbBotFace(ctx, eyeColor, expr);
    else drawHumanFace(ctx, skinColor, eyeColor, expr);
  };
  render(initial);

  const texture = trackTex(bag, new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  texture.needsUpdate = true;

  let current = initial;
  return {
    texture,
    setExpression(next: AvatarExpression) {
      if (next === current) return;
      current = next;
      render(next);
      texture.needsUpdate = true;
    },
  };
}
