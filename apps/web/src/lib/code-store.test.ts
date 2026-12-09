import { describe, expect, it } from "vitest";
import { changedSince, forUpload, mergeRemote, type RemoteProject } from "./code-store";
import type { CodeProject } from "./code";

const proj = (id: string, updatedAt: number, extra: Partial<CodeProject> = {}): CodeProject => ({ id, name: id, template: "static", files: {}, history: [], updatedAt, ...extra });
const row = (p: CodeProject | null, id: string, at: string, deleted?: string): RemoteProject => ({ id, data: p, updated_at: at, deleted_at: deleted ?? null });

describe("code project sync", () => {
  it("takes newer copies from the account and keeps newer local ones", () => {
    const local = [proj("a", 100), proj("b", 500)];
    const m = mergeRemote(local, [row(proj("a", 200), "a", "2026-12-08T00:00:01Z"), row(proj("b", 400), "b", "2026-12-08T00:00:02Z"), row(proj("c", 50), "c", "2026-12-08T00:00:03Z")], { synced: {} });
    expect(m.put.map((p) => p.id).sort()).toEqual(["a", "c"]);
    expect(m.projects.find((p) => p.id === "b")?.updatedAt).toBe(500);
    expect(m.meta.cursor).toBe("2026-12-08T00:00:03Z");
    // b is newer here, so it still needs pushing; a and c came from the account and don't.
    expect(changedSince(m.projects, m.meta).map((p) => p.id)).toEqual(["b"]);
  });

  it("removes a project deleted on another device unless it changed here afterwards", () => {
    const local = [proj("a", 100), proj("b", Date.parse("2026-12-09T00:00:00Z"))];
    const m = mergeRemote(local, [row(null, "a", "2026-12-08T00:00:00Z", "2026-12-08T00:00:00Z"), row(null, "b", "2026-12-08T00:00:00Z", "2026-12-08T00:00:00Z")], { synced: { a: 100 } });
    expect(m.del).toEqual(["a"]);
    expect(m.projects.map((p) => p.id)).toEqual(["b"]);
  });

  it("drops undo history only when a project is too big to upload", () => {
    const small = proj("s", 1, { history: [{ at: 1, summary: "x", before: {}, after: {} }] });
    expect(forUpload(small).history).toHaveLength(1);
    const big = proj("b", 1, { history: [{ at: 1, summary: "x", before: { "/a": "y".repeat(6_100_000) }, after: {} }] });
    expect(forUpload(big).history).toEqual([]);
  });
});
