import { useRef, useState } from "react";
import { t } from "../../shared/i18n.ts";
import { mixelTemplates } from "../../shared/mixel-templates.ts";
import type { Studio } from "../state/studio.ts";
import { notifyProblem } from "../state/toasts.ts";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu.tsx";
import { Icon } from "../ui/icons.tsx";

export function MixelTemplateMenu({app, parent}: {app: Studio; parent?: string}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  async function create(template: (typeof mixelTemplates)[number]) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const game = await window.studio.createGame(t(template.name), {mixelTemplate:template.id, ...(parent && {parent})});
      app.addGame(game);
      await app.enterProject(game.name);
    } catch (error) {
      notifyProblem(app.notify)(error);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <button type="button" className="home-folder-chip" disabled={busy}>
        <Icon name="folder-plus" size={15}/>{t("Project templates")}
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" sideOffset={6}>
      {mixelTemplates.map(template =>
        <DropdownMenuItem key={template.id} onSelect={() => void create(template)}>{t(template.name)}</DropdownMenuItem>
      )}
    </DropdownMenuContent>
  </DropdownMenu>;
}
