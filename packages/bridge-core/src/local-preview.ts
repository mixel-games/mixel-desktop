import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { resolvePathInsideWorkspace } from "./workspace-guard.js";

const MIME_BY_EXT: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".wasm": "application/wasm",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".woff2": "font/woff2",
};

export interface LocalPreviewHandle {
  url: string;
  close(): Promise<void>;
}

/**
 * Starts a loopback-only (127.0.0.1) read-only static preview server strictly jailed to workspaceRoot.
 */
export async function startLocalPreviewServer(workspaceRoot: string): Promise<LocalPreviewHandle> {
  const server = http.createServer(async (req, res) => {
    try {
      const method = (req.method ?? "GET").toUpperCase();
      if (method !== "GET" && method !== "HEAD") {
        res.writeHead(405, { "content-type": "text/plain; charset=utf-8" });
        res.end("Method Not Allowed");
        return;
      }
      const parsed = new URL(req.url ?? "/", "http://127.0.0.1");
      let rel = decodeURIComponent(parsed.pathname).replace(/^\/+/, "");
      if (!rel || rel.endsWith("/")) {
        rel = `${rel}index.html`;
      }
      const resolved = await resolvePathInsideWorkspace(workspaceRoot, rel);
      const info = await stat(resolved);
      if (!info.isFile()) {
        res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
        res.end("Not Found");
        return;
      }
      const ext = path.extname(resolved).toLowerCase();
      const mime = MIME_BY_EXT[ext] ?? "application/octet-stream";
      res.writeHead(200, {
        "content-type": mime,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
      });
      if (method === "HEAD") {
        res.end();
        return;
      }
      const bytes = await readFile(resolved);
      res.end(bytes);
    } catch {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not Found");
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      resolve();
    });
  });

  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
