import { copyFile, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { readPublic } from "../static/entries.js";

const project = await realpath(fileURLToPath(new URL("../", import.meta.url)));
const source = join(project, "static");
const destination = join(project, "dist");
const manifest = JSON.parse(await readFile(join(source, "public-content.json"), "utf8"));
const validated = readPublic(manifest);

const media = new Set();
for (const [index, entry] of manifest.entries.entries()) {
  if (!entry.media) continue;
  const asset = validated.entries[index].media;
  if (!asset) throw new Error("Invalid public media path for " + entry.id);
  const path = resolve(source, asset.path);
  const resolved = await realpath(path);
  if (relative(source, resolved).startsWith(".." + sep) || !relative(source, resolved).startsWith("public-media" + sep)) {
    throw new Error("Public media must be located in static/public-media.");
  }
  media.add(asset.path);
}
if (dirname(destination) !== project || basename(destination) !== "dist") throw new Error("Unexpected output directory.");
await rm(destination, { force: true, recursive: true });
await mkdir(destination);
for (const file of ["index.html", "app.js", "storage.js", "entries.js", "notebook.css", "public-content.json", ...media]) {
  await mkdir(dirname(join(destination, file)), { recursive: true });
  await copyFile(join(source, file), join(destination, file));
}
const css = await readFile(join(project, "src", "app", "site.css"), "utf8");
await writeFile(join(destination, "site.css"), css.replace('url("/moon-clouds.webp")', 'url("./moon-clouds.webp")'));
for (const file of ["moon.png", "moon-clouds.webp"]) await copyFile(join(project, "public", file), join(destination, file));
await writeFile(join(destination, ".nojekyll"), "");
console.log("GitHub Pages files are ready in dist/.");
