import { session, shell } from "electron";
import { readFriendList, type FriendRoute } from "../../shared/mixel-friends.ts";
import { accountModels } from "../../shared/mixel-plugin.ts";
import { currentLocale, t } from "../../shared/i18n.ts";
import { Locale } from "../../shared/locale.ts";
import { MixelWorkshopState } from "../../shared/mixel-workshop.ts";
import { workspacePages } from "../../shared/workspace-links.ts";

const PARTITION = "persist:mixel-workshop";
const REQUEST_TIMEOUT_MS = 15_000;
const ORIGIN = new URL(workspacePages.website).origin;
const SIGN_IN_PATH = "/account/agents/authorize";

export function localizedPath(path: string): string {
  const locale = currentLocale();
  if (locale === Locale.ChineseSimplified) return `/zh-cn${path}`;
  if (locale === Locale.Japanese) return `/ja${path}`;
  return path;
}

export function workshopSession() {
  const partition = session.fromPartition(PARTITION);
  partition.setPermissionCheckHandler(() => false);
  partition.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  return partition;
}

type AccountRoute = FriendRoute | "billing/entitlements" | "auth/session" | "auth/logout" | "v1/auth/device/start" | "v1/auth/device/poll" | "ai/creation-models?labels=1" | "ai/execution-capabilities?desktop=1";

async function api(path: AccountRoute, body?: object, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const response = await workshopSession().fetch(new URL(`/backend/api/${path}`, ORIGIN).href, {
    ...(body ? {
      method: "POST",
      headers: { "content-type": "application/json", ...(path === "auth/logout" ? { origin: ORIGIN } : {}) },
      body: JSON.stringify(body),
    } : {}),
    credentials: "include",
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    cache: "no-store",
  });
  if (path === "friends?tab=friends" && (response.status === 401 || response.status === 503)) return response.json();
  if (!response.ok) throw new Error(t("Mixel could not be reached. Please try again."));
  return response.json();
}

function field(value: unknown, key: string): unknown {
  if (!value || typeof value !== "object") return undefined;
  return Reflect.get(value, key);
}

export async function readMixelAccount(): Promise<MixelWorkshopState> {
  const account = field(await api("auth/session"), "creator");
  if (field(account, "isGuest") !== false) return { status: MixelWorkshopState.SignedOut };
  const name = field(account, "name");
  const credits = field(account, "aiCredits");
  const validCredits = typeof credits === "number" && Number.isSafeInteger(credits) && credits >= 0;
  if (typeof name !== "string" || !validCredits) throw new Error(t("Mixel returned an invalid sign-in response."));
  const id = field(account, "id");
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error(t("Mixel returned an invalid sign-in response."));
  const recipe = field(account, "residentRecipe");
  const orb = field(account, "avatarRecipe");
  let avatar: string | undefined;
  if (typeof recipe === "string" && /^[a-zA-Z0-9._-]{1,200}$/.test(recipe)) avatar = ORIGIN + "/api/resident-image/" + recipe + "/portrait";
  else if (typeof orb === "string" && /^[a-zA-Z0-9._-]{1,200}$/.test(orb)) avatar = ORIGIN + "/backend/api/avatars/" + orb + "/portrait?size=48";
  const joinedAt = field(account, "createdAt");
  const wallet = field(account, "creditBalance");
  const held = field(wallet, "held"), locked = field(wallet, "locked");
  return { status: MixelWorkshopState.Connected, id, name, credits, ...(avatar && { avatar }),
    ...(typeof joinedAt === "string" && Number.isFinite(Date.parse(joinedAt)) && {joinedAt}),
    ...(typeof held === "number" && Number.isSafeInteger(held) && held >= 0 && {held}),
    ...(typeof locked === "number" && Number.isSafeInteger(locked) && locked >= 0 && {locked}) };

}

/** Read only public model choices. A sign-out or account change invalidates an in-flight read. */
export async function mixelCreationModels(signal: AbortSignal, account?: MixelWorkshopState) {
  const first = account ?? await readMixelAccount();
  if (first.status !== MixelWorkshopState.Connected) return { connected: false, models: [] };
  const [catalog, capabilities] = await Promise.all([
    api("ai/creation-models?labels=1", undefined, signal), api("ai/execution-capabilities?desktop=1", undefined, signal),
  ]);
  const last = await readMixelAccount();
  if (last.status !== MixelWorkshopState.Connected || first.id !== last.id) return { connected: false, models: [] };
  return accountModels(catalog, capabilities);
}

