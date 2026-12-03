import type { Analysis, FileBlame } from "../analysis/history.ts";
import { strataChart, survivalChart } from "./charts.ts";
import { cohortColor, count, date, html } from "./dom.ts";
import { makeCohorts } from "../analysis/cohorts.ts";

const FILES_SHOWN = 100;
const COMMITS_SHOWN = 500;
const LINES_SHOWN = 5000;

const swatch = (i: number, total: number) => html("span", { class: "swatch", style: `background:${cohortColor(i, total)}` });

export function report(a: Analysis, openFile: (path: string) => void): Node[] {
  const total = a.files.reduce((n, f) => n + f.lines, 0);
  const half = a.survival.find((s) => s.alive <= 0.5);
  const tile = (label: string, value: string) => html("div", { class: "tile" }, html("small", {}, label), html("strong", {}, value));
  const now = a.series.at(-1)!.lines;

  const legend = html("ul", { class: "legend" }, ...a.cohorts.map((name, i) => html("li", {}, swatch(i, a.cohorts.length), name)));
  const table = html(
    "table",
    {},
    html("tr", {}, html("th", {}, "Written in"), html("th", {}, "Lines alive today"), html("th", {}, "Share")),
    ...a.cohorts.map((name, i) =>
      html("tr", {}, html("td", {}, name), html("td", {}, count(now[i])), html("td", {}, `${((100 * now[i]) / (total || 1)).toFixed(1)}%`)),
    ),
  );

  const files = a.files.slice(0, FILES_SHOWN).map((f) => {
    const button = html("button", { type: "button" }, f.path);
    button.addEventListener("click", () => openFile(f.path));
    const bar = html(
      "span",
      { class: "bar", style: `width:${(100 * f.lines) / a.files[0].lines}%` },
      ...f.cohorts.map((n, i) => html("span", { style: `flex:${n};background:${cohortColor(i, a.cohorts.length)}`, title: `${a.cohorts[i]}: ${count(n)}` })).filter((_, i) => f.cohorts[i]),
    );
    return html("tr", {}, html("td", {}, button), html("td", {}, count(f.lines)), html("td", { class: "wide" }, bar));
  });

  const commits = html(
    "ol",
    { id: "commits" },
    ...a.commits.slice(0, COMMITS_SHOWN).map((c) => html("li", {}, `${c.oid.slice(0, 7)}  ${date(c.time)}  ${c.author}  ${c.summary}`)),
  );

  return [
    html(
      "div",
      { class: "tiles" },
      tile("Lines alive", count(total)),
      tile("Commits", count(a.commits.length)),
      tile("Line half-life", half ? `${count(Math.round(half.age / 86400))} days` : "not reached"),
    ),
    html("h2", {}, "Strata"),
    legend,
    strataChart(a),
    html("details", {}, html("summary", {}, "As a table"), table),
    html("h2", {}, "Survival of a line"),
    survivalChart(a),
    html("h2", {}, "Files"),
    html("p", {}, `Largest ${Math.min(FILES_SHOWN, a.files.length)} of ${count(a.files.length)} counted files. Binary, generated and very large files are skipped (${count(a.skippedFiles)}).`),
    html("table", { class: "files" }, ...files),
    html("div", { id: "blame" }),
    html("details", {}, html("summary", {}, a.commits.length > COMMITS_SHOWN ? `Newest ${COMMITS_SHOWN} commits` : "Commits"), commits),
  ];
}

export function blameView(a: Analysis, { path, lines }: FileBlame): Node[] {
  const cohorts = makeCohorts(a.commits.map((c) => c.time));
  const rows = lines.slice(0, LINES_SHOWN).map((line) => {
    const c = a.commits[line.commit];
    const color = cohortColor(cohorts.of(c.time), a.cohorts.length);
    return html(
      "div",
      { class: "line", style: `border-color:${color}`, title: `${c.oid.slice(0, 7)} ${date(c.time)} ${c.author}: ${c.summary}` },
      html("span", {}, date(c.time)),
      html("code", {}, line.text),
    );
  });
  const note = lines.length > LINES_SHOWN ? ` (first ${count(LINES_SHOWN)} of ${count(lines.length)} lines)` : "";
  return [html("h3", {}, path + note), html("div", { class: "source" }, ...rows)];
}
