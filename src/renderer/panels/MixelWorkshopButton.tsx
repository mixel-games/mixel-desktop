import { type JSX, useEffect, useState } from "react";
import { t } from "../../shared/i18n.ts";
import { MixelWorkshopState, type MixelWorkshopState as AccountView } from "../../shared/mixel-workshop.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/icons.tsx";
import { studio } from "../state/studio.ts";
import { notifyProblem } from "../state/toasts.ts";
import { setMixelAccount } from "../play/mixel-navigation.ts";

const POLL_INTERVAL_MS = 2500;

function report(error: unknown) {
  notifyProblem(studio().notify)(error);
}

export function MixelWorkshopButton(): JSX.Element {
  const [busy, setBusy] = useState(false);
  const [account, update] = useState<AccountView>();
  function setAccount(next: AccountView) { update(next); setMixelAccount(next); }
  const userCode = account?.status === MixelWorkshopState.Verify ? account.userCode : undefined;

  async function change(action: () => Promise<AccountView>) {
    setBusy(true);
    try {
      setAccount(await action());
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let disposed = false;
    void window.studio.readMixelAccount().then(
      (value) => { if (!disposed) setAccount(value); },
      () => { if (!disposed) setAccount({ status: MixelWorkshopState.SignedOut }); },
    );
    return () => { disposed = true; };
  }, []);

  useEffect(() => {
    if (!userCode) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = await window.studio.pollMixelAccountSignIn();
        if (disposed) return;
        if (result.status === MixelWorkshopState.Verify) timer = setTimeout(poll, POLL_INTERVAL_MS);
        else setAccount(result);
      } catch (error) {
        if (disposed) return;
        report(error);
        setAccount({ status: MixelWorkshopState.SignedOut });
      }
    }
    timer = setTimeout(poll, POLL_INTERVAL_MS);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [userCode]);

  async function cancel() {
    try {
      await window.studio.cancelMixelAccountSignIn();
      setAccount({ status: MixelWorkshopState.SignedOut });
    } catch (error) {
      report(error);
    }
  }

  if (account?.status === MixelWorkshopState.Connected) {
    return (
      <div className="grid gap-2" data-mixel-account>
        <strong>{account.name}</strong>
        <p>{t("Mixel credits available: {credits}", { credits: account.credits })}</p>
        <Button busy={busy} onClick={() => void change(window.studio.signOutMixelAccount)}>{t("Sign out")}</Button>
      </div>
    );
  }
  return (
    <div className="grid gap-2" data-mixel-account>
      {userCode ? (
        <>
          <p role="status">
            {t("Check this code in your browser")} <strong className="font-mono">{userCode}</strong>
          </p>
          <Button onClick={() => void cancel()}>{t("Cancel")}</Button>
        </>
      ) : (
        <Button busy={busy} disabled={!account} onClick={() => void change(window.studio.signInMixelAccount)}>
          {t("Sign in to Mixel in browser")} <Icon name="arrow-up-right" size={14} />
        </Button>
      )}
    </div>
  );
}
