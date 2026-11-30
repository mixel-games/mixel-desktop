import type { MixelModels } from "../../shared/mixel-plugin.ts";
import { EngineKind, EngineStatusCode } from "../../shared/engine-descriptor.ts";
import { MessageFrom } from "../../shared/engine-requests.ts";
import { EngineId } from "../../shared/providers.ts";
import type { DelegateRequest, DelegateResult, Engine } from "./types.ts";

interface MixelHost {
  models(): Promise<unknown>;
  edit(directory:string, thread:string, args:{instruction:string;model:string}, signal?:AbortSignal): Promise<unknown>;
}
function catalog(value: unknown): MixelModels {
  if (!value || typeof value !== "object" || typeof Reflect.get(value,"connected") !== "boolean") throw new Error("Mixel catalog unavailable.");
  const rows:unknown = Reflect.get(value,"models");
  if (!Array.isArray(rows)) throw new Error("Mixel catalog unavailable.");
  const models = rows.map(item => {
    if (!item || typeof item.id !== "string" || typeof item.name !== "string") throw new Error("Invalid Mixel model.");
    return {id:item.id,name:item.name};
  });
  return {connected:Reflect.get(value,"connected"),desktopEdits:Reflect.get(value,"desktopEdits") === true,models};
}
export class MixelEngine implements Engine {
  readonly id = EngineId.Mixel;
  readonly label = "Mixel";
  readonly kind = EngineKind.Delegated;
  readonly supportsSessions = true;
  readonly permissionPrompts = true;
  #host: MixelHost;
  constructor(host: MixelHost) { this.#host=host; }
  async status() {
    try {
      const info = catalog(await this.#host.models());
      if (!info.connected) return {code:EngineStatusCode.NeedsLogin,detail:"登录 Mixel 账号"};
      if (info.desktopEdits && info.models.length) return {code:EngineStatusCode.Ready,detail:"平台积分"};
    } catch { /* Disabled plugin, disconnected account or unavailable platform. */ }
    return {code:EngineStatusCode.NotRunning,detail:"Mixel 托管创作暂不可用"};
  }
  async models() {
    const info = catalog(await this.#host.models());
    return (info.desktopEdits ? info.models : []).map(model => ({id:model.id,label:model.name,
      contextWindow:0,maxTokens:0,supportsTools:true,supportsVision:false,supportsThinking:false}));
  }
  async delegate(request: DelegateRequest): Promise<DelegateResult> {
    const thread=request.permissions?.sandboxChat;
    if (request.from !== MessageFrom.Person || !thread || !request.model || request.worker || request.compact)
      throw new Error("请在当前工程的聊天窗口发送消息。");
    const result=await this.#host.edit(request.cwd,thread,{model:request.model,instruction:request.prompt},request.signal);
    const summary=result && typeof result === "object" ? Reflect.get(result,"summary") : undefined;
    if (typeof summary !== "string") throw new Error("请前往 Mixel 积分账单查看这次任务的状态。");
    const ok = result && typeof result === "object" && Reflect.get(result,"ok") === false ? false : true;
    const conversation = result !== null && typeof result === "object" && Reflect.get(result,"mixelConversation") === true;
    return {ok,engine:this.id,requestedModel:request.model,summary,turns:1,usage:{},...(conversation && {mixelConversation:true})};
  }
}
