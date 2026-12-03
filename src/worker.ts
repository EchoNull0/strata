import "./buffer.ts";
import type { GitFiles } from "./git/fs.ts";
import { listCommits, type Commit } from "./git/log.ts";

export type WorkerReply = { commits: Commit[]; ms: number } | { error: string };

self.onmessage = async ({ data }: MessageEvent<GitFiles>) => {
  const start = performance.now();
  let reply: WorkerReply;
  try {
    reply = { commits: await listCommits(data), ms: performance.now() - start };
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(reply);
};
