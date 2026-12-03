import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listCommits } from "../src/git/log.ts";
import { loadGitDir } from "./helpers.ts";

let root: string;
let repo: string;

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_NAME: "Ada 지층",
      GIT_AUTHOR_EMAIL: "ada@example.com",
      GIT_COMMITTER_NAME: "Ada",
      GIT_COMMITTER_EMAIL: "ada@example.com",
    },
  });
}

function commit(name: string, lines: number) {
  const body = Array.from({ length: lines }, (_, i) => `line ${i}`).join("\n");
  writeFileSync(join(repo, "file.txt"), body + `\n${name}\n`);
  git(repo, "add", "-A");
  git(repo, "commit", "-qm", `${name}\n\nbody text`);
}

async function expectSameAsGit(dir: string) {
  const commits = await listCommits(loadGitDir(join(dir, ".git")));
  const expected = git(dir, "log", "--format=%H %P|%at|%an|%s")
    .trim()
    .split("\n")
    .sort();
  const actual = commits.map((c) => `${c.oid} ${c.parents.join(" ")}|${c.time}|${c.author}|${c.summary}`);
  expect(actual.sort()).toEqual(expected);
  expect(commits[0].oid).toBe(git(dir, "rev-parse", "HEAD").trim());
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "strata-"));
  repo = join(root, "repo");
  git(root, "init", "-q", "-b", "main", "repo");
  for (let i = 1; i <= 20; i++) commit(`c${i}`, 200 + i);
  git(repo, "checkout", "-qb", "side", "HEAD~5");
  writeFileSync(join(repo, "side.txt"), "side\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-qm", "side work");
  git(repo, "checkout", "-q", "main");
  git(repo, "merge", "-q", "--no-ff", "-m", "merge side", "side");
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("listCommits", () => {
  it("matches git log with loose objects and a merge", async () => {
    await expectSameAsGit(repo);
  });

  it("matches git log with deltified packfiles and packed refs", async () => {
    git(repo, "gc", "-q", "--aggressive");
    const files = loadGitDir(join(repo, ".git"));
    expect([...files.keys()].some((p) => p.endsWith(".pack"))).toBe(true);
    expect(files.has("refs/heads/main")).toBe(false);
    await expectSameAsGit(repo);
  });

  it("matches git log with new loose commits on top of a pack", async () => {
    commit("after gc", 10);
    await expectSameAsGit(repo);
  });

  it("works with a detached HEAD", async () => {
    git(repo, "checkout", "-q", "--detach", "HEAD~3");
    await expectSameAsGit(repo);
    git(repo, "checkout", "-q", "main");
  });

  it("stops at the boundary of a shallow clone", async () => {
    git(root, "clone", "-q", "--depth", "3", `file://${repo}`, "shallow");
    await expectSameAsGit(join(root, "shallow"));
  });

  it("rejects a folder that is not a git directory", async () => {
    await expect(listCommits(new Map())).rejects.toThrow("not a .git directory");
  });
});
