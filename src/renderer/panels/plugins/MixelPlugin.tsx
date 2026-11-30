import { useEffect, useState } from "react";
import { t } from "../../../shared/i18n.ts";
import type { MixelModels } from "../../../shared/mixel-plugin.ts";
import { OPEN_PLAY_EVENT } from "../../play/open-play.ts";
import { showMixelLocation, useMixelNavigation } from "../../play/mixel-navigation.ts";
import { Button } from "../../ui/Button.tsx";
import { MixelWorkshopButton } from "../MixelWorkshopButton.tsx";
import { Section } from "./rows.tsx";

export function MixelPlugin() {
  const account = useMixelNavigation((s) => s.account);
  const owner = account?.status === "connected" ? account.id : undefined;
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<"tools" | "credits">("tools");
  const [result, setResult] = useState<MixelModels & { owner: string }>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    setResult(undefined);
    setError(undefined);
    if (owner)
      void window.studio
        .pluginAction("mixel", "models", {})
        .then((value) => {
          if (!active) return;
          const response = value as MixelModels;
          if (!response?.connected || !Array.isArray(response.models)) throw new Error("Mixel catalog unavailable");
          setResult({ ...response, owner });
        })
        .catch(() => {
          if (active) setError(owner);
        });
    return () => {
      active = false;
    };
  }, [owner, attempt]);
  return (
    <>
      <div className="extensions-detail-actions" aria-label="Mixel Agent">
        <Button aria-pressed={tab === "tools"} onClick={() => setTab("tools")}>
          {t("Tools")}
        </Button>
        <Button aria-pressed={tab === "credits"} onClick={() => setTab("credits")}>
          {t("Credits")}
        </Button>
      </div>
      {!owner && (
        <Section title={t("Account")}>
          <MixelWorkshopButton />
        </Section>
      )}
      {account?.status === "connected" && (
        <Section title={t("Account")}>
          <div className="grid gap-2" data-analytics-mask>
            <strong>{account.name}</strong>
            <p>{t("Mixel credits available: {credits}", { credits: account.credits })}</p>
            {tab === "credits" && (
              <>
                {account.held !== undefined && (
                  <p>{t("Credits reserved for ongoing work: {credits}", { credits: account.held })}</p>
                )}
                {account.locked !== undefined && account.locked > 0 && (
                  <p>{t("Locked credits: {credits}", { credits: account.locked })}</p>
                )}
                <Button
                  onClick={() => {
                    showMixelLocation({ page: "usage" }, t("Mixel credit history"));
                    window.dispatchEvent(new CustomEvent(OPEN_PLAY_EVENT));
                  }}
                >
                  {t("Mixel credit history")}
                </Button>
              </>
            )}
          </div>
        </Section>
      )}
      {tab === "tools" && (
        <Section title={t("Tools")} count={3}>
          <ul className="grid gap-3">
            <li>
              <strong>{t("Chat and edit the current project")}</strong>
              <p>
                {t(
                  "Questions are billed for the model reply. Project tasks can share relevant source and are billed separately by usage.",
                )}
              </p>
            </li>
            <li>
              <strong>{t("Check available Mixel models")}</strong>
              <p>{t("See which hosted models your membership can use in project chat.")}</p>
            </li>
            <li>
              <strong>{t("Search public Mixel games")}</strong>
              <p>{t("Find published games by title or category.")}</p>
            </li>
          </ul>
        </Section>
      )}
      {owner && tab === "tools" && (
        <Section
          title={t("Mixel creation models")}
          action={<Button onClick={() => setAttempt((x) => x + 1)}>{t("Refresh")}</Button>}
        >
          {error === owner ? (
            <p role="alert">{t("Mixel could not be reached. Please try again.")}</p>
          ) : result?.owner === owner ? (
            result.models.length ? (
              <ul>
                {result.models.map((model) => (
                  <li key={model.id}>{model.name}</li>
                ))}
              </ul>
            ) : (
              <p role="status">
                {result.unavailable === "service"
                  ? t("Mixel creation is temporarily unavailable. Try again later.")
                  : t("No models are currently available for this account.")}
              </p>
            )
          ) : (
            <p role="status">{t("Loading…")}</p>
          )}
        </Section>
      )}
    </>
  );
}
