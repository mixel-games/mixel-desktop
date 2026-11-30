import { type BrowserWindow, WebContentsView } from "electron";
import { catalogPath, parseCatalog, surfacePath, type MixelBounds, type MixelQuery, type MixelViewRequest } from "../../shared/mixel-library.ts";
import { workspacePages } from "../../shared/workspace-links.ts";
import { localizedPath, workshopSession } from "./mixel-workshop.ts";

const origin = new URL(workspacePages.website).origin;

/** Public cards and a sandboxed, preload-free view for the official player or account page. */
export function mixelLibrary(getWindow: () => BrowserWindow | null) {
  let active: { view: WebContentsView; host: BrowserWindow; url: string; ready: Promise<void> } | null = null;
  function close() {
    if (!active) return;
    const { host, view } = active;
    active = null;
    if (!host.isDestroyed()) host.contentView.removeChildView(view);
    if (!view.webContents.isDestroyed()) view.webContents.close();
  }

  function create(host: BrowserWindow, url: string) {
    const view = new WebContentsView({ webPreferences: { session: workshopSession(), sandbox: true,
      contextIsolation: true, nodeIntegration: false, webSecurity: true, navigateOnDragDrop: false } });
    const contents = view.webContents;
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    const inPage = (to: string) => {
      try { const dest = new URL(to); return dest.origin === origin && dest.pathname === new URL(url).pathname; }
      catch { return false; }
    };
    contents.on("will-navigate", (event, to) => { if (!inPage(to)) event.preventDefault(); });
    contents.on("will-redirect", (event, to, _inPlace, mainFrame) => { if (mainFrame && !inPage(to)) event.preventDefault(); });
    view.setVisible(false);
    host.contentView.addChildView(view);
    const onClosed = () => { if (active?.view === view) close(); };
    const renderer = host.webContents;
    host.once("closed", onClosed);
    renderer.once("render-process-gone", onClosed);
    renderer.on("did-start-navigation", onParentNavigation);
    function onParentNavigation(_e: Electron.Event, _url: string, sameDocument: boolean, mainFrame: boolean) {
      if (mainFrame && !sameDocument) onClosed();
    }
    contents.once("destroyed", () => {
      host.removeListener("closed", onClosed);
      renderer.removeListener("render-process-gone", onClosed);
      renderer.removeListener("did-start-navigation", onParentNavigation);
    });
    return { host, view, url, ready: contents.loadURL(url) };
  }

  async function show(request: MixelViewRequest | null) {
    if (request === null) { close(); return; }
    const url = new URL(localizedPath(surfacePath(request.surface)), origin).href;
    if (request.bounds === null) { active?.view.setVisible(false); return; }
    const host = getWindow();
    if (!host || host.isDestroyed()) { close(); return; }
    const bounds = fittedBounds(request.bounds, host);
    if (!active || active.url !== url || active.host !== host || active.view.webContents.isDestroyed()) {
      close();
      active = create(host, url);
    }
    const current = active;
    current.view.setBounds(bounds);
    current.view.setVisible(true);
    try { await current.ready; }
    catch (e) { if (current === active) { close(); throw e; } }
  }

  return { show, close, async catalog(query: MixelQuery, signal?: AbortSignal) {
    const response = await workshopSession().fetch(new URL(catalogPath(query), origin).href, {
      credentials: "omit", redirect: "error", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("Mixel catalog unavailable");
    return parseCatalog(await response.json());
  } };
}

function fittedBounds(raw: MixelBounds, host: BrowserWindow): MixelBounds {
  if (!raw || ![raw.x, raw.y, raw.width, raw.height].every(v => Number.isFinite(v) && v >= 0))
    throw new Error("Invalid Mixel view bounds");
  const [width = 0, height = 0] = host.getContentSize();
  const zoom = host.webContents.getZoomFactor();
  const x = Math.min(width, Math.round(raw.x * zoom));
  const y = Math.min(height, Math.round(raw.y * zoom));
  return { x, y, width: Math.min(width - x, Math.round(raw.width * zoom)), height: Math.min(height - y, Math.round(raw.height * zoom)) };
}
