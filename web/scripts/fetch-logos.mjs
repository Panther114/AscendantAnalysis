// Fetches Artificial Analysis's own creator logo for every lab in public/data/labs.json that has no
// entry in src/lib/logos.json, writes it to public/logos/<lab>.<ext> and records the entry.
//   node scripts/fetch-logos.mjs
// Only https://artificialanalysis.ai/img/logos/* is fetched, and only plain images are kept
// (an SVG containing script or event handlers is refused). Labs that already have an entry, e.g. a
// hand-picked brand mark, are never overwritten.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = join(root, "src/lib/logos.json");
const labs = JSON.parse(readFileSync(join(root, "public/data/labs.json"), "utf8"));
const rawManifest = readFileSync(manifestPath, "utf8");
const manifest = JSON.parse(rawManifest);
// Keep the file's own indentation and line endings so the diff shows only the new entries.
const CR = String.fromCharCode(13);
const LF = String.fromCharCode(10);
const eol = rawManifest.includes(CR + LF) ? CR + LF : LF;
const indent = rawManifest.match(/\n( +)"/)?.[1].length ?? 2;

const EXT = { "image/svg+xml": "svg", "image/png": "png", "image/webp": "webp" };
const UNSAFE = /<script|\son\w+\s*=|javascript:/i;
let added = 0;

for (const [lab, meta] of Object.entries(labs)) {
  if (manifest[lab]) continue;
  if (!meta.logo?.startsWith("/img/logos/")) {
    console.warn(`skip ${lab}: no Artificial Analysis logo path (${meta.logo})`);
    continue;
  }
  const res = await fetch(`https://artificialanalysis.ai${meta.logo}`);
  const type = (res.headers.get("content-type") ?? "").split(";")[0];
  if (!res.ok || !EXT[type]) {
    console.warn(`skip ${lab}: ${res.status} ${type}`);
    continue;
  }
  const body = Buffer.from(await res.arrayBuffer());
  if (type === "image/svg+xml" && UNSAFE.test(body.toString("utf8"))) {
    console.warn(`skip ${lab}: SVG contains script or event handlers`);
    continue;
  }
  const file = `${lab}.${EXT[type]}`;
  writeFileSync(join(root, "public/logos", file), body);
  manifest[lab] = { file, source: "artificialanalysis" };
  added++;
  console.log(`added ${lab} -> ${file} (${body.length} bytes)`);
}

const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
writeFileSync(manifestPath, JSON.stringify(sorted, null, indent).split(LF).join(eol) + eol);
console.log(added ? `${added} logo(s) added` : "all labs already have a logo");
