import type { DesktopTemplateMeta } from "./types.js";

export interface BuiltinTemplateBundle extends DesktopTemplateMeta {
  requiresToyRuntime?: boolean;
  indexHtml: string;
  tuningJson: Record<string, unknown>;
}

const TUNING_BRIDGE_SNIPPET = `
window.__MIXEL_TUNING__ = Object.assign({}, window.__MIXEL_DEFAULT_TUNING__ || {});
window.addEventListener("message", function (ev) {
  var d = ev && ev.data;
  if (!d) return;
  if (d.source === "mixel-tuning-host" && d.type === "tuning:apply" && d.values && typeof d.values === "object") {
    Object.assign(window.__MIXEL_TUNING__, d.values);
    if (typeof window.__onMixelTuning === "function") {
      window.__onMixelTuning(window.__MIXEL_TUNING__);
    }
  }
  if (d.source === "playlab-host" && d.type === "mixel-avatar-sync" && d.recipe) {
    window.__MIXEL_AVATAR_RECIPE__ = d.recipe;
    if (typeof window.__onMixelAvatarSync === "function") {
      window.__onMixelAvatarSync(d.recipe, d);
    }
  }
  if (d.source === "playlab-host" && d.type === "mixel-avatar-action" && typeof d.action === "string") {
    if (typeof window.__onMixelAvatarAction === "function") {
      window.__onMixelAvatarAction(d.action);
    }
  }
});
`;

export const BUILTIN_TEMPLATES: readonly BuiltinTemplateBundle[] = [
  {
    id: "toy-canyon-sandbox",
    title: "3D 潮玩积木峡谷",
    subtitle: "方向 A+ 3D 潮玩主角 + HDR 阳光积木世界 + 实时换装调试 + tuning.json",
    gameKind: "web-3d",
    accent: "#d8ff3e",
    gradient: "linear-gradient(135deg, #0d3b2e 0%, #1d7851 50%, #f59e0b 100%)",
    tags: ["3D 潮玩", "HDR 积木", "mixel-avatar-sync"],
    requiresToyRuntime: true,
    tuningJson: {
      schemaVersion: 1,
      title: { "zh-cn": "3D 潮玩峡谷 · 手感调参", en: "3D Toy Canyon Tuning" },
      params: [
        { key: "moveSpeed", label: { "zh-cn": "奔跑移速", en: "Move Speed" }, type: "number", min: 3, max: 14, step: 0.5, unit: "m/s", default: 7.5, group: "手感" },
        { key: "jumpPower", label: { "zh-cn": "跳跃初速", en: "Jump Power" }, type: "number", min: 5, max: 16, step: 0.5, default: 9.5, group: "手感" },
        { key: "cameraDist", label: { "zh-cn": "镜头距离", en: "Camera Dist" }, type: "number", min: 5, max: 15, step: 0.5, default: 8.5, group: "镜头" },
        { key: "bloomStrength", label: { "zh-cn": "HDR 霓虹泛光", en: "HDR Bloom" }, type: "number", min: 0, max: 0.8, step: 0.05, default: 0.24, group: "视觉" },
        { key: "ringSpin", label: { "zh-cn": "光环自转速度", en: "Ring Spin" }, type: "number", min: 0.5, max: 5, step: 0.25, default: 2.0, group: "玩法" },
      ],
      presets: [
        { id: "canyon", label: { "zh-cn": "标准峡谷", en: "Canyon Default" }, values: { moveSpeed: 7.5, jumpPower: 9.5, cameraDist: 8.5, bloomStrength: 0.24 } },
        { id: "turbo", label: { "zh-cn": "高速飞跃", en: "Turbo Parkour" }, values: { moveSpeed: 12, jumpPower: 13.5, cameraDist: 10.5, bloomStrength: 0.42 } },
      ],
    },
    indexHtml: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>3D 潮玩积木峡谷 · Mixel Starter</title>
<style>
  html,body{margin:0;height:100%;overflow:hidden;background:#0b1320;color:#fff;font-family:system-ui,sans-serif;user-select:none}
  canvas{display:block;width:100%;height:100%}
  .hud{position:fixed;top:14px;left:16px;right:16px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;font-weight:800;font-size:13px}
  .pill{padding:7px 14px;border-radius:999px;background:rgba(9,13,20,.72);border:2px solid rgba(255,255,255,.18);box-shadow:0 4px 16px rgba(0,0,0,.35)}
  .pill.accent{border-color:#d8ff3e;color:#d8ff3e}
</style>
</head>
<body>
<div class="hud">
  <span class="pill accent" id="score">RINGS 0</span>
  <span class="pill">WASD 移动 · Space 跳跃 · E 庆祝 · 右侧「潮玩形象」实时换装</span>
</div>
<script src="./vendor/mixel-toy-runtime.js"></script>
<script>
window.__MIXEL_DEFAULT_TUNING__ = { moveSpeed: 7.5, jumpPower: 9.5, cameraDist: 8.5, bloomStrength: 0.24, ringSpin: 2.0 };
${TUNING_BRIDGE_SNIPPET}

const THREE = window.THREE;
const A3D = window.MixelAvatar3D;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.88;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 600);
const hdr = A3D.createMixelHdrPipeline(renderer, scene, camera, "canyon", innerWidth, innerHeight);

// Sunlit HDR Canyon Sky + Lighting
scene.add(A3D.createSunlitSkyGroup("canyon"));
const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3b6e4c, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4d6, 1.85);
sun.position.set(14, 24, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
scene.add(sun);

// Glossy LEGO-stud emerald grass island
const floorGeo = new THREE.BoxGeometry(28, 1.2, 28);
const floorMat = A3D.createEmeraldStudGrassMaterial(14, 14);
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.position.y = -0.6;
floor.receiveShadow = true;
scene.add(floor);

// Warm canyon cliffs + toy trees
const cliffMat = A3D.createCliffDirtMaterial(3, 2, false);
for (const [x, z, w, h] of [[-12, -10, 5, 4.5], [12, -11, 6, 5.2], [-11, 11, 4.5, 3.6], [11, 10, 5, 4.0]]) {
  const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), cliffMat);
  c.position.set(x, h / 2 - 0.1, z);
  c.castShadow = true;
  c.receiveShadow = true;
  scene.add(c);
}
const trunkMat = A3D.createWoodPlankMaterial(1, 1, "#92400e");
const leafMatA = new THREE.MeshStandardMaterial({ color: "#16a34a", roughness: 0.32, metalness: 0.05 });
const leafMatB = new THREE.MeshStandardMaterial({ color: "#4ade80", roughness: 0.28, metalness: 0.05 });
for (const [x, z] of [[-8, -5], [8, -6], [-7, 7], [9, 4], [0, -10]]) {
  const tree = A3D.createToyTree(trunkMat, leafMatA, leafMatB, 0.85);
  tree.position.set(x, 0, z);
  scene.add(tree);
}

// Jump pad in center
const padRing = A3D.createNeonGroundRing(0.6, 2.6, 0.35, 1.1, 1.45);
padRing.position.set(0, 0.04, 0);
scene.add(padRing);

// Collectible HDR neon rings
const rings = [];
const ringMat = A3D.createHdrGlowMaterial(1.8, 2.4, 0.25);
function spawnRing(i) {
  const ang = (i / 8) * Math.PI * 2;
  const r = 5.5 + (i % 2) * 3.2;
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.14, 10, 22), ringMat);
  mesh.position.set(Math.cos(ang) * r, 1.35 + (i % 2) * 0.6, Math.sin(ang) * r);
  scene.add(mesh);
  rings.push({ mesh, alive: true, respawn: 0 });
}
for (let i = 0; i < 8; i++) spawnRing(i);

