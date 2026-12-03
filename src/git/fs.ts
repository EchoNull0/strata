/** Files of a `.git` directory, keyed by path relative to it (e.g. "refs/heads/main"). */
export type GitFiles = Map<string, Blob>;

function fsError(code: string, path: string): Error {
  return Object.assign(new Error(`${code}: ${path}`), { code });
}

function stats(size: number, isDir: boolean) {
  return {
    size,
    mode: isDir ? 0o40000 : 0o100644,
    mtimeMs: 0,
    ctimeMs: 0,
    uid: 0,
    gid: 0,
    dev: 0,
    ino: 0,
    isFile: () => !isDir,
    isDirectory: () => isDir,
    isSymbolicLink: () => false,
  };
}

/** A read-only filesystem for isomorphic-git, backed by in-browser file handles. */
export function createReadOnlyFs(files: GitFiles, root = "/.git") {
  const dirs = new Map<string, Set<string>>([["", new Set()]]);
  for (const path of files.keys()) {
    const parts = path.split("/");
    for (let i = 0; i < parts.length; i++) {
      const dir = parts.slice(0, i).join("/");
      let entries = dirs.get(dir);
      if (!entries) dirs.set(dir, (entries = new Set()));
      entries.add(parts[i]);
    }
  }

  const relative = (path: string) => {
    const clean = path.replace(/\/+/g, "/").replace(/\/$/, "");
    if (clean === root) return "";
    if (clean.startsWith(root + "/")) return clean.slice(root.length + 1);
    throw fsError("ENOENT", path);
  };

  const stat = async (path: string) => {
    const rel = relative(path);
    const file = files.get(rel);
    if (file) return stats(file.size, false);
    if (dirs.has(rel)) return stats(0, true);
    throw fsError("ENOENT", path);
  };

  const readOnly = async (path: string): Promise<never> => {
    throw fsError("EROFS", path);
  };

  return {
    promises: {
      async readFile(path: string, options?: string | { encoding?: string }) {
        const file = files.get(relative(path));
        if (!file) throw fsError("ENOENT", path);
        const bytes = Buffer.from(await file.arrayBuffer());
        const encoding = typeof options === "string" ? options : options?.encoding;
        return encoding ? bytes.toString(encoding as BufferEncoding) : bytes;
      },
      async readdir(path: string) {
        const rel = relative(path);
        const entries = dirs.get(rel);
        if (!entries) throw fsError(files.has(rel) ? "ENOTDIR" : "ENOENT", path);
        return [...entries].sort();
      },
      stat,
      lstat: stat,
      readlink: readOnly,
      symlink: readOnly,
      writeFile: readOnly,
      unlink: readOnly,
      mkdir: readOnly,
      rmdir: readOnly,
    },
  };
}
