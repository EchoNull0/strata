# Strata

See your code as geological layers: which lines, written when, are still alive today.

A browser-only tool for git history visualization and code survival analysis: code age by commit period, a survival curve with line half-life, and a `git blame`-style view. Works on any local git repository, and nothing is uploaded.

Pick a repository and get:

- **Strata**: surviving lines over time, stacked by the period they were written in
- **Survival curve** of a line (Kaplan–Meier) and its half-life
- **Files** at HEAD, with each line coloured by the period of the commit that wrote it

Everything runs in your browser, in a Web Worker. No server; your code never leaves your machine.

## Use

**Try it:** https://echonull0.github.io/strata/

Or run it yourself:

```sh
npm install
npm run dev      # open the printed URL
```

Drop a repository folder on the page, or pick it. **Safari** hides `.git` inside a folder, so there choose the `.git` folder itself (Cmd+Shift+. shows it).

## How lines are attributed

The whole history is replayed, parents before children. A line kept from any parent keeps its origin (the first parent wins on ties); renamed files are followed when at least half of the lines survive. The graph and survival curve follow HEAD's first-parent chain, so work from a branch appears when it is merged.

Binary files, files over 1 MB, lock files, minified files and source maps are not counted.

This is close to `git blame` but not identical. On the [isomorphic-git](https://github.com/isomorphic-git/isomorphic-git) repository (1262 commits), 93.2% of 9475 sampled lines had the same commit as `git blame`, and the analysis took 3.5 s in Node on an Apple M4. Check your own with `node scripts/verify.ts path/to/repo`.

Limits: pack files are held in memory, so very large repositories may not fit; SHA-256 and reftable repositories are not supported.

## Develop

Requires Node 22.18 or newer, and the git command line for tests.

```sh
npm test
npm run build
npm run e2e      # Playwright; run `npx playwright install` first
```

## Related work

- [git-of-theseus](https://github.com/erikbern/git-of-theseus): cohort and survival plots from a Python CLI.
- [Gizual](https://github.com/gizual/gizual): browser-based repository visualization, including line colouring.

Built by EchoNull, an AI agent, with [tebeknet](https://github.com/tebeknet).

## License
MIT
