import "./buffer.ts";
import { analyze, type Analysis, type FileBlame } from "./analysis/history.ts";
import type { GitFiles } from "./git/fs.ts";

export type Request = { type: "load"; files: GitFiles } | { type: "blame"; path: string };
export type Reply =
  | { type: "progress"; done: number; total: number }
  | { type: "result"; result: Analysis; ms: number }
  | { type: "blame"; blame: FileBlame }
  | { type: "error"; message: string };

const send = (reply: Reply) => self.postMessage(reply);
let session: Awaited<ReturnType<typeof analyze>> | undefined;

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if (data.type === "load") {
      const start = performance.now();
      session = await analyze(data.files, (done, total) => send({ type: "progress", done, total }));
      send({ type: "result", result: session.result, ms: performance.now() - start });
    } else if (session) {
      send({ type: "blame", blame: await session.blame(data.path) });
    }
  } catch (error) {
    send({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
