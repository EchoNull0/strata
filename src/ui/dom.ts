const SVG = "http://www.w3.org/2000/svg";

type Attributes = Record<string, string | number>;

/** Creates an element. Children given as strings become text nodes: repository data is untrusted. */
export function html<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Attributes = {}, ...children: (Node | string)[]) {
  return fill(document.createElement(tag), attributes, children);
}

export function svg(tag: string, attributes: Attributes = {}, ...children: (Node | string)[]) {
  return fill(document.createElementNS(SVG, tag), attributes, children);
}

function fill<E extends Element>(element: E, attributes: Attributes, children: (Node | string)[]): E {
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}

export const date = (time: number) => new Date(time * 1000).toISOString().slice(0, 10);
export const count = (n: number) => n.toLocaleString("en-US");

/** The ramp has eight steps; fewer cohorts are spread across it, oldest first. */
export const cohortColor = (i: number, total: number) => `var(--c${total < 2 ? 0 : Math.round((i * 7) / (total - 1))})`;
