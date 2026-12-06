/**
 * Mixel Studio `tuning.json` (v1) protocol for zero-reload live game feel tuning.
 *
 * Games may declare an optional `tuning.json` file (in multi-file workspaces) or an
 * embedded `<script id="mixel-tuning" type="application/json">...</script>` block
 * (in single-file HTML builds). Studio renders live controls beside the sandboxed
 * preview iframe and dispatches validated values via `window.postMessage` without
 * reloading the iframe or weakening C-07 sandbox isolation.
 */

export const MIXEL_TUNING_SCHEMA_VERSION = 1 as const;
export const MIXEL_TUNING_MAX_BYTES = 32 * 1024;
export const MIXEL_TUNING_MAX_PARAMS = 16;
export const MIXEL_TUNING_MAX_PRESETS = 8;
export const MIXEL_TUNING_SCRIPT_ID = "mixel-tuning";
export const MIXEL_TUNING_HOST_SOURCE = "mixel-tuning-host" as const;
export const MIXEL_TUNING_GAME_SOURCE = "mixel-tuning-game" as const;

export type MixelTuningLocaleText =
  | string
  | {
      "zh-cn"?: string;
      en?: string;
      ja?: string;
    };

export type MixelTuningValue = number | boolean | string;
export type MixelTuningValues = Record<string, MixelTuningValue>;

export interface MixelTuningNumberParam {
  key: string;
  label: MixelTuningLocaleText;
  type: "number";
  min: number;
  max: number;
  step?: number;
  unit?: string;
  default: number;
  group?: string;
}

export interface MixelTuningBooleanParam {
  key: string;
  label: MixelTuningLocaleText;
  type: "boolean";
  default: boolean;
  group?: string;
}

export interface MixelTuningColorParam {
  key: string;
  label: MixelTuningLocaleText;
  type: "color";
  default: string;
  group?: string;
}

export interface MixelTuningSelectOption {
  value: string;
  label: MixelTuningLocaleText;
}

export interface MixelTuningSelectParam {
  key: string;
  label: MixelTuningLocaleText;
  type: "select";
  options: MixelTuningSelectOption[];
  default: string;
  group?: string;
}

export type MixelTuningParam =
  | MixelTuningNumberParam
  | MixelTuningBooleanParam
  | MixelTuningColorParam
  | MixelTuningSelectParam;

export interface MixelTuningPreset {
  id: string;
  label: MixelTuningLocaleText;
  values: MixelTuningValues;
}

export interface MixelTuningSchema {
  schemaVersion: 1;
  title?: MixelTuningLocaleText;
  params: MixelTuningParam[];
  presets?: MixelTuningPreset[];
}

export type MixelTuningHostMessage =
  | {
      source: typeof MIXEL_TUNING_HOST_SOURCE;
      protocolVersion: 1;
      type: "tuning.probe";
    }
  | {
      source: typeof MIXEL_TUNING_HOST_SOURCE;
      protocolVersion: 1;
      type: "tuning.apply";
      values: MixelTuningValues;
    };

export interface MixelTuningGameReadyMessage {
  source: typeof MIXEL_TUNING_GAME_SOURCE;
  protocolVersion: 1;
  type: "tuning.ready";
  schema?: unknown;
  values?: Record<string, unknown>;
}

const KEY_RE = /^[a-zA-Z][a-zA-Z0-9_.-]{0,47}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function parseLocaleText(raw: unknown, field: string): MixelTuningLocaleText {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 80) {
      throw new Error(`INVALID_MIXEL_TUNING: ${field}`);
    }
    return trimmed;
  }
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const out: { "zh-cn"?: string; en?: string; ja?: string } = {};
    for (const loc of ["zh-cn", "en", "ja"] as const) {
      const v = obj[loc];
      if (typeof v === "string" && v.trim()) {
        out[loc] = v.trim().slice(0, 80);
      }
    }
    if (out["zh-cn"] || out.en || out.ja) {
      return out;
    }
  }
  throw new Error(`INVALID_MIXEL_TUNING: ${field}`);
}

export function resolveTuningText(text: MixelTuningLocaleText, locale: "zh-cn" | "en" | "ja"): string {
  if (typeof text === "string") return text;
  return text[locale] ?? text.en ?? text["zh-cn"] ?? text.ja ?? "";
}

function clampNumber(value: number, min: number, max: number, step?: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  if (!step || !Number.isFinite(step) || step <= 0) return clamped;
  const snapped = Math.round((clamped - min) / step) * step + min;
  const decimals = String(step).includes(".") ? String(step).split(".")[1]!.length : 0;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(Math.min(6, decimals)));
}