// Direction A+ 3D Toy Avatar (swappable live via mixel-avatar-sync!)
let avatar = null;
const playerGroup = new THREE.Group();
const contactShadow = A3D.createSoftContactShadow(0.72, 0.45);
contactShadow.position.y = 0.02;
playerGroup.add(contactShadow);
scene.add(playerGroup);

function mountAvatar(recipe) {
  if (avatar) avatar.dispose();
  avatar = A3D.createToyAvatar(recipe || A3D.STARTER_MINT_RECIPE);
  playerGroup.add(avatar.root);
}
mountAvatar(A3D.STARTER_MINT_RECIPE);

let manualAction = null;
let manualActionTimer = 0;
window.__onMixelAvatarSync = function (recipe) {
  mountAvatar(recipe);
};
window.__onMixelAvatarAction = function (action) {
  manualAction = action;
  manualActionTimer = 1.8;
  if (avatar) avatar.setAction(action);
};
window.__onMixelTuning = function (t) {
  if (hdr.bloomPass && typeof t.bloomStrength === "number") {
    hdr.bloomPass.strength = t.bloomStrength;
  }
};

const keys = new Set();
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (e.code === "Space" && py <= 0.01) { vy = window.__MIXEL_TUNING__.jumpPower; }
  if (k === "e") { manualAction = "celebrate"; manualActionTimer = 1.4; }
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  hdr.resize(innerWidth, innerHeight);
});

