import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { GitFiles } from "../src/git/fs.ts";

export function loadGitDir(gitDir: string): GitFiles {
  const files: GitFiles = new Map();
  for (const entry of readdirSync(gitDir, { recursive: true, withFileTypes: true })) {
    // Lock files are transient: git's background maintenance may remove one mid-read.
    if (!entry.isFile() || entry.name.endsWith(".lock")) continue;
    const full = join(entry.parentPath, entry.name);
    files.set(full.slice(gitDir.length + 1), new Blob([readFileSync(full)]));
  }
  return files;
}

export function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["-c", "maintenance.auto=false", "-c", "gc.auto=0", ...args], {
    cwd,
    encoding: "utf8",
    maxBuffer: 1 << 28,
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

export function write(repo: string, name: string, text: string) {
  mkdirSync(dirname(join(repo, name)), { recursive: true });
  writeFileSync(join(repo, name), text);
}

/** The commit of each line of a file at HEAD, according to git. */
export function gitBlame(repo: string, path: string): string[] {
  const out = git(repo, "blame", "--line-porcelain", "HEAD", "--", path);
  return [...out.matchAll(/^([0-9a-f]{40}) \d+ \d+/gm)].map((m) => m[1]);
}
