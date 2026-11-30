import { useEffect, useState } from "react";
import { intlLocale, t } from "../../shared/i18n.ts";
import { openSettings, SettingsSection } from "../settings-navigation.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.tsx";
import { Icon } from "../ui/icons.tsx";
import { studio } from "../state/studio.ts";
import { notifyProblem } from "../state/toasts.ts";
import {
  refreshMixelAccount,
  setMixelAccount,
  showMixelGame,
  showMixelLocation,
  useMixelNavigation,
} from "./mixel-navigation.ts";
import type { MixelSurface } from "../../shared/mixel-library.ts";

import { joinedWhen } from "./ProfilePlate.tsx";
import { CreditsShard } from "./CreditsShard.tsx";
import { FriendsRail } from "./SidebarFriends.tsx";
import type { MixelFriend } from "../../shared/mixel-friends.ts";
import { workspacePages } from "../../shared/workspace-links.ts";

function Avatar({ src, size }: { src?: string; size: number }) {
  const [failed, setFailed] = useState<string>();
  return src && failed !== src ? (
    <img src={src} width={size} height={size} alt="" className="rounded-full" onError={() => setFailed(src)} />
  ) : (
    <Icon name="character" size={size} />
  );
}

export function MixelFriends({ play }: { play: () => void }) {
  const account = useMixelNavigation((s) => s.account);
  if (account?.status !== "connected") return null;
  return <FriendList key={account.id} owner={account.id} play={play} />;
}

function FriendList({ owner, play }: { owner: string; play: () => void }) {
  const available = useMixelNavigation((s) => s.friendsAvailable);
  const shown = useMixelNavigation((s) => s.location?.surface.page === "friends");
  const [items, setItems] = useState<MixelFriend[]>([]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let loading = false;
    const refresh = async () => {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const friends = await window.studio.readMixelFriends(owner);
        if (active) {
          if (friends.status === "signed-out") {
            setItems([]);
            await refreshMixelAccount();
            return;
          }
          useMixelNavigation.setState({ friendsAvailable: friends.status === "ready" });
          setItems(friends.status === "ready" ? friends.items : []);
          setError(false);
        }
      } catch {
        if (active) {
          setItems([]);
          setError(true);
        }
      } finally {
        loading = false;
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [owner, attempt]);
  if (available === false && !error)
    return <div className="sidebar-friends px-3 py-2 text-sm text-ink-3">{t("Friends are not available yet.")}</div>;
  return (
    <FriendsRail
      friendsShown={shown}
      openFriends={() => {
        showMixelLocation({ page: "friends" }, t("Friends"));
        play();
      }}
      hasRows={error || items.length > 0}
    >
      {error && (
        <button type="button" className="mixel-recent" onClick={() => setAttempt((n) => n + 1)}>
          {t("Could not load friends. Retry")}
        </button>
      )}
      {items.map((friend) => (
        <div className="sidebar-game sidebar-friend" key={friend.id} data-analytics-mask>
          <button
            type="button"
            className="sidebar-game-select sidebar-friend-open"
            onClick={() => {
              showMixelLocation({ page: "profile", id: friend.id }, friend.name);
              play();
            }}
          >
            <Avatar
              size={28}
              src={
                friend.avatarRecipe
                  ? new URL("/api/resident-image/" + friend.avatarRecipe + "/portrait", workspacePages.website).href
                  : undefined
              }
            />
            <span className="sidebar-friend-name truncate">{friend.name}</span>
          </button>
        </div>
      ))}
    </FriendsRail>
  );
}

export function MixelPlate({ play }: { play: () => void }) {
  const friendsAvailable = useMixelNavigation((s) => s.friendsAvailable);
  const account = useMixelNavigation((s) => s.account);
  const refresh = () => void refreshMixelAccount().catch(() => {});
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  const connected = account?.status === "connected" ? account : null;
  const owner = connected?.id;
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<{ owner: string; label: string }>();
  useEffect(() => {
    let active = true;
    setPlan(undefined);
    if (open && owner)
      void window.studio
        .readMixelMembership(owner)
        .then((tier) => {
          if (active && tier)
            setPlan({
              owner,
              label: tier === "free" ? t("Free") : { basic: "Basic", pro: "Pro", ultra: "Ultra" }[tier],
            });
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, owner]);
  const joined = joinedWhen(connected?.joinedAt ?? null);
  function page(surface: MixelSurface, title: string) {
    showMixelLocation(surface, title);
    play();
  }
  return (
    <DropdownMenu
      onOpenChange={(next) => {
        setOpen(next);
        if (next) refresh();
      }}
    >
      <DropdownMenuTrigger className="mixel-plate" data-analytics-mask>
        <Avatar src={connected?.avatar} size={28} />
        <strong>{connected?.name ?? t("Account")}</strong>
        {connected && <span>{connected.credits.toLocaleString()}</span>}
        <Icon name="chevrons" size={14} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="profile-menu" sideOffset={8} aria-label={t("Account")}>
        {connected && (
          <>
            <div className="profile-menu-head" data-analytics-mask>
              <Avatar src={connected.avatar} size={36} />
              <div className="min-w-0">
                <div className="truncate">{connected.name}</div>
                {joined && <div className="profile-menu-sub">{t("Joined {when}", { when: joined })}</div>}
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => page({ page: "profile", id: connected.id }, t("Profile"))}>
              <Icon name="character" />
              {t("Profile")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={friendsAvailable === false} onSelect={() => page({ page: "friends" }, t("Friends"))}>
              <Icon name="users" />
              {friendsAvailable === false ? t("Friends are not available yet.") : t("Friends")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => page({ page: "membership" }, t("Membership"))}>
              <Icon name="settings" />
              <span className="flex-1">{t("Membership")}</span>
              {plan?.owner === connected.id && plan.label}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => page({ page: "usage" }, t("Mixel credit history"))}>
              <CreditsShard size={16} />
              <span className="flex-1">{t("Mixel credits")}</span>
              {connected.credits.toLocaleString(intlLocale())}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={() => openSettings(SettingsSection.Account)}>
          {connected ? t("Account settings") : t("Sign in to Mixel in browser")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => openSettings(SettingsSection.Appearance)}>{t("Appearance")}</DropdownMenuItem>
        {connected && (
          <DropdownMenuItem
            onSelect={() =>
              void window.studio.signOutMixelAccount().then(setMixelAccount, notifyProblem(studio().notify))
            }
          >
            {t("Sign out")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function MixelRecent() {
  const recent = useMixelNavigation((s) => s.recent);
  return (
    recent.length > 0 && (
      <div className="sidebar-nav">
        <div className="sidebar-games-heading">{t("Recent")}</div>
        {recent.map((game) => (
          <button type="button" key={game.id} className="mixel-recent" onClick={() => showMixelGame(game)}>
            {game.title}
          </button>
        ))}
      </div>
    )
  );
}
