import { type FactRef, type FolderHolds } from "../../shared/project-facts.ts";
import type { PluginInfo } from "../../shared/plugins.ts";
import { GENEX_PLUGIN_ID } from "../../shared/genex.ts";
import { type PluginToolbarEntry, toolbarItems } from "../../shared/plugin-toolbar.ts";
import { publishesWeb } from "./plugins/genex/genex-publish-view.ts";

/** NewGames Publisher's manifest id; it supplies its own ordinary plugin panel. */
export const NEWGAMES_PUBLISHER_ID = "newgames-publish";

/** Display the local setup guide only when the workspace has no usable publisher panel. */
export function needsPublisherSetup(
  entries: readonly PluginToolbarEntry[],
  project: string | null,
  web: boolean,
): boolean {
  return (
    Boolean(project) &&
    web &&
    !entries.some(
      ({ plugin, item }) =>
        plugin.manifest.id === NEWGAMES_PUBLISHER_ID && item.target.kind === "panel" && item.target.id === "publisher",
    )
  );
}

/** Entries offered in the NewGames game workspace. */
export function workspaceEntries(
  plugins: readonly PluginInfo[],
  project: string | null,
  facts: readonly FactRef[],
  holds?: FolderHolds,
) {
  const web = Boolean(project) && publishesWeb(facts, holds);
  const allowed = plugins.filter(
    ({ manifest }) => manifest.id !== GENEX_PLUGIN_ID && (manifest.id !== NEWGAMES_PUBLISHER_ID || web),
  );
  return toolbarItems(allowed, project, { facts, holds });
}
