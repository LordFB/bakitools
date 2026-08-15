import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { bakitoolsRoot, dbPath } from "./db";

/**
 * Tool registry and launcher. BAKESYS is the entry point into the other tools;
 * each is a separate process started on demand and reachable over HTTP.
 *
 * Child processes are tracked in-module. Next dev-mode reloads would drop that
 * state, so liveness is always confirmed by probing the URL rather than by
 * trusting a stored PID.
 */

/**
 * Alle tools draaien op poorten in het bereik 6600–6700. 6600 is BAKESYS zelf;
 * elke tool krijgt een vaste poort daarboven, zodat bladwijzers blijven werken.
 */
export const PORT_RANGE = { min: 6600, max: 6700 } as const;
export const BAKESYS_PORT = 6600;

export interface ToolDef {
  id: string;
  name: string;
  description: string;
  port: number;
  url: string;
  /** npm-script in de root-package.json die deze tool start. */
  npmScript: string;
  env: Record<string, string>;
}

export type ToolState = "stopped" | "starting" | "running";

export interface ToolStatus {
  id: string;
  name: string;
  description: string;
  url: string;
  state: ToolState;
  pid: number | null;
  /** Set when the last start attempt failed. */
  error: string | null;
}

const started = new Map<string, { pid: number | null; since: number; error: string | null }>();

export function tools(): ToolDef[] {
  const root = bakitoolsRoot();
  const labelgenPort = Number(process.env.BAKELABEL_PORT || 6601);
  const flyergenPort = Number(process.env.BAKEFLYER_PORT || 6602);
  return [
    {
      id: "labelgen",
      name: "Labelgen",
      description: "Etiketten die voldoen aan EU 1169/2011",
      port: labelgenPort,
      url: `http://localhost:${labelgenPort}`,
      npmScript: "start:labelgen",
      env: {
        BAKELABEL_PORT: String(labelgenPort),
        BAKESYS_DB: dbPath(),
        BAKESYS_ROOT: root,
      },
    },
    {
      id: "flyergen",
      name: "Flyergen",
      description: "Sandwichmenu's en allergenenlijsten als PDF",
      port: flyergenPort,
      url: `http://localhost:${flyergenPort}`,
      npmScript: "start:flyergen",
      env: {
        BAKEFLYER_PORT: String(flyergenPort),
        BAKESYS_DB: dbPath(),
        BAKESYS_ROOT: root,
      },
    },
  ];
}

export function findTool(id: string): ToolDef | null {
  return tools().find((t) => t.id === id) ?? null;
}

/** Logbestand met de uitvoer van de laatste startpoging. */
export function logPath(id: string): string {
  return path.join(bakitoolsRoot(), "data", "logs", `${id}.log`);
}

/** Laatste regels uit het log, voor foutmeldingen in de UI. */
function logTail(id: string, lines = 6): string | null {
  try {
    const raw = fs.readFileSync(logPath(id), "utf8").trim();
    if (!raw) return null;
    return raw.split(/\r?\n/).filter(Boolean).slice(-lines).join("\n");
  } catch {
    return null;
  }
}

/** True when something is listening and answering on the tool's URL. */
async function isUp(url: string, timeoutMs = 1500): Promise<boolean> {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    // Any HTTP response means the port is served; status code is irrelevant.
    const res = await fetch(url, { signal: ctl.signal, cache: "no-store" });
    clearTimeout(timer);
    return res.ok || res.status > 0;
  } catch {
    return false;
  }
}

export async function toolStatus(def: ToolDef): Promise<ToolStatus> {
  const rec = started.get(def.id);
  const up = await isUp(def.url);

  let state: ToolState = "stopped";
  let error = rec?.error ?? null;

  if (up) {
    state = "running";
  } else if (rec) {
    const waited = Date.now() - rec.since;
    // Next.js build+start kan de eerste keer lang duren; een recente spawn geldt
    // als "starting". Daarna is het echt misgegaan: dan het log tonen in plaats
    // van eindeloos "Bezig met starten..." laten staan.
    if (waited < 180_000) {
      state = "starting";
    } else {
      state = "stopped";
      error = logTail(def.id) ?? `${def.name} is niet opgestart binnen 3 minuten.`;
      started.delete(def.id);
    }
  }

  return {
    id: def.id,
    name: def.name,
    description: def.description,
    url: def.url,
    state,
    pid: rec?.pid ?? null,
    error,
  };
}

export async function allStatus(): Promise<ToolStatus[]> {
  return Promise.all(tools().map(toolStatus));
}

