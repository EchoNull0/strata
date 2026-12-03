// Compares our line origins at HEAD with `git blame`. Usage: node scripts/verify.ts <repo> [max files]
import "../src/buffer.ts";
import { join } from "node:path";
import { analyze } from "../src/analysis/history.ts";
import { gitBlame, loadGitDir } from "../test/helpers.ts";

const repo = process.argv[2];
const limit = Number(process.argv[3] ?? 200);
const start = performance.now();
const { result, blame } = await analyze(loadGitDir(join(repo, ".git")));
const ms = Math.round(performance.now() - start);
const step = Math.max(1, Math.ceil(result.files.length / limit));
let lines = 0;
let same = 0;
let checked = 0;
let lengthMismatch = 0;
for (let i = 0; i < result.files.length; i += step) {
  const { path } = result.files[i];
  const ours = (await blame(path)).lines.map((l) => result.commits[l.commit].oid);
  const theirs = gitBlame(repo, path);
  checked++;
  if (ours.length !== theirs.length) lengthMismatch++;
  lines += theirs.length;
  same += theirs.filter((oid, n) => ours[n] === oid).length;
}
const total = result.files.reduce((n, f) => n + f.lines, 0);
console.log(`${result.commits.length} commits, ${result.files.length} files, ${total} lines, ${result.skippedFiles} skipped; analysed in ${ms} ms, rss ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
console.log(`git blame agreement: ${((100 * same) / lines).toFixed(2)}% of ${lines} lines in ${checked} files (line count mismatches: ${lengthMismatch})`);
const half = result.survival.find((s) => s.alive <= 0.5);
console.log(`cohorts: ${result.cohorts.join(", ")}; half-life: ${half ? Math.round(half.age / 86400) + " days" : "not reached"}`);
