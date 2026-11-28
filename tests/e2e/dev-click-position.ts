/** Real Electron input into an opaque-origin iframe; no plugin backend or native approval is replaced. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { app, BrowserWindow } from "electron";
import { DesktopControl } from "../../src/main/dev/control.ts";
import { operationSchema } from "../../src/main/dev/protocol.ts";

const WAIT_STEP_MS = 20;
const WAIT_TRIES = 20;
const TEST_TIMEOUT_MS = 30000;
const root = process.argv[2];
if (!root || !path.isAbsolute(root)) throw new Error("An isolated evidence directory is required");
app.setPath("userData", path.join(root, "user-data"));
app.setPath("sessionData", path.join(root, "session-data"));
const checks: Array<{ name: string; ok: boolean; error?: string }> = [];
const deadline = setTimeout(() => {
  console.error("isolated click fixture exceeded its deadline");
  app.exit(2);
}, TEST_TIMEOUT_MS);
let window: BrowserWindow | undefined;
let server: http.Server | undefined;

function page(request: string): string {
  const url = new URL(request, "http://127.0.0.1");
  if (url.pathname === "/panel")
    return `<!doctype html><style>body{margin:0}button{position:absolute;top:0;width:50%;height:100%;border:0}#left{left:0}#right{left:50%}</style>
<button id="left">Left</button><button id="right" ${url.searchParams.has("disabled") ? "disabled" : ""}>Right</button>
<script>for(const button of document.querySelectorAll('button'))button.addEventListener('click',event=>parent.postMessage({id:button.id,trusted:event.isTrusted},'*'));
document.addEventListener('mousedown',event=>parent.postMessage({pointer:event.target.id,x:event.clientX,y:event.clientY},'*'));
let isolated=false;try{parent.document.body}catch{isolated=true}parent.postMessage({ready:true,isolated},'*');</script>`;
  return `<!doctype html><style>body{margin:0;height:600px}iframe{position:absolute;left:40px;top:40px;width:400px;height:200px;border:0}#duplicate{top:280px}#cover{position:absolute;left:240px;top:40px;width:200px;height:200px;background:black;z-index:2}</style>
<iframe id="panel" sandbox="allow-scripts" src="/panel${url.searchParams.has("disabled") ? "?disabled" : ""}"></iframe>
<button id="main-button" style="position:absolute;left:480px;top:40px;width:150px;height:200px">Main control</button>
${url.searchParams.has("duplicate") ? '<iframe id="duplicate" sandbox="allow-scripts" src="/panel"></iframe>' : ""}
${url.searchParams.has("cover") ? '<div id="cover"></div>' : ""}
<script>window.observed={ready:false,isolated:false,clicks:[],events:[]};addEventListener('message',event=>{if(event.source!==document.getElementById('panel').contentWindow)return;if(event.data.ready){observed.ready=true;observed.isolated=event.data.isolated&&event.origin==='null'}else if(event.data.id)observed.clicks.push(event.data);else observed.events.push(event.data)});document.addEventListener('mousedown',event=>observed.events.push({main:event.target.tagName,x:event.clientX,y:event.clientY}));document.getElementById('main-button').onclick=event=>observed.clicks.push({id:'main',trusted:event.isTrusted})</script>`;
}

async function check(name: string, run: () => Promise<void>) {
  try {
    await run();
    checks.push({ name, ok: true });
  } catch (error) {
    checks.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) });
  }
}

async function main() {
  assert.equal(process.versions.electron, process.argv[3], "use the checkout's locked Electron version");
  await app.whenReady();
  window = new BrowserWindow({
    show: false,
    width: 800,
    height: 600,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  window.show();
  window.focus();
  const wc = window.webContents;
  server = http.createServer((request, response) =>
    response.writeHead(200, { "content-type": "text/html" }).end(page(request.url ?? "/")),
  );
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const control = new DesktopControl();
  const observed = () => wc.executeJavaScript("window.observed");
  async function load(query = "") {
    await wc.loadURL(`${origin}/${query}`);
    for (let i = 0; i < WAIT_TRIES; i++) {
      if ((await observed()).ready) {
        window?.show();
        window?.focus();
        wc.focus();
        const image = await wc.capturePage(undefined, { stayAwake: true });
        assert.equal(image.isEmpty(), false, "fixture compositor is ready");
        return;
      }
      await sleep(WAIT_STEP_MS);
    }
    throw new Error("sandbox iframe did not become ready");
  }
  async function clicks(expected = 0) {
    for (let i = 0; i < WAIT_TRIES; i++) {
      await sleep(WAIT_STEP_MS);
      const state = await observed();
      if (state.clicks.length >= expected) return state.clicks;
    }
    console.log(JSON.stringify({ missingClicks: await observed() }));
    return (await observed()).clicks;
  }
  await check("opaque iframe remains isolated", async () => {
    await load();
    assert.equal((await observed()).isolated, true);
  });
  await check("main DOM real click control", async () => {
    await load();
    console.log(
      JSON.stringify({
        nativeVisible: window?.isVisible(),
        nativeFocused: window?.isFocused(),
        wcFocused: wc.isFocused(),
        pageFocused: await wc.executeJavaScript("document.hasFocus()"),
      }),
    );
    await control.click(wc, { selector: "#main-button" });
    assert.deepEqual(await clicks(1), [{ id: "main", trusted: true }]);
  });
  await check("default centre preserves real right-button click", async () => {
    await load();
    await control.click(wc, { selector: "#panel" });
    assert.deepEqual(await clicks(1), [{ id: "right", trusted: true }]);
  });
  await check("position selects separate left and right iframe buttons", async () => {
    await load();
    for (const x of [0.25, 0.75]) {
      const params = { selector: "#panel", position: { x, y: 0.5 } };
      await control.click(wc, params);
    }
    assert.deepEqual(await clicks(2), [
      { id: "left", trusted: true },
      { id: "right", trusted: true },
    ]);
  });
  await check("top-left boundary is inside; right boundary refuses an outside hit", async () => {
    await load();
    const inside = { selector: "#panel", position: { x: 0, y: 0 } };
    await control.click(wc, inside);
    const outside = { selector: "#panel", position: { x: 1, y: 0.5 } };
    await assert.rejects(control.click(wc, outside), /target-not-visible/);
    assert.deepEqual(await clicks(), [{ id: "left", trusted: true }]);
  });
  await check("cover refuses the chosen point without clicking", async () => {
    await load("?cover");
    const params = { selector: "#panel", position: { x: 0.75, y: 0.5 } };
    await assert.rejects(control.click(wc, params), /target-not-visible/);
    assert.deepEqual(await clicks(), []);
  });
  await check("ambiguous selector refuses without clicking", async () => {
    await load("?duplicate");
    await assert.rejects(control.click(wc, { selector: "iframe" }), /ambiguous-selector/);
    assert.deepEqual(await clicks(), []);
  });
  await check("inner disabled button receives no activation", async () => {
    await load("?disabled");
    const params = { selector: "#panel", position: { x: 0.75, y: 0.5 } };
    await control.click(wc, params);
    assert.deepEqual(await clicks(), []);
  });
  await check("wire schema permits positions and refuses an out-of-range point", async () => {
    assert.equal(
      operationSchema.safeParse({ method: "click", params: { selector: "#panel", position: { x: 0.25, y: 0.5 } } })
        .success,
      true,
    );
    assert.equal(
      operationSchema.safeParse({ method: "click", params: { selector: "#panel", position: { x: 1.01, y: 0.5 } } })
        .success,
      false,
    );
  });
}

void main()
  .catch((error) => checks.push({ name: "runner", ok: false, error: String(error) }))
  .finally(async () => {
    const report = {
      electron: process.versions.electron,
      chromium: process.versions.chrome,
      checks,
      ok: checks.length > 0 && checks.every((check) => check.ok),
    };
    await fs.writeFile(path.join(root, "report.json"), JSON.stringify(report, null, 2));
    window?.destroy();
    await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
    console.log(JSON.stringify(report));
    clearTimeout(deadline);
    app.exit(report.ok ? 0 : 1);
  });