export interface StartResult {
  ok: boolean;
  message: string;
  status: ToolStatus;
}

export async function startTool(def: ToolDef): Promise<StartResult> {
  if (await isUp(def.url)) {
    return { ok: true, message: `${def.name} draait al.`, status: await toolStatus(def) };
  }
  const root = bakitoolsRoot();
  if (!fs.existsSync(path.join(root, "package.json"))) {
    const msg = `Geen package.json in ${root}`;
    started.set(def.id, { pid: null, since: Date.now(), error: msg });
    return { ok: false, message: msg, status: await toolStatus(def) };
  }

  try {
    // BAKESYS draait zelf met PORT gezet; die mag niet meelekken naar de tool,
    // anders probeert die op dezelfde poort te starten.
    const env: NodeJS.ProcessEnv = { ...process.env, ...def.env };
    delete env.PORT;
    // Draait BAKESYS zelf via `npm run dev`, dan staat NODE_ENV op development.
    // Dat mag niet meelekken: een `next build` in de tool laadt dan zowel de
    // dev- als de prod-runtime van React, waarna het prerenderen klapt op een
    // null dispatcher ("Cannot read properties of null (reading 'useContext')").
    // NODE_ENV staat als readonly in de types, dus wissen gaat via het record;
    // start-tool.mjs haalt hem daarnaast nog eens weg voor zijn deelprocessen.
    (env as Record<string, string | undefined>).NODE_ENV = undefined;

    const log = logPath(def.id);
    fs.mkdirSync(path.dirname(log), { recursive: true });
    const out = fs.openSync(log, "w");

    // De tool wordt gestart via scripts/start-tool.mjs, niet via `npm run`.
    // npm voert elk lifecycle-script uit met `cmd.exe /d /s /c` en geeft daarbij
    // zelf geen windowsHide mee; samen met detached (nodig om de tool te laten
    // doorleven als BAKESYS stopt) levert dat op Windows een zichtbaar zwart
    // consolevenster op. Ons windowsHide geldt alleen voor het directe
    // kindproces, niet voor dat kleinkind.
    //
    // start-tool.mjs draait als gewoon node-proces en doet zelf de bouwstap en
    // daarna de server, allemaal zonder shell — geen venster dus, terwijl
    // detached aan kan blijven. De npm-scripts blijven bestaan om handmatig te
    // starten; zie de opmerking boven in dat bestand.
    const launcher = path.join(root, "scripts", "start-tool.mjs");
    const child = spawn(process.execPath, [launcher, def.id], {
      cwd: root,
      env,
      detached: true,
      windowsHide: true,
      stdio: ["ignore", out, out],
    });
    child.unref();
    started.set(def.id, { pid: child.pid ?? null, since: Date.now(), error: null });
    return {
      ok: true,
      message: `${def.name} wordt gestart — de eerste keer duurt dit even (bouwen).`,
      status: await toolStatus(def),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    started.set(def.id, { pid: null, since: Date.now(), error: msg });
    return { ok: false, message: `Starten mislukt: ${msg}`, status: await toolStatus(def) };
  }
}

/**
 * Stop de tool. npm start een child-node-proces, dus het bijgehouden pid is de
 * npm-wrapper en niet de server zelf — daarom de hele procesboom afsluiten.
 * Op Windows doet taskkill /T dat, elders een kill op de procesgroep (negatief
 * pid), die detached: true voor ons heeft aangemaakt.
 */
function killTree(pid: number): Promise<void> {
  return new Promise((resolve) => {
    if (process.platform === "win32") {
      const t = spawn("taskkill", ["/pid", String(pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore",
      });
      t.on("close", () => resolve());
      t.on("error", () => resolve());
      return;
    }
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      try {
        process.kill(pid, "SIGTERM");
      } catch {
        /* al weg */
      }
    }
    resolve();
  });
}

export async function stopTool(def: ToolDef): Promise<StartResult> {
  const rec = started.get(def.id);
  if (!rec?.pid) {
    started.delete(def.id);
    if (await isUp(def.url)) {
      return {
        ok: false,
        message: `${def.name} draait, maar is niet door BAKESYS gestart — stop het in het venster waar het draait.`,
        status: await toolStatus(def),
      };
    }
    return { ok: true, message: `${def.name} draait niet.`, status: await toolStatus(def) };
  }

  try {
    await killTree(rec.pid);
    started.delete(def.id);
    return { ok: true, message: `${def.name} gestopt.`, status: await toolStatus(def) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, message: `Stoppen mislukt: ${msg}`, status: await toolStatus(def) };
  }
}
