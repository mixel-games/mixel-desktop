import identity from "../../shared/product-identity.json" with { type: "json" };
import { GenexAccountStatus, type GenexAccountView } from "../../shared/genex-account.ts";
import { t } from "../../shared/i18n.ts";
import type { GenexAccount } from "./genex-account.ts";

/** Select the host account without constructing a provider the product does not use. */
export function workspaceAccount(upstream: () => GenexAccount): GenexAccount {
  if (identity.genexWorkspaceEnabled) return upstream();
  const signedOut = async (): Promise<GenexAccountView> => ({ status: GenexAccountStatus.SignedOut });
  const unavailable = async (): Promise<never> => {
    throw new Error(t("Manage your NewGames account in your browser."));
  };
  return {
    view: signedOut,
    token: async () => undefined,
    signIn: unavailable,
    build: unavailable,
    signOut: signedOut,
    cancel: signedOut,
    refused: () => {},
  };
}
