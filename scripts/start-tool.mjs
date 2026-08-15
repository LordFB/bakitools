/**
 * Start één tool (labelgen, flyergen, …) zonder npm en zonder shell ertussen.
 *
 * Waarom dit bestaat: `npm run <script>` voert elk lifecycle-script uit via
 * `cmd.exe /d /s /c` en geeft daarbij zelf geen windowsHide mee. BAKESYS start
 * tools met detached: true (anders sterft de tool zodra BAKESYS stopt), en een
 * detached cmd.exe krijgt op Windows een eigen console — het zwarte venster dat
 * in beeld springt. windowsHide op ons eigen spawn dekt dat kleinkind niet.
 *
 * Dit script draait daarom als gewoon node-proces en doet zelf wat het
 * npm-script deed: eerst de voorbereiding (C-kern of Next-build), dan de
 * server. Alle deelstappen worden met spawnSync/spawn op een JS- of
 * exe-entrypoint gestart, nooit via een shell.
 *
 *   node scripts/start-tool.mjs <toolId>
 *
 * De npm-scripts (`npm run start:labelgen` etc.) blijven bestaan als handmatig
 * equivalent; die mogen wél een venster hebben, want dan kijk je er zelf naar.
 */
import { spawn, spawnSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  claimToolProcess,
  cleanupToolProcesses,
  releaseToolProcess,
} from "./tool-processes.mjs";

/**
 * De root, met op Windows een hoofdletter-driveletter. Node laadt "f:\..." en
 * "F:\..." als twee losse modules: dan bestaan er twee kopieën van React naast
 * elkaar en klapt het prerenderen op een null dispatcher. Alles wat we hier
 * doorgeven is daarom via dezelfde schrijfwijze genormaliseerd.
 */
const ROOT = normalizeDrive(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));

function normalizeDrive(p) {
  return /^[a-z]:/.test(p) ? p[0].toUpperCase() + p.slice(1) : p;
}

/** Het JS-entrypoint van de Next-CLI, zodat node het direct kan draaien. */
function nextBin() {
  const p = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  if (!fs.existsSync(p)) throw new Error(`Next CLI niet gevonden op ${p}`);
  return p;
}

const TOOLS = {
  labelgen: {
    dir: path.join(ROOT, "labelgen", "web"),
    port: () => Number(process.env.BAKELABEL_PORT || 6601),
    // De C-kern bouwt alleen als hij ontbreekt of verouderd is.
    prepare: () => [process.execPath, [path.join(ROOT, "scripts", "build-native.mjs")]],
  },
  flyergen: {
    dir: path.join(ROOT, "flyergen", "web"),
    port: () => Number(process.env.BAKEFLYER_PORT || 6602),
    prepare: null,
  },
};

const id = process.argv[2];
const tool = TOOLS[id];
if (!tool) {
  console.error(`Onbekende tool: ${id ?? "(geen)"} — kies uit ${Object.keys(TOOLS).join(", ")}`);
  process.exit(1);
}

const port = tool.port();
const stale = cleanupToolProcesses([{ id, port }]);
for (const item of stale) {
  console.log(`[start-tool] achtergebleven ${item.id} pid ${item.pid} gestopt`);
}
claimToolProcess(id);
process.on("exit", () => releaseToolProcess(id));

/**
 * Een productiebuild is er niet altijd (eerste start, of net een `git clean`).
 *
 * Alleen op BUILD_ID kijken is niet genoeg: een build die halverwege afbreekt
 * laat een .next achter met wél BUILD_ID maar zonder de manifests, en dan valt
 * `next start` alsnog om met ENOENT op prerender-manifest.json. Daarom worden
 * alle bestanden gecontroleerd die `next start` echt nodig heeft.
 */
function needsNextBuild(dir) {
  const required = [
    "BUILD_ID",
    "prerender-manifest.json",
    "routes-manifest.json",
    "build-manifest.json",
  ];
  return required.some((f) => !fs.existsSync(path.join(dir, ".next", f)));
}

function run(file, args, label) {
  console.log(`[start-tool] ${label}`);
  const res = spawnSync(file, args, {
    cwd: ROOT,
    stdio: "inherit",
    windowsHide: true,
    // NODE_ENV mag hier niet op development staan: een next build laadt dan de
    // dev- én prod-runtime van React en klapt bij het prerenderen.
    env: { ...process.env, NODE_ENV: undefined },
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    console.error(`[start-tool] ${label} mislukt (exit ${res.status})`);
    process.exit(res.status ?? 1);
  }
}

if (tool.prepare) {
  const [file, args] = tool.prepare();
  run(file, args, "voorbereiden");
}

// De Next-CLI is een JS-bestand zonder extensie, geen executable: hij moet dus
// dóór node gedraaid worden en kan niet zelf gespawned worden (ENOENT).
if (needsNextBuild(tool.dir)) {
  run(process.execPath, [nextBin(), "build", tool.dir], `bouwen van ${id} (eerste keer, duurt even)`);
}

console.log(`[start-tool] ${id} starten op poort ${port}`);

// De server vervangt dit proces niet (Node kent geen exec), dus we blijven als
// dunne parent bestaan. Dat is precies wat BAKESYS bijhoudt: killTree stopt via
// taskkill /T of de procesgroep alsnog de hele boom.
const server = spawn(process.execPath, [nextBin(), "start", tool.dir, "-p", String(port)], {
  cwd: ROOT,
  stdio: "inherit",
  windowsHide: true,
  env: { ...process.env, NODE_ENV: undefined },
});

server.on("exit", (code, signal) => {
  process.exit(code ?? (signal ? 1 : 0));
});

let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    if (stopping) {
      process.exit(1);
      return;
    }
    stopping = true;
    if (!server.killed) {
      server.kill(sig);
      const fallback = setTimeout(() => process.exit(1), 5000);
      fallback.unref();
    } else {
      process.exit(0);
    }
  });
}
