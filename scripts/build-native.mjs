/**
 * Bouwt de C-kern van Labelgen (build/bakelabel[.exe]) als die nog niet bestaat
 * of ouder is dan de bronbestanden.
 *
 * Platformonafhankelijk: dit vervangt build-native.ps1 en build-native.sh, die
 * elk maar op één besturingssysteem werkten.
 */
import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LG = path.join(ROOT, "labelgen");
const BUILD = path.join(LG, "build");
const EXE = path.join(BUILD, process.platform === "win32" ? "bakelabel.exe" : "bakelabel");

const SRC = [
  "common.c", "json.c", "label.c", "fonts.c", "barcode.c",
  "render.c", "device.c", "print.c", "layout.c", "cli.c",
].map((f) => path.join(LG, "core", "src", f));
SRC.push(path.join(LG, "core", "third_party", "qrcodegen.c"));

/** Opnieuw bouwen als de exe ontbreekt of ouder is dan een bron- of headerbestand. */
function needsBuild() {
  if (!fs.existsSync(EXE)) return true;
  const built = fs.statSync(EXE).mtimeMs;
  const headers = fs
    .readdirSync(path.join(LG, "core", "include"))
    .map((f) => path.join(LG, "core", "include", f));
  return [...SRC, ...headers].some((f) => fs.existsSync(f) && fs.statSync(f).mtimeMs > built);
}

if (!needsBuild()) {
  console.log(`bakelabel is up-to-date: ${EXE}`);
  process.exit(0);
}

fs.mkdirSync(BUILD, { recursive: true });

const args = [
  "-std=c11", "-O2", "-Wall", "-Wextra",
  "-I", path.join(LG, "core", "include"),
  "-I", path.join(LG, "core", "third_party"),
  ...SRC,
  "-lm", "-o", EXE,
];
// De Windows-printerspooler zit in winspool; op andere platforms bestaat die niet.
if (process.platform === "win32") args.push("-lwinspool");

console.log("bakelabel bouwen...");
const r = spawnSync("gcc", args, { stdio: "inherit" });

if (r.error && r.error.code === "ENOENT") {
  console.error("gcc niet gevonden. Installeer een C-compiler (Windows: MinGW-w64, Linux: build-essential).");
  process.exit(1);
}
if (r.status !== 0) {
  console.error("Bouwen van bakelabel is mislukt.");
  process.exit(r.status ?? 1);
}
console.log(`built: ${EXE}`);
