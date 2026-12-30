import { thinkingOptions } from "@moonc/core";
import type { ChatTransport, UIMessage } from "ai";
import type { BrowserNow } from "./browser-ext";
import { claudeCodeStream } from "./claude-code";
import { homeChatStream } from "./home-pc";
import { ON_DEVICE_PROVIDER, onDeviceStream } from "./on-device";
import { ensureOllama } from "./ollama";
import { ensureEngineModel } from "./engine";

/** Models that don't go through the server: your home PC's models, Claude Code on this PC, and the model running in this browser. */
export function routeLocal(net: ChatTransport<UIMessage>, body: () => unknown, browser: () => BrowserNow | undefined = () => undefined): ChatTransport<UIMessage> {
  return {
    sendMessages: (o) => {
      const b = body() as { connection?: { providerId?: string }; modelId?: string; thinking?: string; projectId?: string; permission?: "ask" | "auto" | "plan" | "bypass" } | undefined;
      const provider = b?.connection?.providerId;
      // These don't pass the server, which does the same for every other model.
      const { effort, note } = thinkingOptions(provider ?? "", b?.modelId ?? "", b?.thinking);
      const last = o.messages.at(-1);
      const messages = note && last?.role === "user" ? [...o.messages.slice(0, -1), { ...last, parts: [...last.parts, { type: "text" as const, text: `(${note})` }] }] : o.messages;
      if (provider === "home-pc") return Promise.resolve(homeChatStream(b?.modelId ?? "", messages, o.abortSignal, o.chatId, effort, browser(), b?.permission));
      if (provider === ON_DEVICE_PROVIDER) return Promise.resolve(onDeviceStream(b?.modelId ?? "", messages, o.abortSignal));
      if (provider === "claude-code") return Promise.resolve(claudeCodeStream(b?.modelId ?? "", messages, o.chatId, o.abortSignal, effort, b?.projectId, b?.permission, !!browser()?.shared));
      // Models on this PC: start Ollama's engine quietly first, so the Ollama window is never needed.
      if (provider === "ollama") return ensureOllama().then(() => net.sendMessages(o));
      // Stjarna's own engine: load the model first (it runs hidden on this PC).
      if (provider === "engine") return ensureEngineModel(b?.modelId ?? "").then(() => net.sendMessages(o));
      return net.sendMessages(o);
    },
    reconnectToStream: (o) => net.reconnectToStream(o),
  };
}
