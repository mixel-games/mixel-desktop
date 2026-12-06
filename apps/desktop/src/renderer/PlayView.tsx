import React, { useMemo, useState } from "react";
import { Compass, ExternalLink, Gamepad2, Globe, Play, Sparkles, Users } from "lucide-react";
import { listTemplateMetas } from "../templates.js";
import type { AllowedDesktopRoute, DesktopProjectRecord } from "../types.js";
import { getDesktopBridge } from "./bridge-client.js";

interface PlayViewProps {
  projects: DesktopProjectRecord[];
  onOpenCloudRoute: (route: AllowedDesktopRoute) => void;
  onCreateFromTemplate: (templateId: string, title?: string) => void;
  onOpenProjectWorkbench: (project: DesktopProjectRecord) => void;
}

const CLOUD_DESTINATIONS: Array<{
  route: AllowedDesktopRoute;
  title: string;
  subtitle: string;
  badge: string;
  gradient: string;
  icon: "arena" | "world" | "discover";
}> = [
  {
    route: "/arena",
    title: "Mixel Arena · 派对联机大厅",
    subtitle: "即时开房游玩经典德州与多人派对小游戏，实时匹配好友同局",
    badge: "实时联机",
    gradient: "linear-gradient(135deg, #271329 0%, #5c1945 55%, #1d1633 100%)",
    icon: "arena",
  },
  {
    route: "/world",
    title: "Mixel World · 3D 居民家园",
    subtitle: "首方 Three.js 共享社区空间，装扮家园、收藏作品并串门共访",
    badge: "3D 世界",
    gradient: "linear-gradient(135deg, #0d2238 0%, #144d53 55%, #102a43 100%)",
    icon: "world",
  },
  {
    route: "/discover",
    title: "Discover · 玩家社区与基因 Remix",
    subtitle: "浏览社区高分原创 2D/3D 游戏，试玩并一键二改出你的专属版本",
    badge: "社区精选",
    gradient: "linear-gradient(135deg, #1b2214 0%, #2e4019 55%, #121b18 100%)",
    icon: "discover",
  },
];

export function PlayView({
  projects,
  onOpenCloudRoute,
  onCreateFromTemplate,
  onOpenProjectWorkbench,
}: PlayViewProps) {
  const bridge = getDesktopBridge();
  const templates = useMemo(() => listTemplateMetas(), []);
  const [playingProject, setPlayingProject] = useState<{ name: string; url: string } | null>(null);

  async function launchLocalPlay(project: DesktopProjectRecord) {
    const res = await bridge.openLocalPreview(project.path);
    if (res.ok && res.url) {
      setPlayingProject({ name: project.name, url: res.url });
    }
  }

  return (
    <div className="main-scroll">
      <div className="home-container">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h1 className="hero-title" style={{ textAlign: "left", fontSize: 24 }}>
              Mixel 游玩中心
            </h1>
            <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 4 }}>
              即刻进入云端多人派对与 3D 世界，或在桌面端直接试玩你的本地游戏作品
            </div>
          </div>
          {playingProject && (
            <button type="button" className="btn" onClick={() => setPlayingProject(null)}>
              关闭试玩窗口
            </button>
          )}
        </div>

        {playingProject && (
          <div style={{ height: 480, borderRadius: 16, overflow: "hidden", border: "1px solid var(--border-strong)", background: "#06080c" }}>
            <iframe
              src={playingProject.url}
              title={`Play ${playingProject.name}`}
              sandbox="allow-scripts allow-pointer-lock allow-forms"
              style={{ width: "100%", height: "100%", border: 0 }}
            />
          </div>
        )}

        <section>
          <div className="section-head">
            <h2 className="section-title">云端联机与 Mixel 生态</h2>
          </div>
          <div className="card-grid-3">
            {CLOUD_DESTINATIONS.map((d) => (
              <button
                key={d.route}
                type="button"
                className="template-card"
                onClick={() => onOpenCloudRoute(d.route)}
              >
                <div className="template-cover" style={{ background: d.gradient, height: 124 }}>
                  <span className="template-cover-badge">{d.badge}</span>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "#fff" }}>
                    {d.icon === "arena" ? <Users size={22} /> : d.icon === "world" ? <Globe size={22} /> : <Compass size={22} />}
                    <ExternalLink size={15} style={{ opacity: 0.75 }} />
                  </div>
                </div>
                <div className="template-body">
                  <div className="template-title">{d.title}</div>
                  <div className="template-sub">{d.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section>
          <div className="section-head">
            <h2 className="section-title">本机游戏库（离线直接开玩）</h2>
          </div>
          {projects.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
              本地还没有游戏项目，从下方精选母版一键克隆即可离线试玩与改版。
            </div>
          ) : (
            <div className="card-grid-3">
              {projects.map((p) => (
                <div key={p.path} className="project-card">
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <Gamepad2 size={18} style={{ color: p.accent }} />
                    <strong style={{ fontSize: 14 }}>{p.name}</strong>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="button" className="btn primary" style={{ flex: 1, justifyContent: "center" }} onClick={() => void launchLocalPlay(p)}>
                      <Play size={13} /> 立即试玩
                    </button>
                    <button type="button" className="btn" onClick={() => onOpenProjectWorkbench(p)}>
                      改版
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="section-head">
            <h2 className="section-title">开源可玩母版（一键克隆并二改）</h2>
          </div>
          <div className="card-grid-4">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                className="template-card"
                onClick={() => onCreateFromTemplate(t.id, t.title)}
              >
                <div className="template-cover" style={{ background: t.gradient }}>
                  <span className="template-cover-badge">{t.tags[0]}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, color: "#fff" }}>
                    <Sparkles size={13} /> 克隆到本地二改
                  </span>
                </div>
                <div className="template-body">
                  <div className="template-title">{t.title}</div>
                  <div className="template-sub">{t.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
