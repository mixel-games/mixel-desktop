import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/**
 * Mixel Modular 4-Channel PBR Sculpted Part Registry (`@mixel/avatar-3d`)
 *
 * Hot-plugs Meshy-7 2K 4-channel PBR (Albedo + Normal + Roughness + Metallic) sculpted GLB parts
 * directly into standardized Head / Back sockets — 100% offline sandbox CSP-safe (no fetch(blob:)!).
 */

export type SculptedPartId =
  | "head:wolf-cyber"
  | "head:cyber-neko"
  | "head:galaxy-overlord"
  | "head:frost-axolotl"
  | "head:shark-rook"
  | "head:frog-moss"
  | "back:galaxy-wings"
  | "back:crimson-greatblade"
  | "back:aero-jetpack"
  | "pet:flame-fox"
  | "pet:cloud-ghost"
  | "prop:golden-jackpot-chest"
  | "prop:cosmic-brick-whale";

export interface SculptedPartMountOptions {
  /** Target height in local rig units (headPivot local units or backSocket local units). */
  targetHeight?: number;
  /** Target width in local rig units (preferred for wide wings or whales). */
  targetWidth?: number;
  /** Offset applied after pivot alignment ([x, y, z]). */
  offset?: [number, number, number];
  /** Optional X/Y/Z rotation in radians. */
  rotationX?: number;
  rotationY?: number;
  rotationZ?: number;
  /** Pivot mode: "bottom" aligns min.y to 0 (heads/chests); "center" centers XYZ (wings/pets/whales). */
  pivot?: "bottom" | "center";
  /** Optional subtle emissive boost for glowing crystal wings, blades, or visors. */
  emissiveBoost?: number;
  /** Optional matte roughness floor for velvety flocked heads. */
  minRoughness?: number;
}

interface DecodedPbrTextures {
  byIndex: Map<number, THREE.Texture>;
  materials: Array<{
    baseColorImg?: number;
    metallicRoughnessImg?: number;
    normalImg?: number;
    emissiveImg?: number;
  }>;
}

export const DEFAULT_PUBLIC_SCULPTED_PART_URLS: Record<SculptedPartId, string> = {
  "head:wolf-cyber": "/models/avatars/part-head-wolf-cyber.glb",
  "head:cyber-neko": "/models/avatars/part-head-cyber-neko.glb",
  "head:galaxy-overlord": "/models/avatars/part-head-galaxy-overlord.glb",
  "head:frost-axolotl": "/models/avatars/part-head-frost-axolotl.glb",
  "head:shark-rook": "/models/avatars/part-head-shark-rook.glb",
  "head:frog-moss": "/models/avatars/part-head-frog-moss.glb",
  "back:galaxy-wings": "/models/avatars/part-back-galaxy-wings.glb",
  "back:crimson-greatblade": "/models/avatars/part-back-crimson-greatblade.glb",
  "back:aero-jetpack": "/models/avatars/part-back-aero-jetpack.glb",
  "pet:flame-fox": "/models/avatars/part-pet-flame-fox.glb",
  "pet:cloud-ghost": "/models/avatars/part-pet-cloud-ghost.glb",
  "prop:golden-jackpot-chest": "/models/props/prop-golden-jackpot-chest.glb",
  "prop:cosmic-brick-whale": "/models/props/prop-cosmic-brick-whale.glb",
};

const partBase64Registry = new Map<string, string>();
const partUrlRegistry = new Map<string, string>();
const parsedTemplateCache = new Map<string, Promise<THREE.Group>>();
const resolvedTemplateCache = new Map<string, THREE.Group>();
const partReadyListeners = new Set<(partId: string) => void>();
const sharedLoader = new GLTFLoader();

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const clean = b64.includes(",") ? b64.slice(b64.indexOf(",") + 1) : b64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Decodes ALL embedded glTF images directly via createImageBitmap(Blob) with exact colorSpace per channel:
 * - baseColorTexture & emissiveTexture -> SRGBColorSpace
 * - normalTexture & metallicRoughnessTexture -> NoColorSpace (linear PBR data!)
 */
