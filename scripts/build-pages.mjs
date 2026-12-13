import { copyFile, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { readPublic } from "../static/entries.js";

const project = await realpath(fileURLToPath(new URL("../", import.meta.url)));
const source = join(project, "static");
const output = process.env.LOVE_PAGES_TEST === "1" ? "dist-test" : "dist";
const destination = join(project, output);
const url = process.env.PAGES_SUPABASE_URL?.trim().replace(/\/$/, "") || "";
const key = process.env.PAGES_SUPABASE_PUBLISHABLE_KEY?.trim() || "";
if ((url || key) && (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) ||
    !/^sb_publishable_[a-zA-Z0-9_-]{16,200}$/.test(key))) {
  throw new Error("Provide a Supabase project URL and its browser publishable key together. Never use a secret key.");
}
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
if (dirname(destination) !== project || basename(destination) !== output) throw new Error("Unexpected output directory.");
await rm(destination, { force: true, recursive: true });
await mkdir(destination);
for (const file of ["app.js", "storage.js", "entries.js", "album.js", "photo.js", "notebook.css", "public-content.json", ...media]) {
  await mkdir(dirname(join(destination, file)), { recursive: true });
  await copyFile(join(source, file), join(destination, file));
}
const html = await readFile(join(source, "index.html"), "utf8");
await writeFile(join(destination, "index.html"), url ? html.replace("connect-src 'self'", "connect-src 'self' " + url) : html);
await writeFile(join(destination, "album-config.js"), "export default " + JSON.stringify(url ? { url, key } : null) + ";\n");
const deps = join(project, "node_modules");
await copyFile(join(deps, "heic-to/dist/csp/heic-to.js"), join(destination, "heic.js"));
await copyFile(join(deps, "heic-to/LICENSE"), join(destination, "heic-license.txt"));
if (url) {
  const sdk = join(deps, "@supabase/supabase-js");
  const code = await readFile(join(sdk, "dist/umd/supabase.js"), "utf8");
  await writeFile(join(destination, "supabase.js"), code + "\nexport const createClient = supabase.createClient;\n");
  await copyFile(join(sdk, "LICENSE"), join(destination, "supabase-license.txt"));
}
const css = await readFile(join(project, "src", "app", "site.css"), "utf8");
await writeFile(join(destination, "site.css"), css.replace('url("/moon-clouds.webp")', 'url("./moon-clouds.webp")'));
for (const file of ["moon.png", "moon-clouds.webp"]) await copyFile(join(project, "public", file), join(destination, file));
await writeFile(join(destination, ".nojekyll"), "");
console.log("GitHub Pages files are ready in " + output + "/.");
