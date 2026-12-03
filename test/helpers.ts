import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { GitFiles } from "../src/git/fs.ts";

export function loadGitDir(gitDir: string): GitFiles {
  const files: GitFiles = new Map();
  for (const entry of readdirSync(gitDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = join(entry.parentPath, entry.name);
    files.set(full.slice(gitDir.length + 1), new Blob([readFileSync(full)]));
  }
  return files;
}
