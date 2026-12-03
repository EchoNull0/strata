import { describe, expect, it } from "vitest";
import { matchLines } from "../src/analysis/diff.ts";
import { kaplanMeier } from "../src/analysis/survival.ts";

function lcsLength(a: string[], b: string[]) {
  const row = new Array(b.length + 1).fill(0);
  for (const x of a) {
    let diagonal = 0;
    for (let j = 1; j <= b.length; j++) {
      const up = row[j];
      row[j] = x === b[j - 1] ? diagonal + 1 : Math.max(up, row[j - 1]);
      diagonal = up;
    }
  }
  return row[b.length];
}

describe("matchLines", () => {
  it("finds a longest common subsequence on random inputs", () => {
    let seed = 1;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 2000; round++) {
      const make = () => Array.from({ length: random(30) }, () => "abcde"[random(2 + (round % 4))]);
      const a = make();
      const b = make();
      const kept = [...matchLines(a, b)].map((from, i) => [from, i]).filter(([from]) => from >= 0);
      kept.forEach(([from, i], n) => {
        expect(a[from]).toBe(b[i]);
        if (n) expect(from).toBeGreaterThan(kept[n - 1][0]);
      });
      expect(kept.length).toBe(lcsLength(a, b));
    }
  });
});

describe("kaplanMeier", () => {
  it("accounts for censored lines", () => {
    // 10 lines: 5 die at age 1, 3 are only observed until age 2, 1 of the last 2 dies at age 3.
    const steps = kaplanMeier([[1, 5], [3, 1]], [[2, 3], [4, 1]]);
    expect(steps.map((s) => [s.age, s.alive])).toEqual([[0, 1], [1, 0.5], [3, 0.25], [4, 0.25]]);
  });
});
