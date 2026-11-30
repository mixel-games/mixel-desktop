export interface MixelModels {
  connected: boolean;
  models: { id: string; name: string }[];
  unavailable?: "service" | "account";
  desktopEdits?: boolean;
  nativeHarness?: boolean;
  requestMetering?: boolean;
  dialogue?: boolean;
}
function row(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
export function accountModels(catalog: unknown, capabilities: unknown): MixelModels {
  const invalid = () => new Error("Mixel returned an invalid creation catalog.");
  if (!row(capabilities) || typeof capabilities.enabled !== "boolean") throw invalid();
  if (!capabilities.enabled || capabilities.route !== "jobs") {
    const account = ["ACCOUNT_SUSPENDED", "WORKSHOP_INVITATION_REQUIRED", "AUTH_REQUIRED"].includes(
      String(capabilities.reason),
    );
    return { connected: true, models: [], unavailable: account ? "account" : "service" };
  }
  if (
    !row(catalog) ||
    typeof catalog.automatic !== "boolean" ||
    !Array.isArray(catalog.manual) ||
    catalog.manual.length > 100
  )
    throw invalid();
  const names = new Map<string, string>();
  if (Array.isArray(catalog.models))
    for (const model of catalog.models) {
      if (row(model) && typeof model.id === "string" && typeof model.name === "string" && model.name.length <= 100)
        names.set(model.id, model.name);
    }
  const models = catalog.automatic ? [{ id: "mixel-agent", name: "Mixel Agent" }] : [];
  const seen = new Set(["mixel-agent"]);
  for (const id of catalog.manual) {
    if (typeof id !== "string" || !/^[a-z][a-z0-9.-]{0,63}$/.test(id)) throw invalid();
    if (seen.has(id)) continue;
    seen.add(id);
    models.push({ id, name: names.get(id) ?? id });
  }
  return {
    connected: true,
    models,
    ...(Array.isArray(capabilities.desktopSourceProfiles) && capabilities.desktopSourceProfiles.includes("single-html")
      ? { desktopEdits: true }
      : {}),
    ...(Array.isArray(capabilities.desktopSourceProfiles) &&
    capabilities.desktopSourceProfiles.includes("native-harness")
      ? {
          nativeHarness: true,
          ...(capabilities.desktopRequestMetering === true && { requestMetering: true }),
          ...(capabilities.desktopDialogue === true && { dialogue: true }),
        }
      : {}),
  };
}
