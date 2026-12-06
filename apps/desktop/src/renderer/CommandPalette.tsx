import React, { useEffect, useMemo, useRef, useState } from "react";
import { Compass, FolderOpen, Plus, Sparkles } from "lucide-react";
import { listTemplateMetas } from "../templates.js";
import type { AllowedDesktopRoute, DesktopProjectRecord } from "../types.js";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  projects: DesktopProjectRecord[];
  onSelectProject: (p: DesktopProjectRecord) => void;
  onCreateFromTemplate: (templateId: string, title?: string) => void;
  onPickFolder: () => void;
  onOpenCloudRoute: (route: AllowedDesktopRoute) => void;
}

export function CommandPalette({
  open,
  onClose,
  projects,
  onSelectProject,
  onCreateFromTemplate,
  onPickFolder,
  onOpenCloudRoute,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const templates = useMemo(() => listTemplateMetas(), []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedProjects = projects.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || p.path.toLowerCase().includes(q),
  );
  const matchedTemplates = templates.filter(
    (t) => !q || t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q),
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="palette-box" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          className="palette-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索本地项目、内置游戏模板或快捷命令…"
        />
        <div className="palette-list">
          <button
            type="button"
            className="palette-item"
            onClick={() => {
              onClose();
              onPickFolder();
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <FolderOpen size={15} /> 打开已有本地游戏文件夹
            </span>
            <span className="tag">本地目录</span>
          </button>
          <button
            type="button"
            className="palette-item"
            onClick={() => {
              onClose();
              onCreateFromTemplate("blank-canvas", "新游戏项目");
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Plus size={15} /> 新建空白 HTML5 游戏项目
            </span>
            <span className="tag lime">秒建</span>
          </button>

          {matchedProjects.map((p) => (
            <button
              key={p.path}
              type="button"
              className="palette-item"
              onClick={() => {
                onClose();
                onSelectProject(p);
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span className="project-orb" style={{ width: 12, height: 12, background: p.accent }} />
                <span>{p.name}</span>
              </span>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>本地项目</span>
            </button>
          ))}

          {matchedTemplates.map((t) => (
            <button
              key={t.id}
              type="button"
              className="palette-item"
              onClick={() => {
                onClose();
                onCreateFromTemplate(t.id, t.title);
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <Sparkles size={14} style={{ color: t.accent }} />
                <span>从模板创建：{t.title}</span>
              </span>
              <span className="tag">模板</span>
            </button>
          ))}

          <button
            type="button"
            className="palette-item"
            onClick={() => {
              onClose();
              onOpenCloudRoute("/arena");
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Compass size={14} /> 打开 Mixel Arena 派对大厅
            </span>
            <span className="tag">云端</span>
          </button>
          <button
            type="button"
            className="palette-item"
            onClick={() => {
              onClose();
              onOpenCloudRoute("/world");
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Compass size={14} /> 打开 Mixel World 3D 家园
            </span>
            <span className="tag">云端</span>
          </button>
        </div>
      </div>
    </div>
  );
}