async function decodeEmbeddedPbrChannels(arrayBuffer: ArrayBuffer): Promise<DecodedPbrTextures> {
  const byIndex = new Map<number, THREE.Texture>();
  const materials: DecodedPbrTextures["materials"] = [];
  if (typeof document === "undefined" && typeof createImageBitmap === "undefined") {
    return { byIndex, materials };
  }

  const view = new DataView(arrayBuffer);
  if (arrayBuffer.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) {
    return { byIndex, materials };
  }
  const jsonLen = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder("utf-8").decode(new Uint8Array(arrayBuffer, 20, jsonLen))) as {
    images?: Array<{ bufferView?: number; mimeType?: string }>;
    textures?: Array<{ source?: number }>;
    bufferViews?: Array<{ byteOffset?: number; byteLength: number }>;
    materials?: Array<{
      pbrMetallicRoughness?: {
        baseColorTexture?: { index?: number };
        metallicRoughnessTexture?: { index?: number };
      };
      normalTexture?: { index?: number };
      emissiveTexture?: { index?: number };
    }>;
  };

  const texToImg = (texIdx?: number): number | undefined => {
    if (texIdx == null) return undefined;
    return json.textures?.[texIdx]?.source;
  };

  const srgbImgs = new Set<number>();
  const mrImgs = new Set<number>();
  for (const m of json.materials ?? []) {
    const bc = texToImg(m.pbrMetallicRoughness?.baseColorTexture?.index);
    const mr = texToImg(m.pbrMetallicRoughness?.metallicRoughnessTexture?.index);
    const nm = texToImg(m.normalTexture?.index);
    const em = texToImg(m.emissiveTexture?.index);
    if (bc != null) srgbImgs.add(bc);
    if (em != null) srgbImgs.add(em);
    if (mr != null) mrImgs.add(mr);
    materials.push({
      baseColorImg: bc,
      metallicRoughnessImg: mr,
      normalImg: nm,
      emissiveImg: em,
    });
  }

  const binStart = 20 + jsonLen + 8;
  const images = json.images ?? [];
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (!img || img.bufferView == null) continue;
    const bv = json.bufferViews?.[img.bufferView];
    if (!bv) continue;
    const bytes = new Uint8Array(arrayBuffer, binStart + (bv.byteOffset ?? 0), bv.byteLength);
    const blob = new Blob([bytes], { type: img.mimeType || "image/jpeg" });
    try {
      let source: ImageBitmap | HTMLImageElement;
      if (typeof createImageBitmap === "function") {
        source = await createImageBitmap(blob);
      } else {
        source = await new Promise<HTMLImageElement>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = String(reader.result);
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }
      let texSource: ImageBitmap | HTMLImageElement | HTMLCanvasElement = source;
      // Enforce GGX-safe roughness floor (>= 0.19) & metalness cap (<= 0.88) on PBR metallicRoughness maps
      // so glossy chrome/crystal AI meshes never trigger specular 0/0 NaN blowups in HalfFloat HDR bloom!
      if (mrImgs.has(i) && typeof document !== "undefined") {
        const sw = "naturalWidth" in source ? source.naturalWidth || source.width : source.width;
        const sh = "naturalHeight" in source ? source.naturalHeight || source.height : source.height;
        if (sw > 0 && sh > 0) {
          const canvas = document.createElement("canvas");
          canvas.width = sw;
          canvas.height = sh;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(source, 0, 0, sw, sh);
            const imgData = ctx.getImageData(0, 0, sw, sh);
            const d = imgData.data;
            for (let p = 0; p < d.length; p += 4) {
              if (d[p + 1]! < 48) d[p + 1] = 48; // G = roughness floor (~0.188)
              if (d[p + 2]! > 224) d[p + 2] = 224; // B = metalness cap (~0.878)
            }
            ctx.putImageData(imgData, 0, 0);
            texSource = canvas;
          }
        }
      }
      const tex = new THREE.Texture(texSource);
      tex.flipY = false;
      tex.colorSpace = srgbImgs.has(i) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      byIndex.set(i, tex);
    } catch {
      // Ignore individual decode failure in restricted environments
    }
  }

  return { byIndex, materials };
}