let px = 0, py = 0, pz = 3.5, vy = 0, facing = 0, score = 0;
let last = performance.now();
function animate(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const T = window.__MIXEL_TUNING__;

  let mx = 0, mz = 0;
  if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
  if (keys.has("d") || keys.has("arrowright")) mx += 1;
  if (keys.has("w") || keys.has("arrowup")) mz -= 1;
  if (keys.has("s") || keys.has("arrowdown")) mz += 1;
  const moving = mx !== 0 || mz !== 0;
  if (moving) {
    const l = Math.hypot(mx, mz);
    px = Math.max(-12.5, Math.min(12.5, px + (mx / l) * T.moveSpeed * dt));
    pz = Math.max(-12.5, Math.min(12.5, pz + (mz / l) * T.moveSpeed * dt));
    facing = Math.atan2(mx, mz);
  }
  vy -= 24 * dt;
  py += vy * dt;
  if (py < 0) { py = 0; vy = 0; }
  if (py <= 0.05 && Math.hypot(px, pz) < 1.35) { vy = T.jumpPower * 1.38; }

  playerGroup.position.set(px, 0, pz);
  if (avatar) {
    avatar.root.position.y = py;
    avatar.root.rotation.y = facing;
    if (manualActionTimer > 0) {
      manualActionTimer -= dt;
      avatar.setAction(manualAction);
    } else if (py > 0.15) {
      avatar.setAction("jump");
    } else if (moving) {
      avatar.setAction("run");
    } else {
      avatar.setAction("idle");
    }
    avatar.update(dt);
  }
  contactShadow.scale.setScalar(Math.max(0.45, 1 - py * 0.12));

  for (const r of rings) {
    if (r.alive) {
      r.mesh.rotation.y += dt * T.ringSpin;
      if (Math.hypot(r.mesh.position.x - px, r.mesh.position.z - pz) < 1.25 && Math.abs(r.mesh.position.y - (py + 1.0)) < 1.3) {
        r.alive = false; r.mesh.visible = false; r.respawn = 4.5;
        score += 10;
        document.getElementById("score").textContent = "RINGS " + score;
        manualAction = "celebrate"; manualActionTimer = 0.65;
      }
    } else {
      r.respawn -= dt;
      if (r.respawn <= 0) { r.alive = true; r.mesh.visible = true; }
    }
  }

  camera.position.lerp(new THREE.Vector3(px, py + T.cameraDist * 0.62, pz + T.cameraDist), Math.min(1, dt * 6));
  camera.lookAt(px, py + 1.1, pz);
  hdr.render();
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
</script>
</body>
</html>
`,
  },
  {
    id: "toy-tycoon-room",
    title: "3D 轻联机潮玩大亨",
    subtitle: "原生 MIXEL.room L2 联机 + 3 秒 AI 潮玩邻居补位 + 双视口分屏调试",
    gameKind: "party",
    accent: "#38bdf8",
    gradient: "linear-gradient(135deg, #0f172a 0%, #1d4ed8 52%, #06b6d4 100%)",
    tags: ["L2 联机", "AI 补位", "3D 潮玩"],
    requiresToyRuntime: true,
    tuningJson: {
      schemaVersion: 1,
      title: { "zh-cn": "轻联机潮玩大亨 · 参数", en: "3D Toy Room Tycoon Tuning" },
      params: [
        { key: "moveSpeed", label: { "zh-cn": "角色移速", en: "Move Speed" }, type: "number", min: 3, max: 13, step: 0.5, unit: "m/s", default: 7.5, group: "手感" },
        { key: "collectRadius", label: { "zh-cn": "拾取半径", en: "Pickup Radius" }, type: "number", min: 0.8, max: 3.5, step: 0.1, default: 1.5, group: "玩法" },
        { key: "beltSpeed", label: { "zh-cn": "传送带速度", en: "Belt Speed" }, type: "number", min: 1, max: 8, step: 0.5, default: 3.0, group: "大亨" },
      ],
      presets: [
        { id: "cozy", label: { "zh-cn": "轻松收蛋", en: "Cozy Collect" }, values: { moveSpeed: 7.5, collectRadius: 1.8, beltSpeed: 2.5 } },
        { id: "rush", label: { "zh-cn": "狂飙抢夺", en: "Heist Rush" }, values: { moveSpeed: 11.5, collectRadius: 2.2, beltSpeed: 5.5 } },
      ],
    },
    indexHtml: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>3D 轻联机潮玩大亨 · Mixel Starter</title>
<style>
  html,body{margin:0;height:100%;overflow:hidden;background:#0b1120;color:#fff;font-family:system-ui,sans-serif;user-select:none}
  canvas{display:block;width:100%;height:100%}
  .hud{position:fixed;top:12px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:flex-start;pointer-events:none;font-size:12.5px;font-weight:700}
  .pill{padding:6px 12px;border-radius:999px;background:rgba(9,13,20,.78);border:1.5px solid rgba(255,255,255,.16)}
  .roster{display:flex;flex-direction:column;gap:4px;background:rgba(9,13,20,.74);border:1.5px solid rgba(255,255,255,.14);border-radius:12px;padding:8px 11px;min-width:170px}
</style>
</head>
<body>
<div class="hud">
  <div style="display:flex;gap:8px;flex-wrap:wrap">
    <span class="pill" style="border-color:#d8ff3e;color:#d8ff3e" id="score">COINS 0</span>
    <span class="pill" id="room-badge">连接 L2 房间中…</span>
  </div>
  <div class="roster" id="roster">等待房间成员…</div>
</div>
<script src="./vendor/mixel-toy-runtime.js"></script>
<script>
window.__MIXEL_DEFAULT_TUNING__ = { moveSpeed: 7.5, collectRadius: 1.5, beltSpeed: 3.0 };
${TUNING_BRIDGE_SNIPPET}

const THREE = window.THREE;
const A3D = window.MixelAvatar3D;
const MIXEL = window.MIXEL;

const qs = new URLSearchParams(location.search);
const gatewayUrl = qs.get("roomGateway") || "";
const roomId = qs.get("room") || "desktop-lab";
const playerLabel = qs.get("playerName") || "Player";

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.88;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 600);
const hdr = A3D.createMixelHdrPipeline(renderer, scene, camera, "boutique", innerWidth, innerHeight);

scene.add(A3D.createSunlitSkyGroup("boutique"));
scene.add(new THREE.HemisphereLight(0xfef9c3, 0x334155, 0.95));
const sun = new THREE.DirectionalLight(0xfffbeb, 1.7);
sun.position.set(12, 22, 12);
scene.add(sun);

// Studio floor + central conveyor belt
const floor = new THREE.Mesh(new THREE.BoxGeometry(24, 1, 24), A3D.createBoutiqueFloorMaterial(8, 8));
floor.position.y = -0.5;
scene.add(floor);

const belt = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 18), A3D.createObsidianStudMaterial(2, 10));
belt.position.set(0, 0.08, 0);
scene.add(belt);

const beltTrimMat = A3D.createHdrGlowMaterial(0.3, 2.2, 2.6);
for (const x of [-1.65, 1.65]) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 18.2), beltTrimMat);
  rail.position.set(x, 0.12, 0);
  scene.add(rail);
}

// Golden toy eggs moving on the central conveyor belt
const orbs = [];
const orbMat = A3D.createHdrGlowMaterial(2.5, 1.8, 0.2);
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), orbMat);
  m.position.set((i % 2 ? -0.6 : 0.6), 0.72, -8 + i * 3);
  scene.add(m);
  orbs.push(m);
}

// Local Player 3D Avatar
let selfAvatar = null;
const selfGroup = new THREE.Group();
selfGroup.add(A3D.createSoftContactShadow(0.7, 0.42));
scene.add(selfGroup);
function mountSelf(recipe) {
  if (selfAvatar) selfAvatar.dispose();
  selfAvatar = A3D.createToyAvatar(recipe || A3D.HERO_CYBER_NEKO_RECIPE);
  selfGroup.add(selfAvatar.root);
}
mountSelf(A3D.HERO_CYBER_NEKO_RECIPE);

let manualAction = null, manualTimer = 0;
window.__onMixelAvatarSync = (recipe) => mountSelf(recipe);
window.__onMixelAvatarAction = (act) => { manualAction = act; manualTimer = 1.6; };

// Remote Humans + 3-Second AI Toy-Neighbor Bots!
const peerRigs = new Map();
function ensurePeer(member) {
  if (peerRigs.has(member.id)) return peerRigs.get(member.id);
  const group = new THREE.Group();
  group.add(A3D.createSoftContactShadow(0.68, 0.38));
  const rig = A3D.createToyAvatar(A3D.recipeFromSeed(member.avatarSeed || member.id));
  group.add(rig.root);
  const badgeTex = A3D.makeOutlinedTextTexture(
    member.name,
    member.isBot ? "AI 潮玩" : "真人玩家",
    "#ffffff",
    member.isBot ? "#7dd3fc" : "#d8ff3e",
    true,
  );
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, transparent: true, toneMapped: false }));
  sprite.scale.set(2.4, 0.6, 1);
  sprite.position.y = 2.6;
  group.add(sprite);
  group.position.set(Number(member.state?.x || 3), 0, Number(member.state?.z || 0));
  scene.add(group);
  const entry = { group, rig, targetX: group.position.x, targetZ: group.position.z, targetRy: 0, act: "idle" };
  peerRigs.set(member.id, entry);
  return entry;
}

function renderRoster(members, selfId) {
  const el = document.getElementById("roster");
  el.innerHTML = members.map((m) => {
    const tag = m.id === selfId ? "★ 你" : m.isBot ? "🤖 AI" : "👤 真人";
    return '<div style="display:flex;justify-content:space-between;gap:10px"><span>' + tag + " " + m.name + '</span><span style="color:#d8ff3e">' + (m.state?.score || 0) + "</span></div>";
  }).join("");
}

let roomConn = null;
let selfId = "local";
(async () => {
  try {
    roomConn = await MIXEL.room.connect({
      gameId: "toy-tycoon-room",
      roomId,
      gatewayUrl: gatewayUrl || undefined,
      name: playerLabel,
      maxPlayers: 6,
      targetFill: 4,
      botBackfill: true,
      botBackfillDelayMs: 2500,
    });
    selfId = roomConn.selfId;
    document.getElementById("room-badge").textContent =
      "房间 " + roomConn.roomId + " · " + (roomConn.transport === "ws" ? "Local L2 WS" : "离线 AI 补位");
    const syncMembers = (snap) => {
      const alive = new Set();
      for (const m of snap.members) {
        if (m.id === selfId) continue;
        alive.add(m.id);
        const peer = ensurePeer(m);
        if (typeof m.state?.x === "number") peer.targetX = m.state.x;
        if (typeof m.state?.z === "number") peer.targetZ = m.state.z;
        if (typeof m.state?.ry === "number") peer.targetRy = m.state.ry;
        if (typeof m.state?.act === "string") peer.act = m.state.act;
      }
      for (const [id, peer] of peerRigs.entries()) {
        if (!alive.has(id)) { peer.rig.dispose(); scene.remove(peer.group); peerRigs.delete(id); }
      }
      renderRoster(snap.members, selfId);
    };
    roomConn.onSnapshot(syncMembers);
    roomConn.onUpdate((updates) => {
      for (const item of updates) {
        if (item.id === selfId) continue;
        const peer = peerRigs.get(item.id);
        if (!peer) continue;
        if (typeof item.patch?.x === "number") peer.targetX = item.patch.x;
        if (typeof item.patch?.z === "number") peer.targetZ = item.patch.z;
        if (typeof item.patch?.ry === "number") peer.targetRy = item.patch.ry;
        if (typeof item.patch?.act === "string") peer.act = item.patch.act;
      }
      renderRoster(roomConn.members(), selfId);
    });
  } catch (err) {
    document.getElementById("room-badge").textContent = "本地单人模式";
  }
})();

const keys = new Set();
addEventListener("keydown", (e) => keys.add(e.key.toLowerCase()));
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  hdr.resize(innerWidth, innerHeight);
});

let px = qs.get("spawnX") ? Number(qs.get("spawnX")) : -4.2, pz = 2.5, ry = 0, coins = 0, syncAcc = 0, last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const T = window.__MIXEL_TUNING__;
  let mx = 0, mz = 0;
  if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
  if (keys.has("d") || keys.has("arrowright")) mx += 1;
  if (keys.has("w") || keys.has("arrowup")) mz -= 1;
  if (keys.has("s") || keys.has("arrowdown")) mz += 1;
  const moving = mx !== 0 || mz !== 0;
  if (moving) {
    const l = Math.hypot(mx, mz);
    px = Math.max(-10.5, Math.min(10.5, px + (mx / l) * T.moveSpeed * dt));
    pz = Math.max(-10.5, Math.min(10.5, pz + (mz / l) * T.moveSpeed * dt));
    ry = Math.atan2(mx, mz);
  }
  selfGroup.position.set(px, 0, pz);
  const act = manualTimer > 0 ? manualAction : moving ? "run" : "idle";
  if (manualTimer > 0) manualTimer -= dt;
  if (selfAvatar) {
    selfAvatar.root.rotation.y = ry;
    selfAvatar.setAction(act);
    selfAvatar.update(dt);
  }

  for (const orb of orbs) {
    orb.position.z += dt * T.beltSpeed;
    orb.rotation.y += dt * 2.4;
    if (orb.position.z > 8.5) orb.position.z = -8.5;
    if (Math.hypot(orb.position.x - px, orb.position.z - pz) < T.collectRadius) {
      orb.position.z = -8.5;
      coins += 10;
      document.getElementById("score").textContent = "COINS " + coins;
      manualAction = "celebrate"; manualTimer = 0.55;
    }
  }

  for (const peer of peerRigs.values()) {
    peer.group.position.x += (peer.targetX - peer.group.position.x) * Math.min(1, dt * 8);
    peer.group.position.z += (peer.targetZ - peer.group.position.z) * Math.min(1, dt * 8);
    peer.rig.root.rotation.y = peer.targetRy;
    peer.rig.setAction(peer.act || "run");
    peer.rig.update(dt);
  }

  syncAcc += dt;
  if (roomConn && syncAcc >= 0.1) {
    syncAcc = 0;
    roomConn.sendState({ x: px, z: pz, ry, act, score: coins });
  }

  camera.position.lerp(new THREE.Vector3(px * 0.65, 9.2, pz * 0.65 + 10.2), Math.min(1, dt * 5));
  camera.lookAt(px * 0.4, 0.8, pz * 0.4);
  hdr.render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
</script>
</body>
</html>
`,
  },
  {
    id: "toy-forge-arena",
    title: "3D 霓虹熔炉竞技台",
    subtitle: "黑曜积木熔炉 + 震荡波破块连击 + 挥击/庆祝动作与 HDR 泛光调参",
    gameKind: "web-3d",
    accent: "#fb923c",
    gradient: "linear-gradient(135deg, #1a0b10 0%, #7c2d12 52%, #f97316 100%)",
    tags: ["3D 潮玩", "熔炉 HDR", "挥击动作"],
    requiresToyRuntime: true,
    tuningJson: {
      schemaVersion: 1,
      title: { "zh-cn": "3D 霓虹熔炉 · 参数", en: "3D Neon Forge Tuning" },
      params: [
        { key: "waveSpeed", label: { "zh-cn": "震荡波速度", en: "Shockwave Speed" }, type: "number", min: 5, max: 20, step: 1, default: 12, group: "战斗" },
        { key: "spawnRate", label: { "zh-cn": "目标刷出速率", en: "Spawn Rate" }, type: "number", min: 0.4, max: 2.5, step: 0.1, default: 1.0, group: "难度" },
        { key: "bloomStrength", label: { "zh-cn": "熔炉泛光强度", en: "Forge Bloom" }, type: "number", min: 0, max: 0.8, step: 0.05, default: 0.3, group: "视觉" },
      ],
      presets: [
        { id: "forge", label: { "zh-cn": "标准锻造", en: "Standard Forge" }, values: { waveSpeed: 12, spawnRate: 1.0, bloomStrength: 0.3 } },
        { id: "overdrive", label: { "zh-cn": "过热狂潮", en: "Overdrive" }, values: { waveSpeed: 18, spawnRate: 2.0, bloomStrength: 0.55 } },
      ],
    },
    indexHtml: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>3D 霓虹熔炉竞技台 · Mixel Starter</title>
<style>
  html,body{margin:0;height:100%;overflow:hidden;background:#0c080a;color:#fff;font-family:system-ui,sans-serif;user-select:none}
  canvas{display:block;width:100%;height:100%}
  .hud{position:fixed;top:14px;left:16px;right:16px;display:flex;justify-content:space-between;pointer-events:none;font-weight:800;font-size:13px}
  .pill{padding:7px 14px;border-radius:999px;background:rgba(15,10,12,.78);border:1.5px solid rgba(251,146,60,.45);color:#fdba74}
</style>
</head>
<body>
<div class="hud"><span class="pill" id="power">FORGE POWER 0</span><span class="pill">按空格 / 点击屏幕 释放熔炉震荡波</span></div>
<script src="./vendor/mixel-toy-runtime.js"></script>
<script>
window.__MIXEL_DEFAULT_TUNING__ = { waveSpeed: 12, spawnRate: 1.0, bloomStrength: 0.3 };
${TUNING_BRIDGE_SNIPPET}
const THREE = window.THREE, A3D = window.MixelAvatar3D;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.88;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 600);
const hdr = A3D.createMixelHdrPipeline(renderer, scene, camera, "forge", innerWidth, innerHeight);
scene.add(A3D.createSunlitSkyGroup("forge"));
scene.add(new THREE.HemisphereLight(0xfed7aa, 0x1c1917, 0.9));
const dir = new THREE.DirectionalLight(0xffedd5, 1.8); dir.position.set(10, 18, 10); scene.add(dir);

const floor = new THREE.Mesh(new THREE.CylinderGeometry(11, 12, 1, 24), A3D.createObsidianStudMaterial(8, 8));
floor.position.y = -0.5; scene.add(floor);
const anvilRing = A3D.createNeonGroundRing(2.6, 0.9, 0.15, 2.0, 2.3);
anvilRing.position.y = 0.04; scene.add(anvilRing);

let avatar = null;
const heroRoot = new THREE.Group();
heroRoot.add(A3D.createSoftContactShadow(0.75, 0.5));
scene.add(heroRoot);
function mountHero(recipe) {
  if (avatar) avatar.dispose();
  avatar = A3D.createToyAvatar(recipe || A3D.HERO_OBSIDIAN_SHARK_RECIPE);
  heroRoot.add(avatar.root);
}
mountHero(A3D.HERO_OBSIDIAN_SHARK_RECIPE);

let actOverride = "idle", actTimer = 0;
window.__onMixelAvatarSync = (r) => mountHero(r);
window.__onMixelAvatarAction = (a) => { actOverride = a; actTimer = 1.4; };
window.__onMixelTuning = (t) => { if (hdr.bloomPass && typeof t.bloomStrength === "number") hdr.bloomPass.strength = t.bloomStrength; };

const waves = [];
const cubes = [];
const cubeMat = A3D.createHdrGlowMaterial(0.3, 1.9, 2.6);
const waveMat = A3D.createHdrGlowMaterial(2.6, 1.1, 0.15);

function fireWave() {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.12, 8, 28), waveMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.35;
  scene.add(ring);
  waves.push({ mesh: ring, radius: 1.0 });
  actOverride = "swing"; actTimer = 0.55;
}
addEventListener("keydown", (e) => { if (e.code === "Space") { e.preventDefault(); fireWave(); } });
addEventListener("pointerdown", fireWave);
addEventListener("resize", () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); hdr.resize(innerWidth, innerHeight); });

