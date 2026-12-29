import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { applyChange, codeInstructions, folderChanges, mergeFolder, normalizePath, projectFromFiles, pushToGitHub, revertChange, searchFiles, TEMPLATES, zipProject, type CodeProject } from "./code";

const proj = (): CodeProject => ({ id: "p", name: "My App", template: "react", files: { ...TEMPLATES.react.files }, history: [], updatedAt: 0 });

describe("code projects", () => {
  it("rejects paths that escape the project", () => {
    expect(normalizePath("src/App.js")).toBe("/src/App.js");
    for (const bad of ["../etc/passwd", "/a/../../b", "C:/x.js", `a${String.fromCharCode(92)}b.js`]) expect(() => normalizePath(bad)).toThrow();
  });

  it("records each change so it can be shown and undone", () => {
    const p1 = applyChange(proj(), "Add a button", [{ path: "App.js", content: "new" }, { path: "/Button.js", content: "b" }], ["/package.json"]);
    expect(p1.files["/App.js"]).toBe("new");
    expect(p1.files["/package.json"]).toBeUndefined();
    expect(p1.history[0].before["/Button.js"]).toBeNull();
    const p2 = revertChange(p1, p1.history[0]);
    expect(p2.files).toEqual(proj().files);
  });

  it("gives the AI the files", () => {
    const s = codeInstructions(proj());
    expect(s).toContain('<file path="/App.js">');
    expect(s).toContain("write_files");
  });

  it("zips files without leading slashes", () => {
    const z = unzipSync(zipProject(proj()));
    expect(strFromU8(z["App.js"])).toContain("Hello from MoonlightC");
    expect(Object.keys(z)).toContain("README.md");
  });

  it("pushes a new private repo file by file", async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method ?? "GET", body: init.body as string });
      if (url.endsWith("/user/repos")) return new Response(JSON.stringify({ full_name: "me/my-app" }), { status: 201 });
      if ((init.method ?? "GET") === "GET") return new Response("{}", { status: 404 });
      return new Response("{}", { status: 201 });
    }) as unknown as typeof fetch;
    expect(await pushToGitHub(proj(), "t", f)).toBe("me/my-app");
    expect(JSON.parse(calls[0].body!)).toMatchObject({ name: "my-app", private: true });
    // A React project also gets a root page and vercel.json so it runs on Vercel with no build step.
    const puts = calls.filter((c) => c.method === "PUT");
    expect(puts).toHaveLength(Object.keys(TEMPLATES.react.files).length + 2);
    expect(puts.map((c) => c.url.split("/contents/")[1])).toEqual(expect.arrayContaining(["index.html", "vercel.json"]));
    const page = Buffer.from(JSON.parse(puts.find((c) => c.url.endsWith("/contents/index.html"))!.body!).content, "base64").toString();
    expect(page).toContain("https://moonlightc.netlify.app/preview-runtime.js");
    expect(page).not.toContain("mooncPreviewError");
  });
});

describe("preview error reporter", () => {
  it("adds a script that reports the app's errors to MoonlightC, first in the page", async () => {
    const { previewDocument } = await import("./preview");
    const doc = previewDocument({ id: "p", name: "P", template: "web", files: { "/index.html": "<html><head><title>x</title></head><body></body></html>" }, history: [] } as never, "http://x");
    expect(doc.indexOf("mooncPreviewError")).toBeGreaterThan(0);
    expect(doc.indexOf("mooncPreviewError")).toBeLessThan(doc.indexOf("<title>"));
  });
});

describe("folderChanges", () => {
  it("writes changed and new files, removes deleted ones, keeps skipped ones", () => {
    const p = { id: "p", name: "p", template: "static" as const, files: { "/index.html": "a", "/old.js": "x", "/big.json": "y" }, history: [], updatedAt: 1 };
    const { writes, deletes } = folderChanges(p, { "/index.html": "b", "/game.js": "g" }, ["/big.json"]);
    expect(writes).toEqual([{ path: "/index.html", content: "b" }, { path: "/game.js", content: "g" }]);
    expect(deletes).toEqual(["/old.js"]);
  });
});

