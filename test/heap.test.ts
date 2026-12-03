import { expect, it } from "vitest";
import { Heap } from "../src/git/heap.ts";

it("pops in sorted order", () => {
  const values = Array.from({ length: 500 }, (_, i) => (i * 7919) % 211);
  const heap = new Heap<number>((a, b) => a - b);
  values.forEach((v) => heap.push(v));
  const out: number[] = [];
  for (let v = heap.pop(); v !== undefined; v = heap.pop()) out.push(v);
  expect(out).toEqual([...values].sort((a, b) => a - b));
});
