export interface Cohorts {
  labels: string[];
  of(time: number): number;
}

const MAX_COHORTS = 8;

/** Groups commit times into at most eight consecutive periods; the oldest ones are merged if needed. */
export function makeCohorts(times: number[]): Cohorts {
  let min = Infinity;
  let max = -Infinity;
  for (const t of times) {
    min = Math.min(min, t);
    max = Math.max(max, t);
  }
  const days = (max - min) / 86400;
  const iso = (t: number) => new Date(t * 1000).toISOString();
  const key: (t: number) => string =
    days > 365 * 3
      ? (t) => iso(t).slice(0, 4)
      : days > 240
        ? (t) => `${iso(t).slice(0, 4)} Q${Math.floor(new Date(t * 1000).getUTCMonth() / 3) + 1}`
        : days > 45
          ? (t) => iso(t).slice(0, 7)
          : (t) => iso(t).slice(0, 10);
  const all = [...new Set([...times].sort((a, b) => a - b).map(key))];
  const merged = Math.max(0, all.length - MAX_COHORTS);
  const labels = merged ? [`≤ ${all[merged]}`, ...all.slice(merged + 1)] : all;
  const index = new Map(all.map((k, i) => [k, Math.max(0, i - merged)]));
  return { labels, of: (t) => index.get(key(t))! };
}
