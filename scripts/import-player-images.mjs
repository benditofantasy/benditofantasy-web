/**
 * Moves every portrait uploaded to media-inbox/players/ into
 * public/media/players/, resized to JPEG under the 1 MB build limit, so it can
 * be used right away (articles, posts, the MVP tile).
 *
 * An existing file is never overwritten, because pages may already show it: a
 * different picture with the same name becomes name-2.jpg, name-3.jpg, ...
 * A bad file stays in the inbox and fails the run, without holding back the
 * others. Run by .github/workflows/publish-mvp.yml.
 *
 *   node scripts/import-player-images.mjs
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { slug } from "./lib/slug.mjs";

const ROOT = process.cwd();
const INBOX = path.join(ROOT, "media-inbox", "players");
const PLAYERS = path.join(ROOT, "public", "media", "players");
const IMAGE_RE = /\.(jpe?g|png|webp)$/i;
const MAX_BYTES = 1024 * 1024;
// Names phones and apps assign on their own; they say nothing about the player.
const GENERIC_RE = /^(image|img|photo|foto|picture|screenshot|captura|download|descarga|whatsapp|chatgpt|gemini|untitled)(-|$)|^[0-9-]+$/;

const resize = (buffer) =>
  sharp(buffer)
    .rotate() // honour the phone's EXIF orientation
    .resize({ width: 1400, height: 2100, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#000000" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

/** First free name for this picture, or the file that already holds it. */
function destination(base, output) {
  for (let version = 1; ; version += 1) {
    const name = version === 1 ? `${base}.jpg` : `${base}-${version}.jpg`;
    const full = path.join(PLAYERS, name);
    if (!fs.existsSync(full)) return { name, full, duplicate: false };
    if (fs.readFileSync(full).equals(output)) return { name, full, duplicate: true };
  }
}

async function importFile(file) {
  if (!IMAGE_RE.test(file)) throw new Error("formato no admitido; usa .jpg, .png o .webp");
  const base = slug(path.parse(file).name);
  if (!base || GENERIC_RE.test(base)) {
    throw new Error("nombre genérico; renómbralo como nombre-apellido");
  }
  const source = path.join(INBOX, file);
  const output = await resize(fs.readFileSync(source));
  if (output.length > MAX_BYTES) throw new Error("sigue pesando más de 1 MB");

  const target = destination(base, output);
  if (!target.duplicate) {
    fs.mkdirSync(PLAYERS, { recursive: true });
    fs.writeFileSync(target.full, output);
  }
  fs.rmSync(source);
  const note = target.duplicate ? " (ya existía igual)" : "";
  return `${file} -> /media/players/${target.name} (${Math.round(output.length / 1024)} KB)${note}`;
}

const files = fs.existsSync(INBOX)
  ? fs.readdirSync(INBOX).filter((f) => !f.startsWith(".") && f !== "README.md")
  : [];
const done = [];
const failed = [];
for (const file of files.sort()) {
  try {
    done.push(await importFile(file));
  } catch (err) {
    failed.push(`${file}: ${err.message}`);
  }
}

const report = [
  ...done.map((line) => `✓ ${line}`),
  ...failed.map((line) => `✗ ${line}`),
];
console.log(report.join("\n") || "La carpeta de entrada está vacía.");
// Shown on the run's page in the Actions tab, so the final path is easy to copy.
if (process.env.GITHUB_STEP_SUMMARY && report.length > 0) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report.map((l) => `- ${l}`).join("\n")}\n`);
}
if (failed.length > 0) process.exit(1);
