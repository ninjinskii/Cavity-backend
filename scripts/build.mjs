import { cp, mkdir, rm } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });
await mkdir("dist/api", { recursive: true });
await build({
  entryPoints: ["api/main.ts"],
  outfile: "dist/api/main.js",
  bundle: true,
  packages: "external",
  platform: "node",
  format: "esm",
  target: "node24",
});
await cp("public", "dist/public", { recursive: true });
