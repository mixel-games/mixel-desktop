import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { DesktopCredentialStore, type SafeStorageLike } from "../src/credentials.js";
import { startDesktopLocalDaemon } from "../src/daemon.js";
import { DesktopProjectStore } from "../src/projects.js";
import {
  buildHardenedWebPreferences,
  isAllowedExternalUrl,
  isAllowedNavigationUrl,
  resolveStudioOrigin,
  validateDesktopWorkspaceDir,
} from "../src/security.js";
import { DesktopTrayController } from "../src/tray.js";
import { checkForDesktopUpdates, isNewerSemver } from "../src/updater.js";
import { commitLocalTurnCheckpoint } from "@mixel/bridge-core";

test("Desktop v2 security policy enforces hardened webPreferences, strict origin allowlist, and safe workspace validation", async () => {
  const prefs = buildHardenedWebPreferences("/app/dist/preload.cjs");
  assert.equal(prefs.contextIsolation, true);
  assert.equal(prefs.nodeIntegration, false);
  assert.equal(prefs.sandbox, true);
  assert.equal(prefs.webSecurity, true);
  assert.equal(prefs.navigateOnDragDrop, false);

  assert.equal(resolveStudioOrigin({}), "https://mixel.games");
  assert.equal(resolveStudioOrigin({ MIXEL_STUDIO_URL: "http://127.0.0.1:43223" }), "http://127.0.0.1:43223");
  assert.equal(resolveStudioOrigin({ MIXEL_STUDIO_URL: "https://evil.example.com" }), "https://mixel.games");

  assert.equal(isAllowedNavigationUrl("https://mixel.games/studio", "https://mixel.games"), true);
  assert.equal(isAllowedNavigationUrl("https://evil.example.com/phish", "https://mixel.games"), false);
  assert.equal(isAllowedExternalUrl("https://github.com/mixel-games/mixel-desktop"), true);
  assert.equal(isAllowedExternalUrl("file:///etc/passwd"), false);

  const root = path.parse(process.cwd()).root;
  await assert.rejects(validateDesktopWorkspaceDir(root), /WORKSPACE_ROOT_DRIVE_REJECTED/);

  const tmp = await mkdtemp(path.join(os.tmpdir(), "mixel-desk-sec-"));
  try {
    const real = await validateDesktopWorkspaceDir(tmp);
    assert.ok(real.length > 0);
    const linkPath = path.join(tmp, "link-dir");
    const targetDir = path.join(tmp, "real-dir");
    await writeFile(path.join(tmp, "file.txt"), "x", "utf8");
    await assert.rejects(validateDesktopWorkspaceDir(path.join(tmp, "file.txt")), /WORKSPACE_NOT_DIRECTORY/);
    try {
      await symlink(targetDir, linkPath, "junction");
      await assert.rejects(validateDesktopWorkspaceDir(linkPath), /WORKSPACE_SYMLINK_REJECTED/);
    } catch {
      // Skip symlink creation if OS policy restricts junction creation.
    }
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("DesktopCredentialStore encrypts tokens via safeStorage and never writes plaintext to disk", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "mixel-desk-cred-"));
  try {
    const mockSafe: SafeStorageLike = {
      isEncryptionAvailable: () => true,
      encryptString: (plain) => Buffer.from(Buffer.from(plain, "utf8").reverse()),
      decryptString: (buf) => Buffer.from(buf).reverse().toString("utf8"),
    };
    const secret = "mxl_brg_super_secret_token_value_12345";
    const store = new DesktopCredentialStore(dir, mockSafe);
    const saved = await store.saveSecret("bridge:default", secret);
    assert.deepEqual(saved, { persisted: true, encrypted: true });

    // Confirm raw file on disk does NOT contain plaintext secret!
    const rawDisk = await readFile(path.join(dir, "credentials.enc.json"), "utf8");
    assert.equal(rawDisk.includes(secret), false);
    assert.match(rawDisk, /v1:safe:/);

    assert.equal(await store.loadSecret("bridge:default"), secret);
    assert.equal(await store.clearSecret("bridge:default"), true);
    assert.equal(await store.loadSecret("bridge:default"), null);

    // Fallback when OS encryption is unavailable: memory-only, NEVER writes plaintext to disk!
    const memOnlyDir = path.join(dir, "mem-only");
    const memStore = new DesktopCredentialStore(memOnlyDir, {
      isEncryptionAvailable: () => false,
      encryptString: () => {
        throw new Error("should not call");
      },
      decryptString: () => {
        throw new Error("should not call");
      },
    });
    const memSaved = await memStore.saveSecret("bridge:mem", secret);
    assert.deepEqual(memSaved, { persisted: false, encrypted: false });
    assert.equal(await memStore.loadSecret("bridge:mem"), secret);
    await assert.rejects(readFile(path.join(memOnlyDir, "credentials.enc.json"), "utf8"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("DesktopLocalDaemon enforces 256-bit Bearer auth, serves local preview, runs conflict-safe undo and channel exports", async () => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "mixel-desk-daemon-"));
  const daemon = await startDesktopLocalDaemon();
  try {
    await writeFile(
      path.join(workspace, "index.html"),
      '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Desk</title></head><body><h1>Base</h1></body></html>\n',
      "utf8",
    );

    // 1. Unauthorized call rejected with 401
    const unauth = await fetch(`${daemon.url}/health`);
    assert.equal(unauth.status, 401);

    const authHeaders = {
      authorization: `Bearer ${daemon.token}`,
      "content-type": "application/json",
    };

    // 2. Authenticated health check succeeds
    const healthRes = await fetch(`${daemon.url}/health`, { headers: authHeaders });
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; harnesses: unknown[] };
    assert.equal(health.ok, true);
    assert.ok(Array.isArray(health.harnesses) && health.harnesses.length === 4);

    // 3. Open workspace & start local loopback preview
    const openRes = await fetch(`${daemon.url}/workspaces/open`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ path: workspace }),
    });
    assert.equal(openRes.status, 200);
    const opened = (await openRes.json()) as { workspaceDir: string; headCommitSha: string };
    assert.ok(opened.headCommitSha);

    const previewRes = await fetch(`${daemon.url}/workspaces/preview`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ path: workspace }),
    });
    assert.equal(previewRes.status, 200);
    const preview = (await previewRes.json()) as { url: string };
    assert.match(preview.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    const served = await fetch(preview.url);
    assert.equal(served.status, 200);
    assert.match(await served.text(), /<h1>Base<\/h1>/);

    // 4. Simulate AI turn + author edit conflict -> diff + conflict-safe undo returns 409 preserving manual edit
    await writeFile(
      path.join(workspace, "index.html"),
      '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Desk</title></head><body><h1>AI Edit</h1></body></html>\n',
      "utf8",
    );
    const turnCommit = await commitLocalTurnCheckpoint(workspace, "turn_desk_01");
    assert.ok(turnCommit.commitSha);

    const diffRes = await fetch(`${daemon.url}/workspaces/diff`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ path: workspace, baseSha: opened.headCommitSha, headSha: turnCommit.commitSha }),
    });
    assert.equal(diffRes.status, 200);
    const diffJson = (await diffRes.json()) as { totalAdded: number; totalRemoved: number };
    assert.equal(diffJson.totalAdded, 1);
    assert.equal(diffJson.totalRemoved, 1);

    await writeFile(
      path.join(workspace, "index.html"),
      '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Desk</title></head><body><h1>Manual Edit</h1></body></html>\n',
      "utf8",
    );
    const undoConflictRes = await fetch(`${daemon.url}/workspaces/undo`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ path: workspace, baseSha: opened.headCommitSha, headSha: turnCommit.commitSha }),
    });
    assert.equal(undoConflictRes.status, 409);
    assert.match(await readFile(path.join(workspace, "index.html"), "utf8"), /<h1>Manual Edit<\/h1>/);

    // 5. Multi-channel export (itch-zip + wechat-preflight)
    for (const target of ["offline-zip", "itch-zip", "wechat-preflight", "taptap-h5"] as const) {
      const expRes = await fetch(`${daemon.url}/workspaces/export`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ path: workspace, target, title: "Desktop Sample" }),
      });
      assert.equal(expRes.status, 200);
      const expJson = (await expRes.json()) as { ok: boolean; archiveBytes: number; report: { target: string } };
      assert.equal(expJson.ok, true);
      assert.equal(expJson.report.target, target);
      assert.ok(expJson.archiveBytes > 100);
    }
  } finally {
    await daemon.close();
    await rm(workspace, { recursive: true, force: true });
  }
});

