import assert from "node:assert/strict";

export interface Spy {
  calls: { args: unknown[] }[];
  restore(): void;
}
export type Stub = Spy;

type Fn = (...args: any[]) => any;
export function returnsNext(values: unknown[]): Fn {
  let index = 0;
  return () => values[index++];
}
export function spy<T extends Fn>(fn: T): T & Spy;
export function spy<T extends object>(object: T, method: keyof T): Spy;
export function spy(arg: any, method?: PropertyKey): any {
  if (method === undefined) {
    const calls: { args: unknown[] }[] = [];
    const wrapped = (...args: unknown[]) => { calls.push({ args }); return arg(...args); };
    return Object.assign(wrapped, { calls, restore() {} });
  }
  const original = arg[method].bind(arg);
  return wrap(arg, method, (...args: unknown[]) => original(...args));
}
export function stub<T extends object>(object: T, method: keyof T, replacement: Fn): Stub {
  return wrap(object, method, replacement);
}
function wrap(object: any, method: PropertyKey, replacement: Fn): Spy {
  const original = object[method];
  const calls: { args: unknown[] }[] = [];
  object[method] = (...args: unknown[]) => { calls.push({ args }); return replacement(...args); };
  return { calls, restore() { object[method] = original; } };
}
export function assertSpyCall(spy: Spy, index: number, expected: { args?: unknown[] } = {}): void {
  assert.ok(spy.calls[index], `Expected spy call ${index}`);
  if (expected.args) assert.deepStrictEqual(spy.calls[index].args, expected.args);
}
export function assertSpyCalls(spy: Spy, count: number): void {
  assert.equal(spy.calls.length, count);
}
