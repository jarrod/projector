// Builds dist/: bundles the browser runtime and CSS, compiles the library, prints sizes. Run from the package root.

import { execSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const bundle = async (mode: string) =>
  (
    await build({
      entryPoints: [`src/client/entry-${mode}.ts`],
      define: { __VERSION__: JSON.stringify(version) },
      bundle: true,
      minify: true,
      format: "iife",
      write: false,
      target: "es2022",
    })
  ).outputFiles[0].text.trim();
const RUNTIME = await bundle("mcp"),
  WEB = await bundle("web");
const css = async (f: string) =>
  (
    await build({ entryPoints: [f], bundle: true, minify: true, write: false, loader: { ".css": "css" } })
  ).outputFiles[0].text.trim();
const TOKENS = await css("src/ui/tokens.css"),
  KIT = await css("src/ui/kit.css"),
  CSS = TOKENS + KIT;
const THEMES = Object.fromEntries(
  await Promise.all(
    readdirSync("src/ui/themes")
      .filter((f) => f.endsWith(".css"))
      .map(async (f) => [f.slice(0, -4), await css(`src/ui/themes/${f}`)]),
  ),
);
for (const [n, s] of [
  ["runtime", RUNTIME],
  ["web", WEB],
])
  if (/<\/script/i.test(s)) throw new Error(n + " contains </script");

execSync("node_modules/.bin/tsc -p tsconfig.json", { stdio: "inherit" });
execSync("node_modules/.bin/tsc -p tsconfig.client.json", { stdio: "inherit" });
mkdirSync("dist", { recursive: true });
writeFileSync(
  "dist/assets.js",
  `export const RUNTIME = ${JSON.stringify(RUNTIME)};\nexport const WEB = ${JSON.stringify(WEB)};\nexport const CSS = ${JSON.stringify(CSS)};\nexport const TOKENS = ${JSON.stringify(TOKENS)};\nexport const KIT = ${JSON.stringify(KIT)};\nexport const THEMES = ${JSON.stringify(THEMES)};\n`,
);
writeFileSync("dist/assets.d.ts", readFileSync("src/assets.d.ts"));

const server = (
  await build({
    entryPoints: ["dist/index.js"],
    bundle: true,
    minify: true,
    format: "esm",
    platform: "node",
    write: false,
    external: ["zod", "@modelcontextprotocol/*", "node:*", "./assets.js"],
    plugins: [
      {
        name: "x",
        setup(b) {
          b.onResolve({ filter: /assets\.js$/ }, (a) => ({ path: a.path, external: true }));
        },
      },
    ],
  })
).outputFiles[0].text;

const gz = (s: string) => gzipSync(s, { level: 9 }).length;
const sizes: Record<string, string> = {
  "browser runtime, MCP host": RUNTIME,
  "browser runtime, web": WEB,
  "kit CSS (tokens + kit)": CSS,
  "server library (never sent to browser)": server,
};
console.log("\nsize (min+gzip)                     bytes");
for (const [k, s] of Object.entries(sizes)) console.log(`${k.padEnd(36)} ${String(gz(s)).padStart(6)}`);