test("DesktopTrayController and updater enforce unread badges and HTTPS release origin checks", async () => {
  let badge = 0;
  let tooltip = "";
  let focused = 0;
  let navigated = "";
  let clickTrigger: (() => void) | null = null;

  const controller = new DesktopTrayController({
    setTooltip: (t) => {
      tooltip = t;
    },
    setBadgeCount: (c) => {
      badge = c;
    },
    showNotification: (_t, _b, onClick) => {
      clickTrigger = onClick;
    },
    focusWindow: () => {
      focused++;
    },
    navigateRoute: (r) => {
      navigated = r;
    },
  });

  // Focused window skips noisy background badge
  controller.notify({ kind: "turn-completed", title: "Done", body: "Built v2" }, true);
  assert.equal(badge, 0);

  // Unfocused window increments unread badge & shows notification
  controller.notify({ kind: "approval-required", title: "Review", body: "Waiting for approval" }, false);
  assert.equal(badge, 1);
  assert.match(tooltip, /1 unread/);
  assert.ok(clickTrigger);
  (clickTrigger as () => void)();
  assert.equal(badge, 0);
  assert.equal(focused, 1);

  controller.openQuickRoute("/arena");
  assert.equal(navigated, "/arena");

  // Updater checks
  assert.equal(isNewerSemver("2.0.0-alpha.1", "2.0.0"), true);
  assert.equal(isNewerSemver("2.0.0", "2.0.1"), true);
  assert.equal(isNewerSemver("2.1.0", "2.0.9"), false);

  await assert.rejects(
    checkForDesktopUpdates({ currentVersion: "2.0.0", endpoint: "http://evil.example.com/latest" }),
    /UNTRUSTED_UPDATE_ORIGIN/,
  );

  const update = await checkForDesktopUpdates({
    currentVersion: "2.0.0-alpha.1",
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          tag_name: "v2.0.0",
          html_url: "https://github.com/mixel-games/mixel-desktop/releases/tag/v2.0.0",
        }),
        { status: 200 },
      ),
  });
  assert.equal(update.updateAvailable, true);
  assert.equal(update.latestVersion, "2.0.0");
});

