import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

function collectPackageTracingGlobs(rootPackages: string[]): string[] {
  const visited = new Set<string>();
  const queue = [...rootPackages];
  const nodeModulesDir = path.join(process.cwd(), "node_modules");

  while (queue.length > 0) {
    const pkgName = queue.shift();
    if (!pkgName || visited.has(pkgName)) continue;

    const pkgDir = path.join(nodeModulesDir, ...pkgName.split("/"));
    const pkgJsonPath = path.join(pkgDir, "package.json");
    if (!fs.existsSync(pkgJsonPath)) continue;

    visited.add(pkgName);

    try {
      const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as {
        dependencies?: Record<string, string>;
        optionalDependencies?: Record<string, string>;
      };

      const deps = {
        ...(pkgJson.dependencies ?? {}),
        ...(pkgJson.optionalDependencies ?? {}),
      };

      for (const depName of Object.keys(deps)) {
        if (!visited.has(depName)) {
          queue.push(depName);
        }
      }
    } catch {
      // Ignore unreadable package.json
    }
  }

  return Array.from(visited).map((pkg) => `./node_modules/${pkg}/**/*`);
}

const serverRuntimeGlobs = collectPackageTracingGlobs(["mongoose", "sharp"]);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  outputFileTracingIncludes: {
    "/api/**/*": serverRuntimeGlobs,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
