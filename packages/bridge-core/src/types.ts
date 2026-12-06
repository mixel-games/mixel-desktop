export type BridgeHarnessId = "opencode" | "codex" | "claude" | "dsh";

export interface DetectedHarness {
  id: BridgeHarnessId;
  label: string;
  available: boolean;
  executable?: string;
  version?: string;
}

export type BridgeOutgoingEvent =
  | { type: "message.delta"; text: string }
  | { type: "tool.started"; callId: string; tool: string; title: string }
  | { type: "tool.finished"; callId: string; ok: boolean; summary: string }
  | { type: "file.changed"; paths: string[] }
  | { type: "playtest.result"; passed: boolean; consoleErrors: string[]; visualChanged?: boolean };

export interface BridgeDispatchPayload {
  commandVersion?: number;
  turnId: string;
  projectId: string;
  requestId: string;
  harness: BridgeHarnessId;
  modelId: string;
  instruction: string;
  prompt: string;
  baseVersionId?: string | null;
  headCommitSha?: string | null;
  seedHtml?: string;
}

export interface BridgeServerCommand {
  id: string;
  kind: "turn.dispatch" | "turn.cancel" | "workspace.inspect";
  projectId: string;
  turnId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface LocalHarnessRunContext {
  workspaceDir: string;
  turnId: string;
  modelId: string;
  instruction: string;
  prompt: string;
  signal: AbortSignal;
  env: NodeJS.ProcessEnv;
  onEvent: (event: BridgeOutgoingEvent) => void;
}

export interface LocalHarnessDriver {
  readonly id: BridgeHarnessId;
  readonly label: string;
  detect(env: NodeJS.ProcessEnv): Promise<DetectedHarness>;
  runTurn(ctx: LocalHarnessRunContext): Promise<{ assistantReply: string }>;
}

export interface BridgeLogEntry {
  level: "info" | "warn" | "error";
  message: string;
  detail?: Record<string, unknown>;
}
