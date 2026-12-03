import type { Analysis } from "../analysis/history.ts";
import { cohortColor, count, date, html, svg } from "./dom.ts";

const W = 900;
const H = 320;
const LEFT = 60;
const BOTTOM = 24;
const TOP = 8;
const RIGHT = 12;
const MAX_POINTS = 600;

function niceCeil(value: number) {
  const unit = 10 ** Math.floor(Math.log10(value || 1));
  return [1, 2, 4, 5, 10].map((m) => m * unit).find((v) => v >= value)!;
}

interface Frame {
  label: string;
  xMax: number;
  xMin: number;
  /** Last labelled x value; defaults to xMax. */
  xLast?: number;
  yMax: number;
  xText: (x: number) => string;
  yText: (y: number) => string;
  marks: (x: (v: number) => number, y: (v: number) => number) => SVGElement[];
  /** Tooltip lines for the data nearest to x. */
  describe: (x: number) => { at: number; text: string[] };
}

function chart({ label, xMin, xMax, xLast = xMax, yMax, xText, yText, marks, describe }: Frame) {
  const x = (v: number) => LEFT + ((v - xMin) / (xMax - xMin || 1)) * (W - LEFT - RIGHT);
  const y = (v: number) => H - BOTTOM - (v / yMax) * (H - BOTTOM - TOP);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label });
  for (let i = 0; i <= 4; i++) {
    const v = (yMax * i) / 4;
    root.append(
      svg("line", { class: "grid", x1: LEFT, x2: W - RIGHT, y1: y(v), y2: y(v) }),
      svg("text", { x: LEFT - 6, y: y(v) + 4, "text-anchor": "end" }, yText(v)),
    );
  }
  for (let i = 0; i <= 4; i++) {
    const v = xMin + ((xLast - xMin) * i) / 4;
    const anchor = i === 0 ? "start" : i === 4 ? "end" : "middle";
    root.append(svg("text", { x: x(v), y: H - 6, "text-anchor": anchor }, xText(v)));
  }
  root.append(...marks(x, y));
  const cross = svg("line", { class: "cross", y1: TOP, y2: H - BOTTOM, visibility: "hidden" });
  root.append(cross);
  const tip = html("div", { class: "tip", hidden: "" });
  const box = html("div", { class: "chart" });
  box.append(root, tip);
  root.addEventListener("pointermove", (event) => {
    const bounds = root.getBoundingClientRect();
    const px = ((event.clientX - bounds.left) / bounds.width) * W;
    const value = xMin + (Math.min(1, Math.max(0, (px - LEFT) / (W - LEFT - RIGHT)))) * (xMax - xMin);
    const { at, text } = describe(value);
    cross.setAttribute("x1", String(x(at)));
    cross.setAttribute("x2", String(x(at)));
    cross.setAttribute("visibility", "visible");
    tip.replaceChildren(...text.map((line) => html("div", {}, line)));
    tip.hidden = false;
    const left = (x(at) / W) * bounds.width;
    tip.style.left = left > bounds.width / 2 ? `${left - tip.offsetWidth - 8}px` : `${left + 8}px`;
  });
  root.addEventListener("pointerleave", () => {
    tip.hidden = true;
    cross.setAttribute("visibility", "hidden");
  });
  return box;
}

/** Last item whose key is <= value (items sorted by key). */
function latest<T>(items: T[], key: (item: T) => number, value: number): T {
  let low = 0;
  let high = items.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (key(items[mid]) <= value) low = mid;
    else high = mid - 1;
  }
  return items[low];
}

export function strataChart({ series, cohorts }: Analysis) {
  const step = Math.max(1, Math.ceil(series.length / MAX_POINTS));
  const points = series.filter((_, i) => i % step === 0 || i === series.length - 1);
  const total = (lines: number[]) => lines.reduce((a, b) => a + b, 0);
  const yMax = niceCeil(points.reduce((m, p) => Math.max(m, total(p.lines)), 1));
  const xMin = points[0].time;
  const xLast = Math.max(points.at(-1)!.time, xMin + 1);
  // Leave room after the newest commit, or the state at HEAD would have no width.
  const xMax = xLast + (xLast - xMin) * 0.06;
  return chart({
    label: "Surviving lines over time, stacked by the period they were written in",
    xMin,
    xMax,
    xLast,
    yMax,
    xText: date,
    yText: (v) => count(Math.round(v)),
    marks: (x, y) => {
      const floor = points.map(() => 0);
      return cohorts.map((name, c) => {
        // Counts change only at commits, so edges are steps.
        const edge = (values: number[]) =>
          points.flatMap((p, i) => {
            const end = i + 1 < points.length ? points[i + 1].time : xMax;
            return [`${x(p.time)},${y(values[i])}`, `${x(end)},${y(values[i])}`];
          });
        const bottom = edge(floor);
        points.forEach((p, i) => (floor[i] += p.lines[c]));
        const path = `M${edge(floor).join("L")}L${bottom.reverse().join("L")}Z`;
        return svg("path", { class: "layer", d: path, style: `fill:${cohortColor(c, cohorts.length)}` }, svg("title", {}, name));
      });
    },
    describe: (value) => {
      const p = latest(points, (q) => q.time, value);
      const rows = cohorts.map((name, c) => `${name}: ${count(p.lines[c])}`).filter((_, c) => p.lines[c]);
      return { at: value, text: [`${date(p.time)} · ${count(total(p.lines))} lines`, ...rows.reverse()] };
    },
  });
}

export function survivalChart({ survival }: Analysis) {
  const days = survival.map((s) => ({ day: s.age / 86400, alive: s.alive }));
  const xMax = Math.max(days.at(-1)!.day, 1);
  const percent = (v: number) => `${Math.round(v * 100)}%`;
  return chart({
    label: "Estimated share of lines still alive, by age",
    xMin: 0,
    xMax,
    yMax: 1,
    xText: (v) => `${Math.round(v)} d`,
    yText: percent,
    marks: (x, y) => {
      let d = `M${x(0)},${y(1)}`;
      for (const s of days) d += `H${x(s.day)}V${y(s.alive)}`;
      return [svg("path", { class: "curve", d })];
    },
    describe: (value) => ({
      at: value,
      text: [`age ${Math.round(value)} days`, `${percent(latest(days, (s) => s.day, value).alive)} still alive`],
    }),
  });
}