test("DesktopProjectStore scaffolds playable templates with tuning.json and daemon inspects + saves live tuning", async () => {
  const userData = await mkdtemp(path.join(os.tmpdir(), "mixel-desk-proj-"));
  const projectsRoot = path.join(userData, "games");
  const daemon = await startDesktopLocalDaemon();
  try {
    const store = new DesktopProjectStore(userData, "https://mixel.games");
    const scaffolded = await store.scaffoldProject({
      name: "流星测试",
      templateId: "meteor-dodge",
      parentDir: projectsRoot,
    });
    const registered = await daemon.registerWorkspace(scaffolded.dirPath);
    const savedRecord = await store.upsertProject({
      path: registered.workspaceDir,
      name: scaffolded.name,
      templateId: scaffolded.templateId,
      headCommitSha: registered.headCommitSha,
    });
    assert.equal(savedRecord.hasTuning, true);

    const listed = await store.listProjects();
    assert.equal(listed.length, 1);
    assert.equal(listed[0]?.name, "流星测试");

    const inspected = await daemon.inspectWorkspace(registered.workspaceDir);
    assert.ok(inspected.previewUrl.startsWith("http://127.0.0.1:"));
    assert.ok(inspected.tuning && inspected.tuning.params.length >= 4);
    assert.ok(inspected.files.some((f) => f.relPath === "index.html"));

    const savedTuning = await daemon.saveTuning(registered.workspaceDir, { shipSpeed: 480 });
    assert.equal(savedTuning.ok, true);
    assert.ok(savedTuning.headCommitSha);

    const filePreview = await daemon.readWorkspaceFile(registered.workspaceDir, "tuning.json");
    assert.match(filePreview.content, /"default": 480/);
  } finally {
    await daemon.close();
    await rm(userData, { recursive: true, force: true });
  }
});

