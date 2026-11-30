import { useEffect, useRef, useState } from "react";
import { t } from "../../shared/i18n.ts";
import type { MixelCatalog, MixelSurface } from "../../shared/mixel-library.ts";
import { Button } from "../ui/Button.tsx";
import { PlayPageFrame } from "./PlayPageFrame.tsx";
import { showMixelCatalog, showMixelGame, useMixelNavigation } from "./mixel-navigation.ts";

/** Give the official isolated player only its measured slot, below native controls. */
function PlatformView({ surface, covered }: { surface: MixelSurface; covered: boolean }) {
  const slot = useRef<HTMLDivElement>(null);
  const positionView = useRef<(() => void) | null>(null);
  const drawer = useRef(covered);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const node = slot.current;
    if (!node) return;
    let alive = true;
    let last = "";
    setError(false);
    function position() {
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const blocked = drawer.current || document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"],[data-slot="popover-content"]');
      const bounds = blocked || !rect.width || !rect.height ? null : { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      const key = JSON.stringify(bounds);
      if (last === key) return;
      last = key;
      void window.studio.showMixelSurface({ surface, bounds }).catch(() => { if (alive) setError(true); });
    }
    const resize = new ResizeObserver(position);
    const overlay = new MutationObserver(position);
    resize.observe(node);
    overlay.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", position);
    positionView.current = position;
    position();
    return () => { alive = false; positionView.current = null; resize.disconnect(); overlay.disconnect(); window.removeEventListener("resize", position);
      void window.studio.showMixelSurface(null).catch(() => {}); };
  }, [surface, retry]);
  useEffect(() => { drawer.current = covered; positionView.current?.(); }, [covered]);
  return <div className="mixel-guest" ref={slot}>{error && <Button onClick={() => setRetry(v => v + 1)}>{t("Retry")}</Button>}</div>;
}

export function MixelRoom({ chrome }: { chrome: { sidebarHidden: boolean; toggleSidebar: () => void; drawerCovers: boolean } }) {
  const location = useMixelNavigation(s => s.location);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [offset, setOffset] = useState(0);
  const [catalog, setCatalog] = useState<MixelCatalog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setError(false); setBusy(true);
    const timer = setTimeout(() => {
      void window.studio.mixelCatalog({ query, category, offset }).then(page => {
        if (alive) setCatalog(old => ({ ...page, games: offset && old ? [...old.games, ...page.games] : page.games }));
      }, () => { if (alive) setError(true); }).finally(() => { if (alive) setBusy(false); });
    }, query ? 180 : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [query, category, offset, retry]);
  return <>
    <div className="mixel-shelf" hidden={!!location}>
      <PlayPageFrame label={t("Discover games")} sidebarHidden={chrome.sidebarHidden} onToggleSidebar={chrome.toggleSidebar}>
        <div className="mixel-catalog-head"><h1>{t("Games")}</h1>
          <input type="search" value={query} placeholder={t("Search games")} aria-label={t("Search games")}
            onChange={e => { setQuery(e.target.value); setOffset(0); setCatalog(null); }} />
        </div>
        <div className="mixel-filters">{["", ...new Set([...(catalog?.categories ?? []), ...(category ? [category] : [])])].map(c =>
          <button key={c} aria-pressed={c === category} onClick={() => { setCategory(c); setOffset(0); }}>{c || t("All")}</button>)}</div>
        {error && <Button onClick={() => setRetry(v => v + 1)}>{t("Retry")}</Button>}
        {busy && <p role="status">{t("Loading…")}</p>}
        {!busy && !error && catalog?.games.length === 0 && <p>{t("No games found")}</p>}
        <div className="mixel-game-grid">{catalog?.games.map(game =>
          <button key={game.id} onClick={() => showMixelGame(game)} aria-label={game.title} title={game.description}>
            <div className="mixel-cover">{game.cover && <img src={game.cover} alt="" loading="lazy" />}</div>
            <strong>{game.title}</strong><small>{game.creator}</small>
          </button>)}</div>
        {catalog?.hasMore && <Button disabled={busy || error} onClick={() => setOffset(catalog.games.length)}>{t("Show more")}</Button>}
      </PlayPageFrame>
    </div>
    {location && <section className="play-page mixel-player" aria-label={location.title}>
      <header className="play-toolbar titlebar-drag window-controls-end">
        {chrome.sidebarHidden && <Button className="no-drag" onClick={chrome.toggleSidebar}>{t("Menu")}</Button>}
        <Button className="no-drag" onClick={showMixelCatalog}>{t("Back")}</Button><strong>{location.title}</strong>
      </header>
      <PlatformView surface={location.surface} covered={chrome.drawerCovers} />
    </section>}
  </>;
}
