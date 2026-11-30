import { type JSX, useState } from "react";
import { usePlugins } from "../state/hooks.ts";
import { t } from "../../shared/i18n.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/icons.tsx";
import { studio } from "../state/studio.ts";
import { notifyProblem } from "../state/toasts.ts";
import { workspacePages } from "../../shared/workspace-links.ts";
import { MixelWorkshopButton } from "./MixelWorkshopButton.tsx";

/** The desktop hands off fixed public pages only. No project, cookie or token travels in a URL. */
export function openNewGames(page: keyof typeof workspacePages): void {
  void window.studio.openUrl(workspacePages[page]).catch(notifyProblem(studio().notify));
}
/** Account handoff and local publishing help, also reachable without an installed publisher. */
export function NewGamesWorkspace(): JSX.Element {
  const publisher = usePlugins((s) =>
    s.list.find((p) => p.manifest.id === "newgames-publish" && !p.removed && !p.unlisted),
  );
  const [busy, setBusy] = useState(false);
  async function configure() {
    if (busy || publisher?.enabled) return;
    setBusy(true);
    try {
      if (publisher && !publisher.error) await window.studio.pluginEnable("newgames-publish", true);
      else await window.studio.pluginInstall("newgames-publish");
      await studio().plugins.refresh();
    } catch (error) {
      notifyProblem(studio().notify)(error);
    } finally {
      setBusy(false);
    }
  }
  let setupLabel = t("Install");
  if (publisher?.enabled) setupLabel = t("On");
  else if (publisher && !publisher.error) setupLabel = t("Turn on");
  return (
    <div data-newgames-workspace className="space-y-4">
      <section className="settings-card grid gap-3 p-4">
        <MixelWorkshopButton />
        <p>{t("Manage your Mixel account in your browser.")}</p>
        <Button data-newgames-account onClick={() => openNewGames("account")}>
          {t("Open account")} <Icon name="arrow-up-right" size={14} />
        </Button>
      </section>
      <section data-publisher-guide className="settings-card grid gap-2 p-4">
        <strong>Mixel Publisher</strong>
        <p>{t("Install the reviewed Publisher included with this build, then turn it on.")}</p>
        <Button data-newgames-publisher-install disabled={busy || publisher?.enabled} onClick={() => void configure()}>
          {setupLabel}
        </Button>
        <p>
          {t(
            "Open a Web game and choose Mixel in its toolbar. Connect your account, prepare an export, then upload a private candidate.",
          )}
        </p>
        <p>{t("Request review when your private preview is ready.")}</p>
      </section>
    </div>
  );
}
