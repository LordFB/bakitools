import { spawn } from "child_process";
import fs from "fs";
import path from "path";

export interface CliResult {
  stdout: string;
  stderr: string;
  code: number;
}

/**
 * De labelgen-map (met build/, templates/ en fonts/). Wordt vanaf de cwd
 * omhoog gezocht, zodat het klopt of Next nu vanuit labelgen/web draait of
 * vanuit de root via npm workspaces.
 */
function labelgenRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "core", "src", "cli.c"))) return dir;
    if (fs.existsSync(path.join(dir, "labelgen", "core", "src", "cli.c"))) {
      return path.join(dir, "labelgen");
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(process.cwd(), "..");
}

function binPath(): string {
  if (process.env.BAKELABEL_BIN) return process.env.BAKELABEL_BIN;
  return path.join(
    labelgenRoot(),
    "build",
    process.platform === "win32" ? "bakelabel.exe" : "bakelabel"
  );
}

export function templatedir(): string {
  if (process.env.BAKELABEL_TEMPLATES) return process.env.BAKELABEL_TEMPLATES;
  return path.join(labelgenRoot(), "templates");
}

export function fontdir(): string {
  if (process.env.BAKELABEL_FONTS) return process.env.BAKELABEL_FONTS;
  return path.join(labelgenRoot(), "fonts");
}

export function runCli(args: string[], input?: string): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(binPath(), args, {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    let out = "";
    let err = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(new Error("CLI timeout"));
      }
    }, 20000);
    child.stdout.on("data", (d) => (out += d.toString("utf8")));
    child.stderr.on("data", (d) => (err += d.toString("utf8")));
    child.on("error", (e) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(e);
      }
    });
    child.on("close", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ stdout: out, stderr: err, code: code ?? -1 });
      }
    });
    if (input) child.stdin.write(input);
    child.stdin.end();
  });
}

export function parseJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
