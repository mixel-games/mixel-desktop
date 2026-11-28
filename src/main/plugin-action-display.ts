/** Display-only copies of plugin action data; approval keys and backend calls keep the originals. */
import { CodedError, errorCode, errorMessage } from "../shared/errors.ts";
import { REDACTED, redactDeep, redactSecrets, redactValues } from "../shared/redact.ts";

// A generic key, publicKey, projectKey or maxTokens can identify the intended operation.
// Credential names accept camelCase, snake_case and header spelling, at any nesting depth.
const CREDENTIAL_FIELD =
  /(?:^|_)(?:token|secret|password|passwd|passphrase|credentials?|authorization|auth|cookie|api_key|private_key|access_key)$/i;
const URL_IN_TEXT = /https?:\/\/[^\s"'<>\\]+/gi;

function credentialField(name: string): boolean {
  return CREDENTIAL_FIELD.test(name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/-/g, "_"));
}

function safeUrls(text: string, remember: (value: string) => void): string {
  return text.replace(URL_IN_TEXT, (raw) => {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return raw;
    }
    let changed = false;
    for (const key of ["username", "password"] as const) {
      if (!url[key]) continue;
      remember(url[key]);
      url[key] = REDACTED;
      changed = true;
    }
    for (const [key, value] of [...url.searchParams]) {
      if (!credentialField(key) && !["code", "signature", "sig"].includes(key.toLowerCase())) continue;
      remember(value);
      url.searchParams.set(key, REDACTED);
      changed = true;
    }
    return changed ? url.toString() : raw;
  });
}

function rememberValues(value: unknown, remember: (text: string) => void): void {
  if (typeof value === "string") remember(value);
  else if (Array.isArray(value)) for (const item of value) rememberValues(item, remember);
  else if (value && typeof value === "object") for (const item of Object.values(value)) rememberValues(item, remember);
}

function displayCopy(value: unknown, remember: (text: string) => void): unknown {
  if (typeof value === "string") return safeUrls(value, remember);
  if (Array.isArray(value)) return value.map((item) => displayCopy(item, remember));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (credentialField(key)) {
        rememberValues(item, remember);
        return [key, REDACTED];
      }
      return [key, displayCopy(item, remember)];
    }),
  );
}

/** Safe arguments and a redactor for all associated native-dialog words and error diagnostics. */
export function pluginActionDisplay(args: unknown): { args: unknown; text: (value: string) => string } {
  const secrets = new Set<string>();
  const remember = (value: string) => {
    if (!value) return;
    secrets.add(value);
    secrets.add(JSON.stringify(value).slice(1, -1));
    try {
      secrets.add(encodeURIComponent(value));
    } catch {
      /* JSON strings can contain an unpaired UTF-16 surrogate. */
    }
    try {
      secrets.add(decodeURIComponent(value));
    } catch {
      /* A credential need not be URL encoded. */
    }
  };
  const safe = displayCopy(args, remember);
  const text = (value: string) => {
    const urls = safeUrls(value, remember);
    const held = [...secrets].sort((a, b) => b.length - a.length);
    return redactSecrets(redactValues(urls, held));
  };
  return { args: redactDeep(safe, text), text };
}

/** Strip argument credentials from an action/review failure without changing its typed IPC code. */
export function safePluginActionError(error: unknown, args: unknown): unknown {
  const message = errorMessage(error);
  const safe = pluginActionDisplay(args).text(message);
  if (safe === message) return error;
  const code = errorCode(error);
  return code ? new CodedError(code, safe) : new Error(safe);
}
