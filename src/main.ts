import type { Analysis } from "./analysis/history.ts";
import { fromEntry, fromFileList } from "./collect.ts";
import type { GitFiles } from "./git/fs.ts";
import { blameView, report } from "./ui/view.ts";
import type { Reply, Request } from "./worker.ts";

const drop = document.querySelector<HTMLElement>("#drop")!;
const input = document.querySelector<HTMLInputElement>("#pick")!;
const status = document.querySelector<HTMLElement>("#status")!;
const output = document.querySelector<HTMLElement>("#report")!;
let worker: Worker | undefined;
let latest = 0;

async function load(collect: () => Promise<GitFiles> | GitFiles) {
  const run = ++latest;
  worker?.terminate();
  output.replaceChildren();
  status.textContent = "Reading .git…";
  try {
    const files = await collect();
    if (run !== latest) return;
    const current = (worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }));
    const send = (request: Request) => current.postMessage(request);
    let analysis: Analysis;
    current.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === "progress") status.textContent = `Replaying history: ${data.done} of ${data.total} commits…`;
      else if (data.type === "error") status.textContent = data.message;
      else if (data.type === "result") {
        analysis = data.result;
        status.textContent = `${analysis.commits.length} commits analysed in ${(data.ms / 1000).toFixed(1)} s.`;
        output.replaceChildren(...report(analysis, (path) => send({ type: "blame", path })));
      } else {
        const target = output.querySelector("#blame")!;
        target.replaceChildren(...blameView(analysis, data.blame));
        target.scrollIntoView({ behavior: "smooth" });
      }
    };
    current.onerror = (event) => (status.textContent = `Worker failed: ${event.message}`);
    send({ type: "load", files });
  } catch (error) {
    if (run === latest) status.textContent = error instanceof Error ? error.message : String(error);
  }
}

drop.addEventListener("dragover", (event) => event.preventDefault());
drop.addEventListener("drop", (event) => {
  event.preventDefault();
  // Must be read synchronously: the DataTransfer is emptied after the handler yields.
  const entry = event.dataTransfer?.items[0]?.webkitGetAsEntry();
  if (entry) void load(() => fromEntry(entry));
});
input.addEventListener("change", () => {
  const picked = [...(input.files ?? [])];
  input.value = "";
  if (picked.length) void load(() => fromFileList(picked));
});
