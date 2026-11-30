import { create } from "zustand";
import type { MixelGame, MixelSurface } from "../../shared/mixel-library.ts";
import type { MixelWorkshopState } from "../../shared/mixel-workshop.ts";

interface Location { surface: MixelSurface; title: string }
interface MixelNavigation {
  location: Location | null;
  recent: MixelGame[];
  account?: MixelWorkshopState;
  friendsAvailable?: boolean;
}
export const useMixelNavigation = create<MixelNavigation>(() => ({ location: null, recent: [] }));
let revision = 0;

/** Discard late reads when the person signs out or changes their account. */
export async function refreshMixelAccount() {
  const version = ++revision;
  const account = await window.studio.readMixelAccount();
  if (revision === version) setMixelAccount(account);
}
export function setMixelAccount(account: MixelWorkshopState) {
  revision++;
  const previous = useMixelNavigation.getState().account;
  const changed = previous !== undefined && (previous.status !== account.status || (previous.status === "connected" && account.status === "connected" && previous.id !== account.id));
  useMixelNavigation.setState({ account, ...(changed && { recent: [], location: null, friendsAvailable: undefined }) });
}
export function showMixelLocation(surface: MixelSurface, title: string) {
  useMixelNavigation.setState({ location: { surface, title } });
}
export function showMixelGame(game: MixelGame) {
  useMixelNavigation.setState(s => ({ location: { surface: { page: "game", id: game.id }, title: game.title },
    recent: [game, ...s.recent.filter(x => x.id !== game.id)].slice(0, 12) }));
}
export function showMixelCatalog() { useMixelNavigation.setState({ location: null }); }