export function mixelWorkshop() {
  let pending: { userCode: string; deviceCode: string; expiresAt: number; controller: AbortController } | undefined;
  let opening: Promise<MixelWorkshopState> | undefined;
  let checking: Promise<MixelWorkshopState> | undefined;

  function cancel() {
    pending?.controller.abort();
    pending = undefined;
  }

  async function read(): Promise<MixelWorkshopState> {
    if (pending && Date.now() < pending.expiresAt) return { status: MixelWorkshopState.Verify, userCode: pending.userCode };
    return readMixelAccount();
  }

  async function open(): Promise<MixelWorkshopState> {
    const view = await read();
    if (view.status !== MixelWorkshopState.SignedOut) return view;
    cancel();
    const response = await api("v1/auth/device/start", { purpose: "mixel-studio" });
    if (field(response, "purpose") !== "mixel-studio") throw new Error(t("Mixel could not be reached. Please try again."));
    const userCode = field(response, "userCode");
    const deviceCode = field(response, "deviceCode");
    const expiresIn = field(response, "expiresIn");
    const validCode = typeof userCode === "string" && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(userCode);
    const validSecret = typeof deviceCode === "string" && /^[A-Za-z0-9_-]{43}$/.test(deviceCode);
    const validExpiry = typeof expiresIn === "number" && Number.isSafeInteger(expiresIn) && expiresIn >= 1 && expiresIn <= 600;
    if (!validCode || !validSecret || !validExpiry) throw new Error(t("Mixel returned an invalid sign-in response."));
    const approval = new URL(localizedPath(SIGN_IN_PATH), ORIGIN);
    approval.searchParams.set("user_code", userCode);
    await shell.openExternal(approval.href);
    pending = { userCode, deviceCode, expiresAt: Date.now() + expiresIn * 1000, controller: new AbortController() };
    return { status: MixelWorkshopState.Verify, userCode };
  }

  async function poll(): Promise<MixelWorkshopState> {
    const attempt = pending;
    if (!attempt) return readMixelAccount();
    if (Date.now() >= attempt.expiresAt) {
      pending = undefined;
      throw new Error(t("The sign-in request expired. Please try again."));
    }
    const response = await api("v1/auth/device/poll", { deviceCode: attempt.deviceCode }, attempt.controller.signal).catch((error: unknown) => {
      if (attempt.controller.signal.aborted) return null;
      throw error;
    });
    if (pending !== attempt) return { status: MixelWorkshopState.SignedOut };
    const status = field(response, "status");
    if (status === "authorization_pending") return { status: MixelWorkshopState.Verify, userCode: attempt.userCode };
    pending = undefined;
    if (status === "access_denied") throw new Error(t("Mixel sign-in was declined."));
    const view = await readMixelAccount();
    if (status !== "approved" || view.status !== MixelWorkshopState.Connected)
      throw new Error(t("Mixel returned an invalid sign-in response."));
    return view;
  }

  return {
    read,
    async friends(owner: string) {
      return readFriendList(owner, api);
    },
    async membership(owner: string) {
      const first = await readMixelAccount();
      if (first.status !== "connected" || first.id !== owner) return null;
      const tier = field(field(await api("billing/entitlements"), "entitlements"), "tier");
      const last = await readMixelAccount();
      if (last.status !== "connected" || last.id !== owner) return null;
      if (tier === "free" || tier === "basic" || tier === "pro" || tier === "ultra") return tier;
      throw new Error(t("Mixel returned an invalid sign-in response."));
    },
    open: () => opening ??= open().finally(() => { opening = undefined; }),
    poll: () => checking ??= poll().finally(() => { checking = undefined; }),
    cancel,
    async signOut(): Promise<MixelWorkshopState> {
      cancel();
      await api("auth/logout", {});
      return { status: MixelWorkshopState.SignedOut };
    },
  };
}
