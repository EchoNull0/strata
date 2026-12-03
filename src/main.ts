import { fromEntry, fromFileList } from "./collect.ts";
import type { GitFiles } from "./git/fs.ts";
import type { WorkerReply } from "./worker.ts";

const SHOWN = 500;
const drop = document.querySelector<HTMLElement>("#drop")!;
const input = document.querySelector<HTMLInputElement>("#pick")!;
const status = document.querySelector<HTMLElement>("#status")!;
const list = document.querySelector<HTMLOListElement>("#commits")!;
let worker: Worker | undefined;
let latest = 0;

async function load(collect: () => Promise<GitFiles> | GitFiles) {
  const run = ++latest;
  worker?.terminate();
  list.replaceChildren();
  status.textContent = "Reading .git…";
  try {
    const files = await collect();
    if (run !== latest) return;
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => show(data);
    worker.onerror = (event) => (status.textContent = `Worker failed: ${event.message}`);
    worker.postMessage(files);
  } catch (error) {
    if (run === latest) status.textContent = error instanceof Error ? error.message : String(error);
  }
}

function show(reply: WorkerReply) {
  if ("error" in reply) {
    status.textContent = reply.error;
    return;
  }
  const { commits, ms } = reply;
  const more = commits.length > SHOWN ? `, showing the newest ${SHOWN}` : "";
  status.textContent = `${commits.length} commits read in ${Math.round(ms)} ms${more}.`;
  list.replaceChildren(
    ...commits.slice(0, SHOWN).map((c) => {
      const item = document.createElement("li");
      const date = new Date(c.time * 1000).toISOString().slice(0, 10);
      // textContent only: repository data is untrusted.
      item.textContent = `${c.oid.slice(0, 7)}  ${date}  ${c.author}  ${c.summary}`;
      return item;
    }),
  );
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
