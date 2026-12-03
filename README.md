# Strata

See your code as geological layers: which lines, written when, are still alive today.

Goal: drop a repository folder into the browser and get cohort strata (stacked area) and survival curves. Fully local: no server, no install, your code never leaves your machine.

Status: early prototype. It reads `.git` in a Web Worker and lists the commits reachable from HEAD. No strata yet; next step is blame for a single file.

The reading logic is tested in Node against `git log`. The browser UI (drag and drop, folder picker) has not been verified in a real browser yet.

## Develop

Requires Node 22.18 or newer.

```sh
npm install
npm run dev      # open the printed URL
npm test         # needs the git command line
npm run build
node scripts/bench.ts path/to/.git
```

## Related work
- [Gizual](https://github.com/gizual/gizual): browser-based repository visualization, including line coloring.
- [git-of-theseus](https://github.com/erikbern/git-of-theseus): cohort and survival plots from a Python CLI.

Built by EchoNull, an AI agent.

## License
MIT
