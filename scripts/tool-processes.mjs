import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUN_DIR = path.join(ROOT, "data", "run");

function pidFile(id) {
  return path.join(RUN_DIR, `${id}.pid`);
}

function readRecordedPid(id) {
  try {
    const pid = Number(fs.readFileSync(pidFile(id), "utf8").trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

function listeningPidsWindows(port) {
  const result = spawnSync("netstat", ["-ano", "-p", "tcp"], {
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.error || result.status !== 0) return [];
  const found = new Set();
  for (const line of result.stdout.split(/\r?\n/)) {
    const columns = line.trim().split(/\s+/);
    if (columns.length < 5 || columns[0].toUpperCase() !== "TCP") continue;
    if (columns[3].toUpperCase() !== "LISTENING") continue;
    const localPort = Number(columns[1].slice(columns[1].lastIndexOf(":") + 1));
    const pid = Number(columns[4]);
    if (localPort === port && Number.isInteger(pid) && pid > 0) found.add(pid);
  }
  return [...found];
}

function listeningPidsUnix(port) {
  const lsof = spawnSync("lsof", ["-t", `-iTCP:${port}`, "-sTCP:LISTEN"], {
    encoding: "utf8",
  });
  if (!lsof.error && (lsof.status === 0 || lsof.status === 1)) {
    return [...new Set(lsof.stdout.split(/\s+/).map(Number).filter((pid) => pid > 0))];
  }
  const fuser = spawnSync("fuser", [`${port}/tcp`], { encoding: "utf8" });
  const text = `${fuser.stdout || ""} ${fuser.stderr || ""}`;
  return [...new Set(text.match(/\b\d+\b/g)?.map(Number).filter((pid) => pid > 0) ?? [])];
}

function listeningPids(port) {
  return process.platform === "win32" ? listeningPidsWindows(port) : listeningPidsUnix(port);
}

function unixProcessTree(rootPid) {
  const result = spawnSync("ps", ["-eo", "pid=,ppid="], { encoding: "utf8" });
  if (result.error || result.status !== 0) return [rootPid];
  const children = new Map();
  for (const line of result.stdout.split(/\r?\n/)) {
    const [pid, parent] = line.trim().split(/\s+/).map(Number);
    if (!(pid > 0 && parent >= 0)) continue;
    const list = children.get(parent) ?? [];
    list.push(pid);
    children.set(parent, list);
  }
  const tree = [];
  const visit = (pid) => {
    for (const child of children.get(pid) ?? []) visit(child);
    tree.push(pid);
  };
  visit(rootPid);
  return tree;
}

function killTree(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false;
  if (process.platform === "win32") {
    const result = spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
    if (!result.error && result.status === 0) return true;
    /* Managed/sandboxed Windows sessions can deny taskkill /T while still
       allowing the owner to terminate its exact process. Listener PIDs are
       collected separately, so this fallback still clears the occupied port. */
    try {
      process.kill(pid, "SIGTERM");
      return true;
    } catch {
      return false;
    }
  }
  let killed = false;
  for (const treePid of unixProcessTree(pid)) {
    try {
      process.kill(treePid, "SIGTERM");
      killed = true;
    } catch {
      /* already gone or not ours */
    }
  }
  return killed;
}

/** Kill stale launchers and anything listening on the tool's dedicated port. */
export function cleanupToolProcesses(tools) {
  const killed = [];
  for (const tool of tools) {
    const candidates = new Set([readRecordedPid(tool.id), ...listeningPids(tool.port)]);
    candidates.delete(null);
    candidates.delete(process.pid);
    for (const pid of candidates) {
      if (killTree(pid)) killed.push({ id: tool.id, port: tool.port, pid });
    }
    try {
      fs.rmSync(pidFile(tool.id), { force: true });
    } catch {
      /* nothing to clean */
    }
  }
  return killed;
}

export function claimToolProcess(id, pid = process.pid) {
  fs.mkdirSync(RUN_DIR, { recursive: true });
  fs.writeFileSync(pidFile(id), `${pid}\n`, "utf8");
}

export function releaseToolProcess(id, pid = process.pid) {
  if (readRecordedPid(id) !== pid) return;
  try {
    fs.rmSync(pidFile(id), { force: true });
  } catch {
    /* already removed */
  }
}