test("3D Toy templates vendor offline runtime bundle and Local L2 Room Lab syncs humans + AI bot backfill over WebSocket", async () => {
  const userData = await mkdtemp(path.join(os.tmpdir(), "mixel-desk-3d-"));
  const fakeRuntime = path.join(userData, "mixel-toy-runtime.js");
  await writeFile(fakeRuntime, "window.MixelAvatar3D={};window.THREE={};window.MIXEL={};", "utf8");
  const daemon = await startDesktopLocalDaemon();
  try {
    // 1. Scaffold 3D Toy Canyon & 3D Multiplayer Tycoon templates with offline runtime vendored
    const store = new DesktopProjectStore(userData, "https://mixel.games", fakeRuntime);
    const canyon = await store.scaffoldProject({
      name: "峡谷测试",
      templateId: "toy-canyon-sandbox",
      parentDir: path.join(userData, "games"),
    });
    const vendorBytes = await readFile(path.join(canyon.dirPath, "vendor", "mixel-toy-runtime.js"), "utf8");
    assert.match(vendorBytes, /MixelAvatar3D/);
    const canyonHtml = await readFile(path.join(canyon.dirPath, "index.html"), "utf8");
    assert.match(canyonHtml, /mixel-avatar-sync/);

    // 2. Real RFC 6455 WebSocket E2E against LocalRoomLab (welcome -> AI bot fill -> human replaces bot -> state_batch)
    const wsUrl = `${daemon.url.replace(/^http:/, "ws:")}/l2/room/toy-tycoon-room/lab-e2e?max=4&fill=3&bots=1&botDelayMs=5000`;
    const ws1Messages: Array<Record<string, unknown>> = [];
    const ws2Messages: Array<Record<string, unknown>> = [];

    const ws1 = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws1.addEventListener("message", (ev) => {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        ws1Messages.push(msg);
        if (msg.type === "welcome") resolve();
      });
      ws1.addEventListener("error", () => reject(new Error("ws1 error")));
    });
    assert.equal(ws1Messages[0]?.type, "welcome");

    // Immediately trigger AI Toy-Neighbor bot backfill -> room fills to targetFill=3 (1 human + 2 AI bots)
    const addedBots = daemon.roomLabBackfillNow("toy-tycoon-room/lab-e2e");
    assert.equal(addedBots.length, 2);
    const roomsBefore = daemon.roomLabList();
    assert.equal(roomsBefore[0]?.humanCount, 1);
    assert.equal(roomsBefore[0]?.botCount, 2);

    // Connect human Player 2 -> automatically replaces 1 AI bot (`replacedBotId`) and receives state_batch from Player 1
    const ws2 = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws2.addEventListener("message", (ev) => {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        ws2Messages.push(msg);
        if (msg.type === "welcome") resolve();
      });
      ws2.addEventListener("error", () => reject(new Error("ws2 error")));
    });

    const roomsAfter = daemon.roomLabList();
    assert.equal(roomsAfter[0]?.humanCount, 2);
    assert.equal(roomsAfter[0]?.botCount, 1);

    ws1.send(JSON.stringify({ type: "state", patch: { x: 3.5, z: -2.25, act: "run", score: 40 } }));
    await new Promise<void>((resolve) => {
      const check = () => {
        const batch = ws2Messages.find(
          (m) =>
            m.type === "state_batch" &&
            Array.isArray(m.updates) &&
            (m.updates as Array<{ patch?: { score?: number } }>).some((u) => u.patch?.score === 40),
        );
        if (batch) resolve();
        else setTimeout(check, 30);
      };
      check();
    });

    ws1.close();
    ws2.close();
  } finally {
    await daemon.close();
    await rm(userData, { recursive: true, force: true });
  }
});
