import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

import { defineConfig, type Plugin, TerserOptions } from "vite";
import react from "@vitejs/plugin-react";

import packageJson from "./package.json" with { type: "json" };


const { version } = packageJson;


function resolvePackageMetadata(): { applicationVersion: string; homepage: string }
{
  interface RootPackageMetadata
  {
    readonly version: string;
    readonly homepage: string;
    readonly config: { readonly applicationVersion: string; };
  }

  const rootPackagePath = path.resolve(import.meta.dirname, "..", "package.json");
  const rootPackage = JSON.parse(fs.readFileSync(rootPackagePath, "utf8")) as RootPackageMetadata;
  return {
    applicationVersion: rootPackage.config.applicationVersion,
    homepage: rootPackage.homepage
  };
}

const { applicationVersion, homepage: packageHomepage } = resolvePackageMetadata();

function computeWsClientDistFingerprint(): string
{
  const wsClientDistDirectory = path.resolve(import.meta.dirname, "..", "generated", "openapi", "typescript-fetch", "dist");
  const apisDirectory = path.join(wsClientDistDirectory, "apis");
  const candidateFiles =
    [
      path.join(wsClientDistDirectory, "index.js"),
      ...(fs.existsSync(apisDirectory) === true
        ? fs.readdirSync(apisDirectory).sort().map(fileName => path.join(apisDirectory, fileName))
        : [])
    ];
  const hash = crypto.createHash("sha256");
  for (const filePath of candidateFiles)
  {
    if (fs.existsSync(filePath) === true)
    {
      const stats = fs.statSync(filePath);
      hash.update(`${filePath}:${stats.size}:${stats.mtimeMs};`);
    }
  }
  return hash.digest("hex").slice(0, 12);
}

/**
 * Invalidates Vite's optimizeDeps cache automatically whenever the local
 * CommonJS `@picteus/ws-client` build changes without a package version bump.
 */
function wsClientOptimizeDepsInvalidationPlugin(): Plugin
{
  return {
    name: `ws-client-deps-fingerprint:${computeWsClientDistFingerprint()}`
  };
}


/**
 * Patches @researchgate/react-intersection-list's Sentinel component.
 * In React 19, refs are set to null during unmount/update cycles, so
 * this.observer can be null when shouldComponentUpdate is called.
 * The original code lacked a null guard, causing a runtime crash.
 */
function sentinelObserverNullGuardPlugin(): Plugin
{
  return {
    name: "sentinel-observer-null-guard",
    enforce: "pre",
    transform(code)
    {
      if (code.includes("this.observer.externalUnobserve()"))
      {
        return code.replace(
          /this\.observer\.externalUnobserve\(\);[\s\S]*?this\.observer\.observe\(\);/g,
          "if (this.observer) { this.observer.externalUnobserve(); this.observer.observe(); }"
        );
      }
      return null;
    }
  };
}

export default defineConfig(({ mode }) =>
{
  const isProfiling = mode === "profiling";
  return {
    plugins: [ sentinelObserverNullGuardPlugin(), wsClientOptimizeDepsInvalidationPlugin(), react() ],
    resolve: {
      dedupe: [ "react", "react-dom" ],
      tsconfigPaths: true,
      alias: isProfiling === true ? [ { find: "react-dom/client", replacement: "react-dom/profiling" } ] : undefined
    },
    optimizeDeps: {
      include: [ "@picteus/ws-client" ]
    },
    base: "",
    define: {
      "import.meta.env.PACKAGE_VERSION": JSON.stringify(version),
      "import.meta.env.APPLICATION_VERSION": JSON.stringify(applicationVersion),
      "import.meta.env.PACKAGE_HOMEPAGE": JSON.stringify(packageHomepage)
    },
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: `@use "/src/assets/style/variables.scss" as *;`
        }
      }
    },
    build: {
      outDir: "../build/front-end",
      emptyOutDir: true,
      chunkSizeWarningLimit: 700,
      rolldownOptions: {
        onwarn(warning, defaultHandler)
        {
          if (warning.code === "SOURCEMAP_BROKEN")
          {
            return;
          }
          defaultHandler(warning);
        },
        output: {
          codeSplitting: {
            groups: [
              {
                name: "mantine",
                test: /[\\/]node_modules[\\/]@mantine[\\/]/
              },
              {
                name: "highlight",
                test: /[\\/]node_modules[\\/]highlight\.js[\\/]/
              },
              {
                name: "tabler-icons",
                test: /[\\/]node_modules[\\/]@tabler[\\/]icons-react[\\/]/
              },
              {
                name: "rjsf",
                test: /[\\/]node_modules[\\/](@rjsf|@aokiapp)[\\/]/
              },
              {
                name: "react-core",
                test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/
              },
              {
                name: "ws-client",
                test: /(?:[\\/]node_modules[\\/]@picteus[\\/]ws-client|[\\/]generated[\\/]openapi[\\/]typescript-fetch)[\\/]/
              },
              {
                name: "vendor",
                test: /[\\/]node_modules[\\/]/
              }
            ]
          }
        }
      },
      terserOptions: isProfiling === true ? { keep_fnames: true, keep_classnames: true } as TerserOptions : undefined,
      sourcemap: isProfiling === true
    }
  };
});
