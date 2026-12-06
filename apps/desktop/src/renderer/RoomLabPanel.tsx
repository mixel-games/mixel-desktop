import React, { useEffect, useState } from "react";
import { Bot, Columns2, Radio, RefreshCw, Trash2, UserPlus, Users } from "lucide-react";
import type { DesktopRoomLabSummary } from "../types.js";
import { getDesktopBridge } from "./bridge-client.js";

interface RoomLabPanelProps {
  splitPlayer2: boolean;
  onToggleSplitPlayer2: () => void;
  onReloadPreviews: () => void;
}

export function RoomLabPanel({ splitPlayer2, onToggleSplitPlayer2, onReloadPreviews }: RoomLabPanelProps) {
  const bridge = getDesktopBridge();
  const [gatewayUrl, setGatewayUrl] = useState("");
  const [rooms, setRooms] = useState<DesktopRoomLabSummary[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function refresh() {
    const res = await bridge.roomLabList();
    if (res.ok) {
      setGatewayUrl(res.gatewayUrl);
      setRooms(res.rooms);
    }
  }

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 1200);
    return () => clearInterval(timer);
  }, []);

  const primaryRoom = rooms[0];

  async function handleBackfill() {
    const res = await bridge.roomLabBackfillNow(primaryRoom?.key ?? "");
    setRooms(res.rooms);
    setStatusMsg("已立即触发 AI 潮玩邻居补位（模拟 3 秒防鬼服机制）");
  }

  async function handleInjectBot() {
    const res = await bridge.roomLabInjectBot(primaryRoom?.key ?? "");
    setRooms(res.rooms);
    setStatusMsg(res.ok ? "已注入 +1 名 AI 潮玩邻居" : "房间已满或尚无游戏连入本地 L2 房间");
  }

  async function handleResetBots() {
    const res = await bridge.roomLabReset(primaryRoom?.key ?? "");
    setRooms(res.rooms);
    setStatusMsg(res.ok ? "已清空当前房间内的 AI 补位机器人" : "当前无活跃房间");
  }

  return (
    <div
      style={{
        background: "var(--bg-shell)",
        border: "1px solid var(--border-subtle)",
        borderRadius: 12,
        padding: 14,
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <strong style={{ fontSize: 13.5, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Radio size={14} style={{ color: "var(--cyan)" }} /> 本地 L2 联机实验室
        </strong>
        <button type="button" className="icon-btn" title="刷新房间" onClick={() => void refresh()}>
          <RefreshCw size={13} />
        </button>
      </div>

      <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
        内置环回版 `MixelRoomDO`（10Hz 状态同步 + 3 秒 AI 潮玩补位 + 真人顶替机器人），离线无需部署 Cloudflare Worker 即可完整调试多人游戏。
      </div>

      <button
        type="button"
        className={`btn${splitPlayer2 ? " primary" : ""}`}
        style={{ justifyContent: "center" }}
        onClick={onToggleSplitPlayer2}
      >
        <Columns2 size={14} /> {splitPlayer2 ? "关闭双视口玩家 2" : "开启双视口同屏联机（Player 1 + 2）"}
      </button>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <button type="button" className="btn" disabled={!primaryRoom} onClick={() => void handleBackfill()}>
          <Bot size={13} /> 立即补满 AI
        </button>
        <button type="button" className="btn" disabled={!primaryRoom} onClick={() => void handleInjectBot()}>
          <UserPlus size={13} /> +1 AI 邻居
        </button>
        <button type="button" className="btn danger" disabled={!primaryRoom} onClick={() => void handleResetBots()}>
          <Trash2 size={13} /> 清空 AI
        </button>
        <button type="button" className="btn" onClick={onReloadPreviews}>
          <RefreshCw size={13} /> 重连视口
        </button>
      </div>

      {statusMsg && <div className="tag lime">{statusMsg}</div>}

      <div className="tuning-row" style={{ gap: 4 }}>
        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>本地 WebSocket 网关</div>
        <code style={{ fontSize: 11, color: "var(--cyan)", wordBreak: "break-all" }}>
          {gatewayUrl ? `${gatewayUrl.replace(/^http/, "ws")}/l2/room/:gameId/:roomId` : "守护进程离线"}
        </code>
      </div>

      {rooms.length === 0 ? (
        <div className="tuning-row" style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
          当前尚无游戏接入 `MIXEL.room`。创建或打开「3D 轻联机潮玩大亨」模板即可自动连入本房间并实时看到 3 秒 AI 潮玩补位。
        </div>
      ) : (
        rooms.map((r) => (
          <div key={r.key} className="tuning-row" style={{ gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 12.5, fontWeight: 650, display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Users size={13} /> {r.roomId}
              </span>
              <span className="tag green">
                真人 {r.humanCount} · AI {r.botCount} / {r.maxPlayers}
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {r.members.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: 11.5,
                    padding: "5px 8px",
                    borderRadius: 7,
                    background: "rgba(255,255,255,0.03)",
                  }}
                >
                  <span>
                    #{m.seat + 1} {m.isBot ? "🤖" : "👤"} {m.name}
                  </span>
                  <span style={{ color: "var(--text-muted)", fontFamily: "monospace", fontSize: 10.5 }}>
                    ({Number(m.state.x ?? 0).toFixed(1)}, {Number(m.state.z ?? 0).toFixed(1)})
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
