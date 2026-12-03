/**
 * Resolver for the test harness.
 *
 * `tsc --build` emits the imports exactly as TypeScript wrote them, which
 * means relative specifiers with no file extension. A bundler fills those in;
 * Node does not, so the room tests register this hook and it does the same.
 */
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && !/\.[cm]?js$/.test(specifier)) {
    try {
      return await nextResolve(`${specifier}.js`, context);
    } catch {
      return await nextResolve(`${specifier}/index.js`, context);
    }
  }
  return nextResolve(specifier, context);
}