export function parseMixelTuning(raw: unknown): MixelTuningSchema {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("INVALID_MIXEL_TUNING: root");
  }
  const doc = raw as Record<string, unknown>;
  if (doc.schemaVersion !== MIXEL_TUNING_SCHEMA_VERSION) {
    throw new Error("INVALID_MIXEL_TUNING: schemaVersion");
  }
  if (!Array.isArray(doc.params) || doc.params.length === 0 || doc.params.length > MIXEL_TUNING_MAX_PARAMS) {
    throw new Error("INVALID_MIXEL_TUNING: params");
  }

  const seenKeys = new Set<string>();
  const params: MixelTuningParam[] = [];
  for (let i = 0; i < doc.params.length; i++) {
    const entry = doc.params[i];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`INVALID_MIXEL_TUNING: params[${i}]`);
    }
    const item = entry as Record<string, unknown>;
    const key = typeof item.key === "string" ? item.key.trim() : "";
    if (!KEY_RE.test(key) || seenKeys.has(key)) {
      throw new Error(`INVALID_MIXEL_TUNING: params[${i}].key`);
    }
    seenKeys.add(key);
    const label = parseLocaleText(item.label, `params[${i}].label`);
    const group = typeof item.group === "string" && item.group.trim() ? item.group.trim().slice(0, 32) : undefined;
    const type = item.type;

    if (type === "number") {
      const min = Number(item.min);
      const max = Number(item.max);
      const def = Number(item.default);
      const step = item.step !== undefined ? Number(item.step) : undefined;
      if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min || !Number.isFinite(def)) {
        throw new Error(`INVALID_MIXEL_TUNING: params[${i}].range`);
      }
      if (step !== undefined && (!Number.isFinite(step) || step <= 0 || step > max - min)) {
        throw new Error(`INVALID_MIXEL_TUNING: params[${i}].step`);
      }
      params.push({
        key,
        label,
        type: "number",
        min,
        max,
        ...(step !== undefined ? { step } : {}),
        ...(typeof item.unit === "string" && item.unit.trim() ? { unit: item.unit.trim().slice(0, 12) } : {}),
        default: clampNumber(def, min, max, step),
        ...(group ? { group } : {}),
      });
    } else if (type === "boolean") {
      if (typeof item.default !== "boolean") {
        throw new Error(`INVALID_MIXEL_TUNING: params[${i}].default`);
      }
      params.push({
        key,
        label,
        type: "boolean",
        default: item.default,
        ...(group ? { group } : {}),
      });
    } else if (type === "color") {
      if (typeof item.default !== "string" || !HEX_COLOR_RE.test(item.default.trim())) {
        throw new Error(`INVALID_MIXEL_TUNING: params[${i}].default`);
      }
      params.push({
        key,
        label,
        type: "color",
        default: item.default.trim().toLowerCase(),
        ...(group ? { group } : {}),
      });
    } else if (type === "select") {
      if (!Array.isArray(item.options) || item.options.length < 2 || item.options.length > 12) {
        throw new Error(`INVALID_MIXEL_TUNING: params[${i}].options`);
      }
      const options: MixelTuningSelectOption[] = [];
      const optValues = new Set<string>();
      for (let j = 0; j < item.options.length; j++) {
        const rawOpt = item.options[j];
        if (!rawOpt || typeof rawOpt !== "object" || Array.isArray(rawOpt)) {
          throw new Error(`INVALID_MIXEL_TUNING: params[${i}].options[${j}]`);
        }
        const opt = rawOpt as Record<string, unknown>;
        const value = typeof opt.value === "string" ? opt.value.trim() : "";
        if (!value || value.length > 48 || optValues.has(value)) {
          throw new Error(`INVALID_MIXEL_TUNING: params[${i}].options[${j}].value`);
        }
        optValues.add(value);
        options.push({ value, label: parseLocaleText(opt.label, `params[${i}].options[${j}].label`) });
      }
      const def = typeof item.default === "string" ? item.default.trim() : "";
      if (!optValues.has(def)) {
        throw new Error(`INVALID_MIXEL_TUNING: params[${i}].default`);
      }
      params.push({
        key,
        label,
        type: "select",
        options,
        default: def,
        ...(group ? { group } : {}),
      });
    } else {
      throw new Error(`INVALID_MIXEL_TUNING: params[${i}].type`);
    }
  }

  const title = doc.title !== undefined ? parseLocaleText(doc.title, "title") : undefined;
  let presets: MixelTuningPreset[] | undefined;
  if (doc.presets !== undefined) {
    if (!Array.isArray(doc.presets) || doc.presets.length > MIXEL_TUNING_MAX_PRESETS) {
      throw new Error("INVALID_MIXEL_TUNING: presets");
    }
    const seenPresets = new Set<string>();
    const schemaTemp: MixelTuningSchema = { schemaVersion: 1, params };
    presets = [];
    for (let i = 0; i < doc.presets.length; i++) {
      const rawPreset = doc.presets[i];
      if (!rawPreset || typeof rawPreset !== "object" || Array.isArray(rawPreset)) {
        throw new Error(`INVALID_MIXEL_TUNING: presets[${i}]`);
      }
      const presetObj = rawPreset as Record<string, unknown>;
      const id = typeof presetObj.id === "string" ? presetObj.id.trim() : "";
      if (!KEY_RE.test(id) || seenPresets.has(id)) {
        throw new Error(`INVALID_MIXEL_TUNING: presets[${i}].id`);
      }
      seenPresets.add(id);
      if (!presetObj.values || typeof presetObj.values !== "object" || Array.isArray(presetObj.values)) {
        throw new Error(`INVALID_MIXEL_TUNING: presets[${i}].values`);
      }
      const rawVals = presetObj.values as Record<string, unknown>;
      const sanitized = sanitizeTuningValues(schemaTemp, rawVals, false);
      presets.push({
        id,
        label: parseLocaleText(presetObj.label, `presets[${i}].label`),
        values: sanitized,
      });
    }
  }

  return {
    schemaVersion: 1,
    ...(title ? { title } : {}),
    params,
    ...(presets && presets.length > 0 ? { presets } : {}),
  };
}

