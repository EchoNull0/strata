import type { GitFiles } from "./git/fs.ts";

const NOT_A_REPO = "No .git folder found. Pick the top folder of a git repository.";
const HIDDEN =
  "No .git found in that folder. If it is a git repository, your browser may be hiding it (Safari): " +
  "press Cmd+Shift+. and drop or choose the .git folder itself.";
const LINKED = ".git is a file (a worktree or submodule). Pick the main repository folder instead.";

/** From a dropped folder: walks only `.git`, never the working tree. */
export async function fromEntry(folder: FileSystemEntry): Promise<GitFiles> {
  if (!folder.isDirectory) throw new Error(NOT_A_REPO);
  const gitDir =
    folder.name === ".git"
      ? (folder as FileSystemDirectoryEntry)
      : await new Promise<FileSystemDirectoryEntry>((resolve, reject) =>
          (folder as FileSystemDirectoryEntry).getDirectory(
            ".git",
            {},
            (e) => resolve(e as FileSystemDirectoryEntry),
            () => reject(new Error(HIDDEN)),
          ),
        );
  const files: GitFiles = new Map();
  async function walk(dir: FileSystemDirectoryEntry, prefix: string) {
    const reader = dir.createReader();
    // readEntries returns results in batches; an empty batch marks the end.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
      if (batch.length === 0) return;
      for (const entry of batch) {
        const path = prefix + entry.name;
        if (entry.isDirectory) await walk(entry as FileSystemDirectoryEntry, path + "/");
        else
          files.set(path, await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej)));
      }
    }
  }
  await walk(gitDir, "");
  return files;
}

/** From `<input webkitdirectory>`, whose paths look like "repo/.git/HEAD". */
export function fromFileList(list: Iterable<File>): GitFiles {
  const files: GitFiles = new Map();
  let linked = false;
  for (const file of list) {
    const parts = file.webkitRelativePath.split("/");
    if (parts[0] === ".git") files.set(parts.slice(1).join("/"), file);
    else if (parts[1] === ".git") {
      if (parts.length === 2) linked = true;
      else files.set(parts.slice(2).join("/"), file);
    }
  }
  if (files.size === 0) throw new Error(linked ? LINKED : HIDDEN);
  return files;
}
