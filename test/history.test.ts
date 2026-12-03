import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { analyze } from "../src/analysis/history.ts";
import { git, gitBlame, loadGitDir, write } from "./helpers.ts";

let repo: string;
const body = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `line number ${from + i}\n`).join("");
let day = 0;
function commit(message: string, files: Record<string, string>) {
  for (const [name, text] of Object.entries(files)) write(repo, name, text);
  git(repo, "add", "-A");
  git(repo, "commit", "-qm", message, `--date=2026-01-${String(++day).padStart(2, "0")}T00:00:00Z`);
}

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), "strata-history-"));
  git(repo, "init", "-q", "-b", "main");
  commit("create", { "a.txt": body(0, 30), "dir/b.txt": body(100, 110), "bin": "\0\0", "package-lock.json": "{}\n" });
  commit("edit", { "a.txt": body(0, 10) + "changed\n" + body(11, 30) });
  git(repo, "checkout", "-qb", "side");
  commit("side appends", { "a.txt": body(0, 10) + "changed\n" + body(11, 30) + "from side\n", "side.txt": body(200, 205) });
  git(repo, "checkout", "-q", "main");
  commit("main prepends", { "a.txt": "from main\n" + body(0, 10) + "changed\n" + body(11, 30) });
  git(repo, "merge", "-q", "--no-ff", "-m", "merge", "side");
  git(repo, "mv", "dir/b.txt", "moved.txt");
  commit("rename and edit", { "moved.txt": body(100, 108) + "new tail\n" });
  git(repo, "rm", "-q", "side.txt");
  commit("delete", {});
});

afterAll(() => rmSync(repo, { recursive: true, force: true }));

describe("analyze", () => {
  it("attributes every line like git blame, across a merge and a rename", async () => {
    const { result, blame } = await analyze(loadGitDir(join(repo, ".git")));
    expect(result.files.map((f) => f.path).sort()).toEqual(["a.txt", "moved.txt"]);
    expect(result.skippedFiles).toBe(2);
    for (const { path } of result.files) {
      const ours = (await blame(path)).lines.map((l) => result.commits[l.commit].oid);
      expect(ours).toEqual(gitBlame(repo, path));
    }
  });

  it("builds a series along the first-parent chain that ends at HEAD's line count", async () => {
    const { result } = await analyze(loadGitDir(join(repo, ".git")));
    const total = (lines: number[]) => lines.reduce((a, b) => a + b, 0);
    expect(result.series.map((p) => total(p.lines))).toEqual([40, 40, 41, 47, 46, 41]);
    expect(total(result.series.at(-1)!.lines)).toBe(result.files.reduce((n, f) => n + f.lines, 0));
    expect(result.survival.at(-1)!.alive).toBeLessThan(1);
  });
});
