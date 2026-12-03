// Usage: node scripts/bench.ts <path/to/.git>
import "../src/buffer.ts";
import { listCommits } from "../src/git/log.ts";
import { loadGitDir } from "../test/helpers.ts";

const files = loadGitDir(process.argv[2].replace(/\/$/, ""));
const bytes = [...files.values()].reduce((sum, f) => sum + f.size, 0);
const start = performance.now();
const commits = await listCommits(files);
console.log(
  `${commits.length} commits, .git ${(bytes / 1e6).toFixed(1)} MB, ${Math.round(performance.now() - start)} ms, ` +
    `rss ${Math.round(process.memoryUsage().rss / 1e6)} MB`,
);
