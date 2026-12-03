export interface Step {
  /** Line age in seconds. */
  age: number;
  /** Estimated share of lines still alive at that age, 0..1. */
  alive: number;
}

/** Kaplan–Meier estimate from lines that died and lines still alive (censored) at given ages. */
export function kaplanMeier(deaths: [age: number, lines: number][], censored: [age: number, lines: number][]): Step[] {
  const events = [
    ...deaths.map(([age, n]) => ({ age, died: n, left: 0 })),
    ...censored.map(([age, n]) => ({ age, died: 0, left: n })),
  ].sort((p, q) => p.age - q.age);
  let atRisk = events.reduce((sum, e) => sum + e.died + e.left, 0);
  let alive = 1;
  const steps: Step[] = [{ age: 0, alive: 1 }];
  for (let i = 0; i < events.length; ) {
    const age = events[i].age;
    let died = 0;
    let gone = 0;
    for (; i < events.length && events[i].age === age; i++) {
      died += events[i].died;
      gone += events[i].died + events[i].left;
    }
    if (died) alive *= 1 - died / atRisk;
    atRisk -= gone;
    if (died || i === events.length) steps.push({ age, alive });
  }
  return steps;
}
