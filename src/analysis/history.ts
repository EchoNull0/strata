import git from "isomorphic-git";
import { createReadOnlyFs, type GitFiles } from "../git/fs.ts";
import { Heap } from "../git/heap.ts";
import { listCommits, type Commit } from "../git/log.ts";
import { makeCohorts } from "./cohorts.ts";
import { matchLines } from "./diff.ts";
import { kaplanMeier, type Step } from "./survival.ts";

export interface Point {
  time: number;
  /** Surviving lines per cohort. */
  lines: number[];
}

export interface Analysis {
  commits: Commit[];
  cohorts: string[];
  /** One point per commit on HEAD's first-parent chain, oldest first. */
  series: Point[];
  survival: Step[];
  /** Counted files at HEAD. */
  files: { path: string; lines: number; cohorts: number[] }[];
  skippedFiles: number;
}

export interface FileBlame {
  path: string;
  lines: { text: string; commit: number }[];
}

interface Entry {
  oid: string;
  /** For each line, the index (in `commits`) of the commit that wrote it. Absent for skipped files. */
  origins?: Int32Array;
}

type Snapshot = Map<string, Entry>;
type TreeItem = { type: string; mode: string; oid: string };

const GITDIR = "/.git";
const MAX_BYTES = 1_000_000;
const GENERATED = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|go\.sum|[^/]*\.min\.(js|css)|[^/]*\.map)$/;
const RENAME_LIMIT = 2500;

