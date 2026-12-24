// Which Claude models Claude Code offers. The list comes from /api/claude-models; this one is the start, and the
// fallback when that can't be reached.
export type ClaudeModel = { id: string; name: string };
export const CLAUDE_CODE_MODELS: ClaudeModel[] = [
  { id: "claude-opus-5-6", name: "Opus 5.6" },
  { id: "claude-sonnet-5-6", name: "Sonnet 5.6" },
  { id: "claude-haiku-5-5", name: "Haiku 5.5" },
];

const FAMILY = /claude-(opus|sonnet|haiku)-(\d+)(?:[.-](\d{1,2}))?$/;
const parse = (id: string) => {
  const m = FAMILY.exec(id);
  return m ? { family: m[1], major: Number(m[2]), minor: Number(m[3] ?? 0), version: m[3] ? `${m[2]}.${m[3]}` : m[2] } : undefined;
};

/** The newest of each family in a list of ids like "anthropic/claude-opus-5.6", never older than the built-in ones. */
export function newestClaude(ids: string[]): ClaudeModel[] {
  return CLAUDE_CODE_MODELS.map((base) => {
    const b = parse(base.id)!;
    const best = ids.flatMap((id) => (/^anthropic\//.test(id) ? (parse(id) ?? []) : [])).filter((m) => m.family === b.family).sort((x, y) => y.major - x.major || y.minor - x.minor)[0];
    if (!best || best.major < b.major || (best.major === b.major && best.minor <= b.minor)) return base;
    return { id: `claude-${best.family}-${best.version.replace(".", "-")}`, name: `${best.family[0].toUpperCase()}${best.family.slice(1)} ${best.version}` };
  });
}

/** The model a chat was using, or the newest of its family when that version has been replaced. */
export function sameOrNewer<T extends { id: string }>(models: T[], id: string): T | undefined {
  const exact = models.find((m) => m.id === id);
  const family = !exact && parse(id)?.family;
  return exact ?? (family ? models.find((m) => m.id.startsWith("claude") && parse(m.id)?.family === family) : undefined);
}

export const fetchClaudeModels = (): Promise<ClaudeModel[]> =>
  fetch("/api/claude-models")
    .then((r) => (r.ok ? (r.json() as Promise<{ models: ClaudeModel[] }>) : undefined))
    .then((d) => (d?.models?.length ? d.models : CLAUDE_CODE_MODELS))
    .catch(() => CLAUDE_CODE_MODELS);