let score = 0, spawnAcc = 0, last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const T = window.__MIXEL_TUNING__;
  spawnAcc += dt * T.spawnRate;
  if (spawnAcc >= 1) {
    spawnAcc -= 1;
    const ang = Math.random() * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), cubeMat);
    m.position.set(Math.cos(ang) * 9.5, 0.55, Math.sin(ang) * 9.5);
    scene.add(m);
    cubes.push({ mesh: m, ang, dist: 9.5 });
  }
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    w.radius += dt * T.waveSpeed;
    w.mesh.scale.setScalar(w.radius);
    if (w.radius > 10.5) { scene.remove(w.mesh); waves.splice(i, 1); }
  }
  for (let i = cubes.length - 1; i >= 0; i--) {
    const c = cubes[i];
    c.dist -= dt * 2.1;
    c.mesh.position.set(Math.cos(c.ang) * c.dist, 0.55, Math.sin(c.ang) * c.dist);
    c.mesh.rotation.y += dt * 2;
    const hit = waves.some((w) => Math.abs(w.radius - c.dist) < 0.9);
    if (hit || c.dist < 1.2) {
      if (hit) { score += 25; document.getElementById("power").textContent = "FORGE POWER " + score; }
      scene.remove(c.mesh); cubes.splice(i, 1);
    }
  }
  if (avatar) {
    if (actTimer > 0) { actTimer -= dt; avatar.setAction(actOverride); } else avatar.setAction("idle");
    avatar.root.rotation.y += dt * 0.45;
    avatar.update(dt);
  }
  camera.position.set(0, 8.8, 12.2);
  camera.lookAt(0, 1.0, 0);
  hdr.render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
