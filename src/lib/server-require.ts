import { createRequire } from "node:module";
import path from "node:path";

const globalForRequire = globalThis as typeof globalThis & {
  __frameflowRequire?: NodeRequire;
};

function getProjectRequire(): NodeRequire {
  if (!globalForRequire.__frameflowRequire) {
    globalForRequire.__frameflowRequire = createRequire(
      path.join(process.cwd(), "package.json")
    );
  }
  return globalForRequire.__frameflowRequire;
}

/**
 * Loads a Node.js server package at runtime relative to the project root,
 * avoiding Turbopack external symlink/junction creation on exFAT volumes.
 */
export function loadServerPackage<T>(packageName: string): T {
  const req = getProjectRequire();
  return req(/* turbopackIgnore: true */ packageName) as T;
}