/** Register one or more pre-packed sculpted 4-channel PBR GLB base64 payloads for instant modular hot-plugging. */
export function registerSculptedParts(entries: Partial<Record<SculptedPartId, string>>): void {
  for (const [id, b64] of Object.entries(entries)) {
    if (typeof b64 === "string" && b64.length > 64) {
      partBase64Registry.set(id, b64);
    }
  }
}

/**
 * Register public HTTP URLs for sculpted 4-channel PBR GLB parts (e.g. main web app `/wardrobe`),
 * avoiding base64 bundle bloat while preserving identical 4-channel PBR decoding.
 */
export function registerSculptedPartUrls(entries: Partial<Record<SculptedPartId, string>>): void {
  for (const [id, url] of Object.entries(entries)) {
    if (typeof url === "string" && url.length > 0) {
      partUrlRegistry.set(id, url);
    }
  }
}

export function hasSculptedPart(partId: SculptedPartId): boolean {
  return partBase64Registry.has(partId) || partUrlRegistry.has(partId);
}

/** Subscribe to notifications whenever any async sculpted part finishes parsing & mounts into an avatar. */
export function onSculptedPartMounted(cb: (partId: string) => void): () => void {
  partReadyListeners.add(cb);
  return () => {
    partReadyListeners.delete(cb);
  };
}

/** Pre-warm all registered sculpted GLB parts asynchronously so wardrobe swaps & live portraits are instant! */
export async function preloadAllSculptedParts(): Promise<void> {
  if (typeof document === "undefined" && typeof createImageBitmap === "undefined") return;
  const ids = new Set<string>([...partBase64Registry.keys(), ...partUrlRegistry.keys()]);
  const tasks: Promise<unknown>[] = [];
  for (const id of ids) {
    tasks.push(resolvePartTemplate(id).catch(() => null));
  }
  await Promise.all(tasks);
}

async function fetchPartArrayBuffer(partId: string): Promise<ArrayBuffer> {
  const b64 = partBase64Registry.get(partId);
  if (b64) return base64ToArrayBuffer(b64);

  const url = partUrlRegistry.get(partId);
  if (url) {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) {
      throw new Error(`Failed to fetch sculpted part ${partId} (${res.status})`);
    }
    return await res.arrayBuffer();
  }

  throw new Error(`Sculpted part not registered: ${partId}`);
}

function sanitizeSculptedGeometry(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute("position");
  if (pos) {
    let dirty = false;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        pos.setXYZ(i, Number.isFinite(x) ? x : 0, Number.isFinite(y) ? y : 0, Number.isFinite(z) ? z : 0);
        dirty = true;
      }
    }
    if (dirty) pos.needsUpdate = true;
  }

  let norm = geo.getAttribute("normal");
  if (!norm) {
    geo.computeVertexNormals();
    norm = geo.getAttribute("normal");
  }
  if (norm) {
    let dirty = false;
    for (let i = 0; i < norm.count; i++) {
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!Number.isFinite(lenSq) || lenSq < 1e-6) {
        norm.setXYZ(i, 0, 1, 0);
        dirty = true;
      } else if (Math.abs(lenSq - 1) > 0.02) {
        const inv = 1 / Math.sqrt(lenSq);
        norm.setXYZ(i, nx * inv, ny * inv, nz * inv);
        dirty = true;
      }
    }
    if (dirty) norm.needsUpdate = true;
  }

  const uv = geo.getAttribute("uv");
  if (uv) {
    let dirty = false;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      if (!Number.isFinite(u) || !Number.isFinite(v)) {
        uv.setXY(i, Number.isFinite(u) ? u : 0, Number.isFinite(v) ? v : 0);
        dirty = true;
      }
    }
    if (dirty) uv.needsUpdate = true;
  }
}

/**
 * Returns a cloned GLB ArrayBuffer with `images`, `textures`, and material texture refs stripped
 * from the JSON header while preserving the binary geometry/animation chunk intact.
 * Prevents Three.js `GLTFLoader` from issuing `fetch(blob:...)` calls that trip strict sandbox CSP
 * (`connect-src`), while `decodeEmbeddedPbrChannels()` decodes all PBR textures via `createImageBitmap(Blob)`.
 */