describe("projectFromFiles", () => {
  it("drops the folder name, skips dependencies and binaries, and picks a web page for a plain index.html", () => {
    const r = projectFromFiles([
      { path: "buckshot-blackjack/index.html", text: "<h1>game</h1>" },
      { path: "buckshot-blackjack/node_modules/x/index.js", text: "x" },
      { path: "buckshot-blackjack/preview.png", text: "\u0000PNG" },
    ]);
    expect(r).toMatchObject({ name: "buckshot-blackjack", template: "static", files: { "/index.html": "<h1>game</h1>" } });
    expect(Object.keys(r.files)).toEqual(["/index.html"]);
  });
  it("recognises a React app", () => {
    const r = projectFromFiles([
      { path: "app/package.json", text: '{"dependencies":{"react":"^19"}}' },
      { path: "app/src/App.js", text: "export default () => null" },
    ]);
    expect(r.template).toBe("react");
  });
});

describe("a project and its folder stay the same", () => {
  const base = { "/a.js": "1", "/b.js": "1", "/c.js": "1" };
  const p = (files: Record<string, string>): CodeProject => ({ ...proj(), files });

  it("takes what changed in the folder, writes what changed in the project, and leaves the rest", () => {
    const m = mergeFolder(p({ "/a.js": "1", "/b.js": "mine", "/new.js": "n" }), base, { "/a.js": "disk", "/b.js": "1", "/c.js": "1", "/made.js": "m" });
    expect(m.project?.files).toEqual({ "/a.js": "disk", "/b.js": "mine", "/new.js": "n", "/made.js": "m" });
    expect(m.target).toEqual({ "/a.js": "disk", "/b.js": "mine", "/new.js": "n", "/made.js": "m" });
    expect(mergeFolder(m.project!, m.base, m.target!)).toMatchObject({ project: undefined, target: undefined });
  });

  it("the folder wins when both changed, and a file deleted there is deleted here", () => {
    const m = mergeFolder(p({ ...base, "/a.js": "mine" }), base, { "/a.js": "disk", "/b.js": "1" });
    expect(m.project?.files).toEqual({ "/a.js": "disk", "/b.js": "1" });
    expect(m.target).toBeUndefined();
  });

  it("never removes files it can't hold (odd names, too big)", () => {
    const m = mergeFolder(p({ ...base, "/a.js": "mine", "/big.js": "x" }), { ...base, "/big.js": "x" }, { ...base, "/caf\u00e9.js": "1" }, ["/big.js"]);
    expect(m.target).toEqual({ ...base, "/a.js": "mine", "/caf\u00e9.js": "1" });
    expect(m.project).toBeUndefined();
  });

  it("keeps one history entry for a stretch of edits, and undo goes back to the start of it", () => {
    const one = mergeFolder(p(base), base, { ...base, "/a.js": "2" });
    const two = mergeFolder(one.project!, one.base, { ...base, "/a.js": "3" });
    expect(two.project?.history).toHaveLength(1);
    expect(revertChange(two.project!, two.project!.history[0]).files).toEqual(base);
  });

  it("allows the file names frameworks use", () => {
    for (const ok of ["/app/[slug]/page.tsx", "/app/(site)/page.tsx", "/routes/+page.ts", "/@types/x.ts"]) expect(normalizePath(ok)).toBe(ok);
  });

  it("searches names and lines", () => {
    expect(searchFiles({ "/cards.js": "let x\nDeal()", "/b.js": "deal()" }, "DEAL")).toEqual([{ path: "/b.js", line: 1, text: "deal()" }, { path: "/cards.js", line: 2, text: "Deal()" }]);
    expect(searchFiles({ "/cards.js": "" }, "card")).toEqual([{ path: "/cards.js" }]);
    expect(searchFiles({ "/a": "a" }, " ")).toEqual([]);
  });
});
