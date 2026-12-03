/**
 * Line matching with Myers' O(ND) algorithm, linear-space variant.
 * Returns, for every line of `b`, the index of the line of `a` it was kept from, or -1.
 */
export function matchLines(a: readonly string[], b: readonly string[]): Int32Array {
  const ids = new Map<string, number>();
  const intern = (lines: readonly string[]) =>
    Int32Array.from(lines, (line) => {
      let id = ids.get(line);
      if (id === undefined) ids.set(line, (id = ids.size));
      return id;
    });
  const x = intern(a);
  const y = intern(b);
  const match = new Int32Array(b.length).fill(-1);
  const stack = [[0, x.length, 0, y.length]];
  while (stack.length) {
    let [a0, a1, b0, b1] = stack.pop()!;
    while (a0 < a1 && b0 < b1 && x[a0] === y[b0]) match[b0++] = a0++;
    while (a0 < a1 && b0 < b1 && x[a1 - 1] === y[b1 - 1]) match[--b1] = --a1;
    if (a0 === a1 || b0 === b1) continue;
    const split = bisect(x.subarray(a0, a1), y.subarray(b0, b1));
    if (!split) continue;
    stack.push([a0, a0 + split[0], b0, b0 + split[1]], [a0 + split[0], a1, b0 + split[1], b1]);
  }
  return match;
}

/** Beyond this edit distance a region is treated as entirely rewritten. */
const MAX_D = 4000;

/** A point on an optimal edit path, found by searching from both ends at once. */
function bisect(a: Int32Array, b: Int32Array): [number, number] | undefined {
  const n = a.length;
  const m = b.length;
  const max = Math.min(Math.ceil((n + m) / 2), MAX_D);
  const size = 2 * max + 2;
  const forward = new Int32Array(size).fill(-1);
  const backward = new Int32Array(size).fill(-1);
  forward[max + 1] = 0;
  backward[max + 1] = 0;
  const delta = n - m;
  const odd = delta % 2 !== 0;
  for (let d = 0; d < max; d++) {
    for (const [own, other, reverse] of [
      [forward, backward, false],
      [backward, forward, true],
    ] as const) {
      for (let k = -d; k <= d; k += 2) {
        const i = max + k;
        let px = k === -d || (k !== d && own[i - 1] < own[i + 1]) ? own[i + 1] : own[i - 1] + 1;
        let py = px - k;
        while (px < n && py < m && (reverse ? a[n - px - 1] === b[m - py - 1] : a[px] === b[py])) {
          px++;
          py++;
        }
        own[i] = px;
        if (px > n || py > m || odd === reverse) continue;
        const j = max + delta - k;
        if (j >= 0 && j < size && other[j] !== -1 && px + other[j] >= n) {
          const point: [number, number] = reverse ? [n - px, m - py] : [px, py];
          // A split at a corner would not shrink the problem.
          if ((point[0] === 0 && point[1] === 0) || (point[0] === n && point[1] === m)) return undefined;
          return point;
        }
      }
    }
  }
  return undefined;
}