export function stripGlbEmbeddedImages(arrayBuffer: ArrayBuffer): ArrayBuffer {
  const view = new DataView(arrayBuffer);
  if (arrayBuffer.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) {
    return arrayBuffer.slice(0);
  }
  const origJsonLen = view.getUint32(12, true);
  if (20 + origJsonLen > arrayBuffer.byteLength) return arrayBuffer.slice(0);
  try {
    const json = JSON.parse(new TextDecoder("utf-8").decode(new Uint8Array(arrayBuffer, 20, origJsonLen))) as {
      images?: unknown;
      textures?: unknown;
      materials?: Array<Record<string, unknown>>;
    };
    if (!json.images && !json.textures) return arrayBuffer.slice(0);
    delete json.images;
    delete json.textures;
    for (const mat of json.materials ?? []) {
      delete mat.normalTexture;
      delete mat.emissiveTexture;
      delete mat.occlusionTexture;
      const pbr = mat.pbrMetallicRoughness as Record<string, unknown> | undefined;
      if (pbr && typeof pbr === "object") {
        delete pbr.baseColorTexture;
        delete pbr.metallicRoughnessTexture;
      }
    }
    const encoded = new TextEncoder().encode(JSON.stringify(json));
    const paddedJsonLen = (encoded.byteLength + 3) & ~3;
    const binTail = new Uint8Array(arrayBuffer, 20 + origJsonLen);
    const totalLen = 20 + paddedJsonLen + binTail.byteLength;
    const out = new Uint8Array(totalLen);
    const outView = new DataView(out.buffer);
    outView.setUint32(0, 0x46546c67, true);
    outView.setUint32(4, view.getUint32(4, true), true);
    outView.setUint32(8, totalLen, true);
    outView.setUint32(12, paddedJsonLen, true);
    outView.setUint32(16, 0x4e4f534a, true);
    out.set(encoded, 20);
    for (let i = encoded.byteLength; i < paddedJsonLen; i++) {
      out[20 + i] = 0x20;
    }
    out.set(binTail, 20 + paddedJsonLen);
    return out.buffer;
  } catch {
    return arrayBuffer.slice(0);
  }
}

function resolvePartTemplate(partId: string): Promise<THREE.Group> {
  const existing = parsedTemplateCache.get(partId);
  if (existing) return existing;

  if (!partBase64Registry.has(partId) && !partUrlRegistry.has(partId)) {
    return Promise.reject(new Error(`Sculpted part not registered: ${partId}`));
  }

  const pending = (async () => {
    const rawBuf = await fetchPartArrayBuffer(partId);
    const [gltf, pbr] = await Promise.all([
      sharedLoader.parseAsync(stripGlbEmbeddedImages(rawBuf), ""),
      decodeEmbeddedPbrChannels(rawBuf),
    ]);

    const matDef = pbr.materials[0];
    gltf.scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const m = obj as THREE.Mesh;
      if (m.geometry instanceof THREE.BufferGeometry) {
        sanitizeSculptedGeometry(m.geometry);
      }
      m.castShadow = true;
      m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (matDef?.baseColorImg != null && (!mat.map || !mat.map.image)) {
            const t = pbr.byIndex.get(matDef.baseColorImg);
            if (t) mat.map = t;
          }
          if (matDef?.normalImg != null && (!mat.normalMap || !mat.normalMap.image)) {
            const t = pbr.byIndex.get(matDef.normalImg);
            if (t) mat.normalMap = t;
          }
          if (matDef?.metallicRoughnessImg != null) {
            const t = pbr.byIndex.get(matDef.metallicRoughnessImg);
            if (t) {
              // Always prefer our roughness-clamped PBR texture so glossy AI GLBs stay HDR-bloom safe!
              mat.roughnessMap = t;
              mat.metalnessMap = t;
            }
          }
          if (matDef?.emissiveImg != null && (!mat.emissiveMap || !mat.emissiveMap.image)) {
            const t = pbr.byIndex.get(matDef.emissiveImg);
            if (t) mat.emissiveMap = t;
          }
          mat.roughness = Math.max(mat.roughness, 0.22);
          mat.metalness = Math.min(mat.metalness, 0.88);
          if (mat.normalScale) {
            mat.normalScale.set(
              Math.min(Math.abs(mat.normalScale.x), 0.78),
              Math.min(Math.abs(mat.normalScale.y), 0.78),
            );
          }
          mat.envMapIntensity = 0.66;
          mat.needsUpdate = true;
        }
      }
    });

    const container = new THREE.Group();
    container.name = `SculptedTemplate_${partId}`;
    container.add(gltf.scene);
    resolvedTemplateCache.set(partId, container);
    return container;
  })().catch((err) => {
    parsedTemplateCache.delete(partId);
    resolvedTemplateCache.delete(partId);
    throw err;
  });

  parsedTemplateCache.set(partId, pending);
  return pending;
}

