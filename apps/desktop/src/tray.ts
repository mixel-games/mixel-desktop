import type { AllowedDesktopRoute, BackgroundNotifyPayload } from "./types.js";

export interface TrayAdapter {
  setTooltip(text: string): void;
  setBadgeCount(count: number): void;
  showNotification(title: string, body: string, onClick: () => void): void;
  focusWindow(): void;
  navigateRoute(route: AllowedDesktopRoute): void;
}

/**
 * Manages OS system tray / Dock unread badge state and native notifications
 * when background AI turns finish or wait for creator approval (Spec 034 · T3.2).
 */
export class DesktopTrayController {
  private unreadCount = 0;
  private readonly adapter: TrayAdapter;

  constructor(adapter: TrayAdapter) {
    this.adapter = adapter;
    this.syncBadge();
  }

  getUnreadCount(): number {
    return this.unreadCount;
  }

  notify(payload: BackgroundNotifyPayload, windowFocused: boolean): void {
    if (!windowFocused) {
      this.unreadCount =
        typeof payload.unreadCount === "number" && Number.isFinite(payload.unreadCount)
          ? Math.max(0, Math.min(99, Math.floor(payload.unreadCount)))
          : Math.min(99, this.unreadCount + 1);
      this.syncBadge();
      this.adapter.showNotification(
        payload.title.slice(0, 80) || "Mixel Studio",
        payload.body.slice(0, 200),
        () => {
          this.clearUnread();
          this.adapter.focusWindow();
        },
      );
    }
  }

  clearUnread(): void {
    this.unreadCount = 0;
    this.syncBadge();
  }

  openQuickRoute(route: AllowedDesktopRoute): void {
    this.clearUnread();
    this.adapter.focusWindow();
    this.adapter.navigateRoute(route);
  }

  private syncBadge(): void {
    this.adapter.setBadgeCount(this.unreadCount);
    this.adapter.setTooltip(
      this.unreadCount > 0
        ? `Mixel Studio (${this.unreadCount} unread update${this.unreadCount > 1 ? "s" : ""})`
        : "Mixel Studio Desktop",
    );
  }
}
