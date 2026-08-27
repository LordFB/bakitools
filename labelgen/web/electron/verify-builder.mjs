import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const expected = "24.13.3";
let dir = path.dirname(fileURLToPath(import.meta.url));
let packageFile = null;

for (;;) {
  const candidate = path.join(dir, "node_modules", "electron-builder", "package.json");
  if (fs.existsSync(candidate)) {
    packageFile = candidate;
    break;
  }
  const parent = path.dirname(dir);
  if (parent === dir) break;
  dir = parent;
}

if (!packageFile) {
  console.error("Electron Builder ontbreekt. Voer npm ci uit vanuit de projectroot.");
  process.exit(1);
}

const installed = JSON.parse(fs.readFileSync(packageFile, "utf8")).version;
if (installed !== expected) {
  console.error(`Electron Builder ${installed} is actief, maar Bakelabel vereist ${expected}.`);
  console.error("Verwijder node_modules, voer npm ci uit vanuit de projectroot en bouw opnieuw.");
  process.exit(1);
}

console.log(`Electron Builder ${installed} gecontroleerd (Node 18-compatibel).`);