export function defaultTuningValues(schema: MixelTuningSchema): MixelTuningValues {
  const out: MixelTuningValues = {};
  for (const param of schema.params) {
    out[param.key] = param.default;
  }
  return out;
}

export function sanitizeTuningValues(
  schema: MixelTuningSchema,
  candidate: Record<string, unknown> | null | undefined,
  fillDefaults = true,
): MixelTuningValues {
  const out: MixelTuningValues = {};
  for (const param of schema.params) {
    const hasKey = Boolean(candidate && Object.prototype.hasOwnProperty.call(candidate, param.key));
    const raw = hasKey ? candidate![param.key] : undefined;
    if (raw === undefined) {
      if (fillDefaults) out[param.key] = param.default;
      continue;
    }
    if (param.type === "number") {
      const n = Number(raw);
      out[param.key] = Number.isFinite(n) ? clampNumber(n, param.min, param.max, param.step) : param.default;
    } else if (param.type === "boolean") {
      out[param.key] = typeof raw === "boolean" ? raw : param.default;
    } else if (param.type === "color") {
      out[param.key] = typeof raw === "string" && HEX_COLOR_RE.test(raw.trim()) ? raw.trim().toLowerCase() : param.default;
    } else if (param.type === "select") {
      const allowed = new Set(param.options.map((o) => o.value));
      out[param.key] = typeof raw === "string" && allowed.has(raw) ? raw : param.default;
    }
  }
  return out;
}

const EMBEDDED_TUNING_RE =
  /<script\b[^>]*\bid\s*=\s*["']mixel-tuning["'][^>]*>([\s\S]*?)<\/script>/i;

export function extractEmbeddedTuning(html: string): MixelTuningSchema | null {
  if (!html || typeof html !== "string") return null;
  const match = EMBEDDED_TUNING_RE.exec(html);
  if (!match?.[1]) return null;
  const rawText = match[1].trim();
  if (!rawText || rawText.length > MIXEL_TUNING_MAX_BYTES) return null;
  try {
    return parseMixelTuning(JSON.parse(rawText));
  } catch {
    return null;
  }
}

export function patchTuningDefaults(schema: MixelTuningSchema, values: MixelTuningValues): MixelTuningSchema {
  const clean = sanitizeTuningValues(schema, values, true);
  return {
    ...schema,
    params: schema.params.map((param) => {
      const next = clean[param.key];
      if (param.type === "number" && typeof next === "number") return { ...param, default: next };
      if (param.type === "boolean" && typeof next === "boolean") return { ...param, default: next };
      if (param.type === "color" && typeof next === "string") return { ...param, default: next };
      if (param.type === "select" && typeof next === "string") return { ...param, default: next };
      return param;
    }),
  };
}

export function patchEmbeddedTuning(html: string, values: MixelTuningValues): string | null {
  const schema = extractEmbeddedTuning(html);
  if (!schema) return null;
  const nextSchema = patchTuningDefaults(schema, values);
  const safeJson = JSON.stringify(nextSchema, null, 2).replace(/<\//g, "<\\/");
  return html.replace(EMBEDDED_TUNING_RE, `<script id="${MIXEL_TUNING_SCRIPT_ID}" type="application/json">\n${safeJson}\n</script>`);
}

export function parseTuningReadyMessage(raw: unknown): { schema: MixelTuningSchema; values: MixelTuningValues } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const msg = raw as Record<string, unknown>;
  if (
    msg.source !== MIXEL_TUNING_GAME_SOURCE ||
    msg.protocolVersion !== 1 ||
    msg.type !== "tuning.ready" ||
    !msg.schema
  ) {
    return null;
  }
  try {
    const schema = parseMixelTuning(msg.schema);
    const values = sanitizeTuningValues(
      schema,
      msg.values && typeof msg.values === "object" && !Array.isArray(msg.values)
        ? (msg.values as Record<string, unknown>)
        : undefined,
      true,
    );
    return { schema, values };
  } catch {
    return null;
  }
}