function splitLines(bytes: Uint8Array): string[] | undefined {
  if (bytes.length > MAX_BYTES || bytes.subarray(0, 8000).includes(0)) return undefined;
  const lines = new TextDecoder().decode(bytes).split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

/**
 * Replays the whole history, parents before children, carrying each line's commit forward.
 * A line kept from any parent keeps its origin (the first parent wins).
 */
export async function analyze(gitFiles: GitFiles, onProgress?: (done: number, total: number) => void) {
  const commits = await listCommits(gitFiles);
  const fs = createReadOnlyFs(gitFiles, GITDIR);
  const cache = {};
  const base = { fs, gitdir: GITDIR, cache };
  const readBytes = async (oid: string) => (await git.readBlob({ ...base, oid })).blob;
  const readLines = async (oid: string) => splitLines(await readBytes(oid));

  const trees = new Map<string, Map<string, TreeItem>>();
  async function readTree(oid: string | undefined) {
    if (!oid) return new Map<string, TreeItem>();
    let tree = trees.get(oid);
    if (!tree) {
      const { tree: items } = await git.readTree({ ...base, oid });
      trees.set(oid, (tree = new Map(items.map((i) => [i.path, i]))));
    }
    return tree;
  }

  /** Regular files that differ between two trees: path -> new blob oid, or undefined if gone. */
  async function diffTrees(a: string | undefined, b: string | undefined, prefix: string, out: Map<string, string | undefined>) {
    if (a === b) return;
    const [before, after] = [await readTree(a), await readTree(b)];
    for (const name of new Set([...before.keys(), ...after.keys()])) {
      const p = before.get(name);
      const q = after.get(name);
      if (p?.oid === q?.oid && p?.mode === q?.mode) continue;
      await diffTrees(p?.type === "tree" ? p.oid : undefined, q?.type === "tree" ? q.oid : undefined, `${prefix}${name}/`, out);
      const isFile = (i?: TreeItem) => i?.type === "blob" && i.mode !== "120000";
      if (isFile(q)) out.set(prefix + name, q!.oid);
      else if (isFile(p)) out.set(prefix + name, undefined);
    }
  }

  const index = new Map(commits.map((c, i) => [c.oid, i]));
  const children = commits.map(() => [] as number[]);
  const waiting = commits.map((c) => c.parents.length);
  commits.forEach((c, i) => c.parents.forEach((p) => children[index.get(p)!].push(i)));
  const ready = new Heap<number>((i, j) => commits[i].time - commits[j].time || j - i);
  waiting.forEach((n, i) => n === 0 && ready.push(i));

  const mainline = new Set<number>();
  for (let i: number | undefined = 0; i !== undefined; ) {
    mainline.add(i);
    const parent: string | undefined = commits[i].parents[0];
    i = parent === undefined ? undefined : index.get(parent);
  }

  const cohorts = makeCohorts(commits.map((c) => c.time));
  const live = new Array<number>(cohorts.labels.length).fill(0);
  const series: Point[] = [];
  const born = new Map<number, { time: number; alive: number }>();
  const deaths: [number, number][] = [];
  let clock = 0;

  const snapshots = new Map<number, { tree: string; files: Snapshot }>();
  const unused = children.map((c) => c.length);
  let done = 0;

  for (let current = ready.pop(); current !== undefined; current = ready.pop()) {
    const commit = commits[current];
    const { commit: object } = await git.readCommit({ ...base, oid: commit.oid });
    const parents = commit.parents.map((oid) => index.get(oid)!);
    const first = parents.length ? snapshots.get(parents[0])! : undefined;
    const changes = new Map<string, string | undefined>();
    await diffTrees(first?.tree, object.tree, "", changes);

    const before: Snapshot = new Map();
    for (const path of changes.keys()) {
      const entry = first?.files.get(path);
      if (entry) before.set(path, entry);
    }
    const removed = [...changes].filter(([path, oid]) => !oid && before.has(path)).map(([path]) => before.get(path)!);
    const added = [...changes].filter(([path, oid]) => oid && !before.has(path)).length;
    const after = new Map<string, Entry>();

    for (const [path, oid] of changes) {
      if (!oid) continue;
      const others = parents.slice(1).map((p) => snapshots.get(p)!.files.get(path));
      const same = others.find((e) => e?.oid === oid) ?? (before.has(path) ? undefined : removed.find((e) => e.oid === oid));
      if (same) {
        after.set(path, same);
        continue;
      }
      const lines = GENERATED.test(path) ? undefined : await readLines(oid);
      if (!lines) {
        after.set(path, { oid });
        continue;
      }
      const sources = [before.get(path), ...others].filter((e): e is Entry => !!e?.origins);
      // A new path may be a renamed file: take the removed one sharing the most lines, if at least half.
      if (!before.has(path) && removed.length && added * removed.length <= RENAME_LIMIT) {
        let best: { entry: Entry; shared: number } | undefined;
        for (const entry of removed) {
          if (!entry.origins) continue;
          const old = (await readLines(entry.oid))!;
          const shared = matchLines(old, lines).reduce((n, i) => n + (i >= 0 ? 1 : 0), 0);
          if (shared * 2 >= Math.max(old.length, lines.length) && shared > (best?.shared ?? 0)) best = { entry, shared };
        }
        if (best) sources.unshift(best.entry);
      }
      const origins = new Int32Array(lines.length).fill(-1);
      for (const source of sources) {
        const match = matchLines((await readLines(source.oid))!, lines);
        match.forEach((from, i) => {
          if (from >= 0 && origins[i] < 0) origins[i] = source.origins![from];
        });
      }
      for (let i = 0; i < origins.length; i++) if (origins[i] < 0) origins[i] = current;
      after.set(path, { oid, origins });
    }

    // The first parent's snapshot can be reused in place when nobody else still needs it.
    const files: Snapshot = first ? (unused[parents[0]] === 1 ? first.files : new Map(first.files)) : new Map();
    for (const path of changes.keys()) {
      const entry = after.get(path);
      if (entry) files.set(path, entry);
      else files.delete(path);
    }

    if (mainline.has(current)) {
      clock = Math.max(clock, commit.time);
      const delta = new Map<number, number>();
      const count = (snapshot: Snapshot, sign: number) => {
        for (const e of snapshot.values()) for (const o of e.origins ?? []) delta.set(o, (delta.get(o) ?? 0) + sign);
      };
      count(before, -1);
      count(after, 1);
      for (const [origin, n] of delta) {
        if (!n) continue;
        live[cohorts.of(commits[origin].time)] += n;
        let record = born.get(origin);
        if (!record) born.set(origin, (record = { time: clock, alive: 0 }));
        record.alive += n;
        if (n < 0) deaths.push([clock - record.time, -n]);
      }
      series.push({ time: clock, lines: [...live] });
    }

    for (const p of parents) if (--unused[p] === 0) snapshots.delete(p);
    snapshots.set(current, { tree: object.tree, files });
    for (const child of children[current]) if (--waiting[child] === 0) ready.push(child);
    if (++done % 25 === 0 || done === commits.length) onProgress?.(done, commits.length);
  }

  const head = snapshots.get(0)!.files;
  const counted: Analysis["files"] = [];
  for (const [path, { origins }] of head) {
    if (!origins) continue;
    const perCohort = new Array<number>(cohorts.labels.length).fill(0);
    for (const o of origins) perCohort[cohorts.of(commits[o].time)]++;
    counted.push({ path, lines: origins.length, cohorts: perCohort });
  }
  counted.sort((a, b) => b.lines - a.lines || a.path.localeCompare(b.path));

  const censored = [...born.values()].filter((r) => r.alive > 0).map((r): [number, number] => [clock - r.time, r.alive]);
  const result: Analysis = {
    commits,
    cohorts: cohorts.labels,
    series,
    survival: kaplanMeier(deaths, censored),
    files: counted,
    skippedFiles: head.size - counted.length,
  };

  async function blame(path: string): Promise<FileBlame> {
    const entry = head.get(path);
    if (!entry?.origins) throw new Error(`No line information for ${path}`);
    const lines = (await readLines(entry.oid))!;
    return { path, lines: lines.map((text, i) => ({ text, commit: entry.origins![i] })) };
  }

  return { result, blame };
}
