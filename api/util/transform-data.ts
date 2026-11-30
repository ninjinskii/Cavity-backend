function snakeCase(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1_$2")
    .replace(/[\s-]+/g, "_").toLowerCase();
}

function camelCase(value: string): string {
  return value.replace(/[_\s-]+([a-zA-Z0-9])/g, (_, char: string) => char.toUpperCase());
}

export function toSnakeCase<T>(object: T): T {
  return Object.fromEntries(Object.entries(object as Record<string, unknown>)
    .map(([key, value]) => [snakeCase(key), value])) as T;
}

export function filterIgnoredFields<T>(object: T, ignoredFields: string[] = []): T {
  return Object.fromEntries(Object.entries(object as Record<string, unknown>)
    .filter(([key]) => !ignoredFields.includes(key))) as T;
}

export function toCamelCase<T>(object: T): T {
  return Object.fromEntries(Object.entries(object as Record<string, unknown>)
    .map(([key, value]) => [camelCase(key), value])) as T;
}