/**
 * Synchronously returns a host THREE.Group and asynchronously hot-plugs a normalized clone
 * of the sculpted 4-channel PBR GLB, hiding fallback procedural meshes seamlessly once mounted!
 */
export function mountSculptedPartIntoSlot(
  partId: SculptedPartId,
  slot: THREE.Group,
  fallbackNodes: THREE.Object3D[],
  opts: SculptedPartMountOptions = {},
): THREE.Group | null {
  if (!partBase64Registry.has(partId) && !partUrlRegistry.has(partId)) return null;
  if (typeof document === "undefined" && typeof createImageBitmap === "undefined") return null;

  const holder = new THREE.Group();
  holder.name = `SculptedMount_${partId}`;
  slot.add(holder);

  let cancelled = false;
  holder.userData.cancelMount = () => {
    cancelled = true;
  };

  const attachTemplate = (template: THREE.Group, notifyListeners: boolean) => {
    if (cancelled || !holder.parent) return;

    const clone = template.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let scale = 1;
    if (opts.targetWidth && size.x > 0.001) {
      scale = opts.targetWidth / size.x;
    } else if (opts.targetHeight && size.y > 0.001) {
      scale = opts.targetHeight / size.y;
    }

    const pivotMode = opts.pivot ?? "bottom";
    clone.scale.setScalar(scale);
    clone.position.set(
      -center.x * scale,
      pivotMode === "bottom" ? -box.min.y * scale : -center.y * scale,
      -center.z * scale,
    );

    // Optional per-slot material tuning (e.g. subtle glow on crystal wings or soft velvety floor on matte heads)
    if (opts.emissiveBoost || opts.minRoughness) {
      clone.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        const m = o as THREE.Mesh;
        if (m.material instanceof THREE.MeshStandardMaterial) {
          const clonedMat = m.material.clone();
          if (opts.minRoughness) {
            clonedMat.roughness = Math.max(clonedMat.roughness, opts.minRoughness);
          }
          if (opts.emissiveBoost && clonedMat.map) {
            clonedMat.emissive = new THREE.Color(0xffffff);
            clonedMat.emissiveMap = clonedMat.map;
            clonedMat.emissiveIntensity = opts.emissiveBoost;
          }
          clonedMat.needsUpdate = true;
          m.material = clonedMat;
        }
      });
    }

    const inner = new THREE.Group();
    if (opts.rotationX) inner.rotation.x = opts.rotationX;
    if (opts.rotationY) inner.rotation.y = opts.rotationY;
    if (opts.rotationZ) inner.rotation.z = opts.rotationZ;
    if (opts.offset) inner.position.set(...opts.offset);
    inner.add(clone);
    holder.add(inner);

    // Hide procedural fallback nodes cleanly once sculpted 4-channel PBR mesh is in place!
    for (const node of fallbackNodes) {
      node.visible = false;
    }

    if (notifyListeners) {
      for (const cb of partReadyListeners) {
        try {
          cb(partId);
        } catch {
          // ignore listener error
        }
      }
    }
  };

  const cachedSync = resolvedTemplateCache.get(partId);
  if (cachedSync) {
    // Attach synchronously on frame 0 so offscreen 3D portrait bakers capture real sculpted GLBs!
    attachTemplate(cachedSync, false);
    return holder;
  }

  void resolvePartTemplate(partId)
    .then((template) => attachTemplate(template, true))
    .catch(() => {
      // Keep procedural fallback visible on any parse error
    });

  return holder;
}
