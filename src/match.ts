/** Turns '/admin/*' style patterns into a test. `*` matches any characters, including `/`. */
export function matchesPattern(path: string, pattern: string): boolean {
  const source = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${source}$`).test(path)
}

export function isExcluded(
  path: string,
  exclude: Array<string | ((path: string) => boolean)>,
): boolean {
  return exclude.some((rule) => (typeof rule === 'function' ? rule(path) : matchesPattern(path, rule)))
}
