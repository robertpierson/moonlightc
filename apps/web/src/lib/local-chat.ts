// Chat with a model on this PC through its OpenAI-style address (Ollama's /v1 or MoonlightC's engine), streaming the
// words as they come and collecting any tool calls the model makes. Runs on the PC side of the home link.

export type LocalToolCall = { id: string; name: string; args: Record<string, unknown> };
export type LocalMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};
export type LocalTool = { type: "function"; function: { name: string; description: string; parameters: object } };

/** The model can't take tools (Ollama and the engine both say so in their error). */
export const noToolSupport = (message: string) => /does not support tools|tools? (are|is) not supported|tool.?calling is not supported/i.test(message);

const ROLES = new Set(["system", "user", "assistant", "tool"]);

/** Only well-formed messages go to the model, with sizes capped. */
export function cleanMessages(raw: unknown): LocalMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-200).flatMap((m): LocalMessage[] => {
    if (!m || typeof m !== "object" || !ROLES.has((m as LocalMessage).role)) return [];
    const x = m as LocalMessage;
    const out: LocalMessage = { role: x.role, content: String(x.content ?? "").slice(0, 200_000) };
    if (x.role === "assistant" && Array.isArray(x.tool_calls))
      out.tool_calls = x.tool_calls.slice(0, 16).map((t) => ({ id: String(t?.id ?? "").slice(0, 100), type: "function", function: { name: String(t?.function?.name ?? "").slice(0, 64), arguments: String(t?.function?.arguments ?? "{}").slice(0, 20_000) } }));
    if (x.role === "tool") out.tool_call_id = String(x.tool_call_id ?? "").slice(0, 100);
    return [out];
  });
}

/** Tool definitions as the model sees them, with sizes capped. */
export function cleanTools(raw: unknown): LocalTool[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 24).flatMap((t): LocalTool[] => {
    const f = (t as LocalTool)?.function;
    if (!f || typeof f.name !== "string" || !/^[A-Za-z0-9_]{1,64}$/.test(f.name) || typeof f.parameters !== "object" || !f.parameters) return [];
    return [{ type: "function", function: { name: f.name, description: String(f.description ?? "").slice(0, 1000), parameters: f.parameters } }];
  });
}

const parseArgs = (s: string): Record<string, unknown> => {
  try {
    const v = JSON.parse(s || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};

/** Stream one answer. Words go to onDelta; tool calls come back at the end. */
export async function streamLocalChat(
  url: string,
  body: { model: string; messages: LocalMessage[]; tools?: LocalTool[] },
  onDelta: (text: string) => void,
  fetchFn: typeof fetch = fetch,
): Promise<{ toolCalls: LocalToolCall[] }> {
  const r = await fetchFn(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model: body.model, messages: body.messages, stream: true, ...(body.tools?.length ? { tools: body.tools } : {}) }),
  });
  if (!r.ok || !r.body) {
    const text = await r.text().catch(() => "");
    let message = text;
    try {
      const j = JSON.parse(text) as { error?: string | { message?: string } };
      message = typeof j.error === "string" ? j.error : (j.error?.message ?? text);
    } catch {}
    throw new Error(message.trim() ? message.trim().slice(0, 300) : `The local model didn't answer (${r.status}).`);
  }
  const calls = new Map<number, { id: string; name: string; args: string }>();
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let rest = "";
  const line = (l: string) => {
    const t = l.trim();
    if (!t.startsWith("data:")) return;
    const data = t.slice(5).trim();
    if (!data || data === "[DONE]") return;
    let j: { choices?: { delta?: { content?: string | null; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string | object } }[] } }[]; error?: { message?: string } };
    try {
      j = JSON.parse(data);
    } catch {
      return;
    }
    if (j.error?.message) throw new Error(j.error.message);
    const d = j.choices?.[0]?.delta;
    if (d?.content) onDelta(d.content);
    for (const [i, tc] of (d?.tool_calls ?? []).entries()) {
      const at = typeof tc.index === "number" ? tc.index : i;
      const cur = calls.get(at) ?? { id: "", name: "", args: "" };
      if (tc.id) cur.id = tc.id;
      if (tc.function?.name) cur.name += tc.function.name;
      const a = tc.function?.arguments;
      if (typeof a === "string") cur.args += a;
      else if (a && typeof a === "object") cur.args = JSON.stringify(a);
      calls.set(at, cur);
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    rest += dec.decode(value, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop() ?? "";
    lines.forEach(line);
  }
  if (rest) line(rest);
  const toolCalls = [...calls.entries()]
    .sort(([a], [b]) => a - b)
    .filter(([, c]) => c.name)
    .map(([i, c]) => ({ id: c.id || `call_${i}_${Math.random().toString(36).slice(2, 8)}`, name: c.name, args: parseArgs(c.args) }));
  return { toolCalls };
}
