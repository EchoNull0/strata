import { describe, expect, it } from "vitest";
import { fromFileList } from "../src/collect.ts";

const file = (path: string) => Object.assign(new Blob(["x"]), { webkitRelativePath: path }) as unknown as File;

describe("fromFileList", () => {
  it("keeps only .git files, relative to .git", () => {
    const files = fromFileList([file("repo/.git/HEAD"), file("repo/.git/refs/heads/main"), file("repo/a.ts")]);
    expect([...files.keys()]).toEqual(["HEAD", "refs/heads/main"]);
  });

  it("accepts the .git folder itself", () => {
    expect([...fromFileList([file(".git/HEAD")]).keys()]).toEqual(["HEAD"]);
  });

  it("explains linked worktrees", () => {
    expect(() => fromFileList([file("repo/.git")])).toThrow("worktree");
  });

  it("explains folders without git", () => {
    expect(() => fromFileList([file("repo/a.ts")])).toThrow("No .git folder");
  });
});