</script>
</body>
</html>
`,
  },
  {
    id: "meteor-dodge",
    title: "流星闪避 (2D 街机)",
    subtitle: "超轻量纯 Canvas 2D 太空弹幕闪避，无依赖秒开 + tuning.json",
    gameKind: "web-2d",
    accent: "#a3e635",
    gradient: "linear-gradient(135deg, #0b1630 0%, #172a4f 48%, #0d3b66 100%)",
    tags: ["2D 极轻", "tuning.json", "60 FPS"],
    tuningJson: {
      schemaVersion: 1,
      title: { "zh-cn": "流星闪避 · 手感调参", en: "Meteor Dodge Tuning" },
      params: [
        { key: "shipSpeed", label: { "zh-cn": "飞船移速", en: "Ship Speed" }, type: "number", min: 180, max: 620, step: 10, unit: "px/s", default: 360, group: "手感" },
        { key: "meteorSpeed", label: { "zh-cn": "陨石速度", en: "Meteor Speed" }, type: "number", min: 120, max: 520, step: 10, unit: "px/s", default: 250, group: "难度" },
        { key: "spawnRate", label: { "zh-cn": "生成密度", en: "Spawn Rate" }, type: "number", min: 0.4, max: 3.0, step: 0.1, unit: "/s", default: 1.5, group: "难度" },
        { key: "accentColor", label: { "zh-cn": "飞船霓虹色", en: "Ship Neon" }, type: "color", default: "#d8ff3e", group: "视觉" },
      ],
      presets: [
        { id: "chill", label: { "zh-cn": "轻松巡航", en: "Chill" }, values: { shipSpeed: 400, meteorSpeed: 180, spawnRate: 0.9 } },
        { id: "hell", label: { "zh-cn": "地狱弹幕", en: "Bullet Hell" }, values: { shipSpeed: 460, meteorSpeed: 410, spawnRate: 2.6 } },
      ],
    },
    indexHtml: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>流星闪避 · Mixel Starter</title>
<style>
  html,body{margin:0;height:100%;overflow:hidden;background:#070b14;color:#e2e8f0;font-family:system-ui,sans-serif;user-select:none}
  canvas{display:block;width:100%;height:100%}
  .hud{position:fixed;top:14px;left:16px;right:16px;display:flex;justify-content:space-between;pointer-events:none;font-weight:700;font-size:14px}
  .pill{padding:6px 12px;border-radius:999px;background:rgba(15,23,42,.72);border:1px solid rgba(255,255,255,.12)}
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="hud"><span class="pill" id="score">SCORE 0</span><span class="pill">WASD / 方向键闪避陨石</span></div>
<script>
window.__MIXEL_DEFAULT_TUNING__ = { shipSpeed: 360, meteorSpeed: 250, spawnRate: 1.5, accentColor: "#d8ff3e" };
${TUNING_BRIDGE_SNIPPET}
const canvas = document.getElementById("c"), ctx = canvas.getContext("2d");
function resize(){ canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio; ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0); }
addEventListener("resize", resize); resize();
const keys = new Set(); addEventListener("keydown", e => keys.add(e.key.toLowerCase())); addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
let ship = { x: innerWidth/2, y: innerHeight*0.76, r: 15 }, meteors = [], score = 0, spawnAcc = 0, last = performance.now();
function loop(now){
  const dt = Math.min(0.05, (now - last)/1000); last = now; const T = window.__MIXEL_TUNING__;
  ctx.fillStyle = "#070b14"; ctx.fillRect(0,0,innerWidth,innerHeight);
  let vx=0, vy=0;
  if(keys.has("a")||keys.has("arrowleft")) vx-=1; if(keys.has("d")||keys.has("arrowright")) vx+=1;
  if(keys.has("w")||keys.has("arrowup")) vy-=1; if(keys.has("s")||keys.has("arrowdown")) vy+=1;
  if(vx||vy){ const l=Math.hypot(vx,vy); ship.x+=vx/l*T.shipSpeed*dt; ship.y+=vy/l*T.shipSpeed*dt; }
  ship.x = Math.max(20, Math.min(innerWidth-20, ship.x)); ship.y = Math.max(20, Math.min(innerHeight-20, ship.y));
  spawnAcc += dt * T.spawnRate * 2.2;
  while(spawnAcc >= 1){ spawnAcc -= 1; meteors.push({ x: 24+Math.random()*(innerWidth-48), y: -24, r: 12+Math.random()*16, vy: T.meteorSpeed*(0.8+Math.random()*0.4) }); }
  score += dt * 100; document.getElementById("score").textContent = "SCORE " + Math.floor(score);
  for(let i=meteors.length-1;i>=0;i--){
    const m = meteors[i]; m.y += m.vy * dt;
    ctx.fillStyle = "#f97316"; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI*2); ctx.fill();
    if(Math.hypot(m.x-ship.x, m.y-ship.y) < m.r + ship.r){ meteors=[]; score=0; break; }
    if(m.y > innerHeight + 40) meteors.splice(i,1);
  }
  ctx.fillStyle = T.accentColor; ctx.beginPath(); ctx.arc(ship.x, ship.y, ship.r, 0, Math.PI*2); ctx.fill();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
</script>
</body>
</html>
`,
  },
  {
    id: "blank-canvas",
    title: "空白项目",
    subtitle: "极简 HTML5 + tuning.json 骨架，适合从零交给本机 AI 编写",
    gameKind: "web-2d",
    accent: "#a78bfa",
    gradient: "linear-gradient(135deg, #131622 0%, #1d2133 55%, #11131b 100%)",
    tags: ["极简骨架", "AI 友好", "零依赖"],
    tuningJson: {
      schemaVersion: 1,
      title: { "zh-cn": "基础画布参数", en: "Starter Tuning" },
      params: [
        { key: "moveSpeed", label: { "zh-cn": "移动速度", en: "Move Speed" }, type: "number", min: 100, max: 600, step: 10, default: 280, group: "基础" },
        { key: "accentColor", label: { "zh-cn": "主色", en: "Accent" }, type: "color", default: "#d8ff3e", group: "视觉" },
      ],
    },
    indexHtml: `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Mixel Blank Project</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#0b0e14;color:#e2e8f0;font-family:system-ui,sans-serif}canvas{display:block;width:100%;height:100%}</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
window.__MIXEL_DEFAULT_TUNING__ = { moveSpeed: 280, accentColor: "#d8ff3e" };
${TUNING_BRIDGE_SNIPPET}
const c = document.getElementById("c"), ctx = c.getContext("2d");
function resize(){ c.width = innerWidth*devicePixelRatio; c.height = innerHeight*devicePixelRatio; ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0); }
addEventListener("resize", resize); resize();
const keys = new Set(); addEventListener("keydown", e => keys.add(e.key.toLowerCase())); addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
const p = { x: innerWidth/2, y: innerHeight/2 }; let last = performance.now();
function loop(now){
  const dt = Math.min(0.05, (now-last)/1000); last = now; const T = window.__MIXEL_TUNING__;
  ctx.fillStyle = "#0b0e14"; ctx.fillRect(0,0,innerWidth,innerHeight);
  let dx=0, dy=0;
  if(keys.has("a")||keys.has("arrowleft")) dx-=1; if(keys.has("d")||keys.has("arrowright")) dx+=1;
  if(keys.has("w")||keys.has("arrowup")) dy-=1; if(keys.has("s")||keys.has("arrowdown")) dy+=1;
  if(dx||dy){ const l=Math.hypot(dx,dy); p.x+=(dx/l)*T.moveSpeed*dt; p.y+=(dy/l)*T.moveSpeed*dt; }
  ctx.fillStyle = T.accentColor; ctx.beginPath(); ctx.arc(p.x, p.y, 18, 0, Math.PI*2); ctx.fill();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
</script>
</body>
</html>
`,
  },
];

export function listTemplateMetas(): DesktopTemplateMeta[] {
  return BUILTIN_TEMPLATES.map(({ id, title, subtitle, gameKind, accent, gradient, tags }) => ({
    id,
    title,
    subtitle,
    gameKind,
    accent,
    gradient,
    tags,
  }));
}

export function findBuiltinTemplate(id: string): BuiltinTemplateBundle {
  return BUILTIN_TEMPLATES.find((t) => t.id === id) ?? BUILTIN_TEMPLATES[0]!;
}
