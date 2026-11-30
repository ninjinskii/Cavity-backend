import assert from "node:assert/strict";
export function assertEquals(actual: unknown, expected: unknown): void { assert.deepStrictEqual(actual, expected); }
export async function assertRejects(
  block: () => Promise<unknown>,
  errorType?: new (...args: any[]) => Error,
  message?: string,
): Promise<void> {
  await assert.rejects(block, (error: unknown) => {
    if (errorType) assert.ok(error instanceof errorType);
    if (message) assert.match((error as Error).message, new RegExp(message));
    return true;
  });
}
