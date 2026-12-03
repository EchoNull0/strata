import git from "isomorphic-git";
import { createReadOnlyFs, type GitFiles } from "./fs.ts";
import { Heap } from "./heap.ts";

export interface Commit {
  oid: string;
  /** Empty for root commits and at the boundary of a shallow clone. */
  parents: string[];
  /** Author time, seconds since the epoch. */
  time: number;
  author: string;
  summary: string;
}

const GITDIR = "/.git";

/**
 * All commits reachable from HEAD, each exactly once, newest committer time first
 * among those discovered so far (HEAD is always first).
 *
 * isomorphic-git reads the objects, but the walk is ours: `git.log` (1.45) returned
 * some commits twice on merged histories with equal timestamps.
 */
export async function listCommits(files: GitFiles): Promise<Commit[]> {
  if (!files.has("HEAD")) throw new Error("No HEAD file: this is not a .git directory.");
  if ([...files.keys()].some((p) => p.startsWith("reftable/")))
    throw new Error("Repositories using the reftable format are not supported yet.");

  const fs = createReadOnlyFs(files, GITDIR);
  const cache = {};
  const shallow = new Set((await files.get("shallow")?.text())?.split("\n").filter(Boolean));

  const read = async (oid: string) => {
    const { commit } = await git.readCommit({ fs, gitdir: GITDIR, oid, cache });
    const entry: Commit = {
      oid,
      parents: shallow.has(oid) ? [] : commit.parent,
      time: commit.author.timestamp,
      author: commit.author.name,
      summary: commit.message.split("\n", 1)[0],
    };
    return { entry, order: commit.committer.timestamp };
  };

  const head = await git.resolveRef({ fs, gitdir: GITDIR, ref: "HEAD" });
  const queue = new Heap<Awaited<ReturnType<typeof read>>>((a, b) => b.order - a.order);
  const seen = new Set([head]);
  queue.push(await read(head));
  const commits: Commit[] = [];
  for (let next = queue.pop(); next; next = queue.pop()) {
    commits.push(next.entry);
    for (const parent of next.entry.parents) {
      if (seen.has(parent)) continue;
      seen.add(parent);
      queue.push(await read(parent));
    }
  }
  return commits;
}
